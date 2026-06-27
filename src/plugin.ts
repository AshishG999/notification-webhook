import { BaseNotificationPlugin } from "@agstack/plugin-sdk";
import type { IRuntimeContext, PluginConfiguration, HealthCheckResult, NotificationPayload } from "@agstack/plugin-sdk";
import type { PluginMetadata } from "@agstack/plugin-sdk";
import { PluginError, ShutdownError } from "@agstack/plugin-sdk";
import { validateConfig, DEFAULTS, type NotificationWebhookConfig } from "./config";
import { WebhookClient } from "./client";
import { NotificationFilter } from "./filter";
import { RateLimiter } from "./rate-limiter";
import { RetryQueue } from "./retry-queue";
import { MetricsCollector } from "./metrics";
import { formatNotification } from "./formatter";
import { signPayload } from "./security";

const PLUGIN_METADATA: PluginMetadata = {
  name: "@agstack/notification-webhook",
  version: "0.1.0",
  description: "Enterprise-grade webhook notification engine with filtering, rate limiting, retry, and delivery metrics",
  type: "notification",
  author: "AGStack",
  license: "MIT",
  capabilities: [
    "notification.webhook",
    "notification.filtering",
    "notification.rate-limiting",
    "notification.retry",
    "notification.formatting",
    "notification.signing",
    "notification.metrics",
  ],
  supportedRuntimeVersions: {
    pluginSdk: { min: "0.1.0" },
    runtime: { min: "0.2.0" },
    node: { min: "18.0.0" },
  },
  priority: 50,
};

export class NotificationWebhookPlugin extends BaseNotificationPlugin {
  public readonly metadata = PLUGIN_METADATA;
  private webhookConfig!: NotificationWebhookConfig;
  private client!: WebhookClient;
  private filter!: NotificationFilter;
  private rateLimiter!: RateLimiter;
  private retryQueue!: RetryQueue;
  private metrics!: MetricsCollector;
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private retryTimer: ReturnType<typeof setInterval> | null = null;
  private shutdownInitiated = false;

  override async initialize(context: IRuntimeContext, config?: PluginConfiguration): Promise<void> {
    await super.initialize(context, config);

    const options = config?.options ?? {};
    this.webhookConfig = validateConfig(options as Partial<NotificationWebhookConfig>);

    this.filter = new NotificationFilter(this.webhookConfig.filter);
    this.rateLimiter = new RateLimiter(this.webhookConfig.rateLimit);
    this.retryQueue = new RetryQueue(this.webhookConfig.retry);
    this.metrics = new MetricsCollector();

    this.logger.info(`[${this.metadata.name}] Webhook URL: ${this.webhookConfig.url.replace(/\/\/[^@]+@/, "//***:***@")}`);
    this.logger.info(`[${this.metadata.name}] Method: ${this.webhookConfig.method}, Auth: ${this.webhookConfig.auth.type}`);
    this.logger.info(`[${this.metadata.name}] Rate limit: ${this.webhookConfig.rateLimit.maxPerMinute}/min, ${this.webhookConfig.rateLimit.maxPerHour}/h`);
    this.logger.info(`[${this.metadata.name}] Retries: ${this.webhookConfig.retry.maxRetries}, Format: ${this.webhookConfig.format}`);
  }

  override async start(): Promise<void> {
    await super.start();

    this.client = new WebhookClient({
      url: this.webhookConfig.url,
      method: this.webhookConfig.method,
      headers: this.webhookConfig.headers,
      timeoutMs: this.webhookConfig.timeoutMs,
      keepAlive: this.webhookConfig.keepAlive,
      maxSockets: this.webhookConfig.maxSockets,
      auth: this.webhookConfig.auth,
      tls: this.webhookConfig.tls,
      proxyUrl: this.webhookConfig.proxyUrl,
    });

    this.flushTimer = setInterval(() => {
      this.processRetries().catch((err) => this.recordError(err));
    }, Math.min(this.webhookConfig.flushIntervalMs, 2000));

    this.retryTimer = setInterval(() => {
      this.processRetries().catch((err) => this.recordError(err));
    }, 2000);

    this.logger.info(`[${this.metadata.name}] Started webhook notification plugin`);
  }

  override async shutdown(): Promise<void> {
    this.shutdownInitiated = true;
    this._state = "stopping";

    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.retryTimer) {
      clearInterval(this.retryTimer);
      this.retryTimer = null;
    }

    try {
      await this.processRetries();
    } catch (err) {
      throw new ShutdownError(this.metadata.name, `Shutdown error: ${(err as Error).message}`);
    }

    if (this.client) {
      this.client.dispose();
    }

    this._state = "stopped";
    this.logger.info(`[${this.metadata.name}] Shutdown complete`);
  }

  override async dispose(): Promise<void> {
    this.client?.dispose();
    this.rateLimiter.reset();
    this.retryQueue.reset();
    this.metrics.reset();
    await super.dispose();
  }

  async send(notification: NotificationPayload): Promise<boolean> {
    if (this._state !== "running" && !this.shutdownInitiated) {
      throw new PluginError(this.metadata.name, "Plugin is not running");
    }

    if (!this.passesFilter(notification)) {
      return true;
    }

    const rateResult = this.rateLimiter.check(notification);
    if (!rateResult.allowed) {
      this.metrics.recordRateLimited();
      this.eventBus.publish("notification.failed", {
        pluginName: this.metadata.name,
        channel: notification.channel,
        transactionId: notification.transactionId,
        success: false,
        error: rateResult.reason,
      });
      return false;
    }

    try {
      const formatted = formatNotification(
        notification,
        this.webhookConfig.format,
        this.webhookConfig.customTemplate,
        this.webhookConfig.includeMetadata,
        this.webhookConfig.maskFields,
        this.webhookConfig.url,
      );

      const delivery = await this.client.send(formatted.body, formatted.contentType);

      if (delivery.success) {
        this.metrics.recordSuccess(delivery.durationMs);
        this.eventBus.publish("notification.sent", {
          pluginName: this.metadata.name,
          channel: notification.channel,
          transactionId: notification.transactionId,
          success: true,
          durationMs: delivery.durationMs,
        });
        return true;
      }

      this.metrics.recordFailure(delivery.durationMs, delivery.error || `HTTP ${delivery.statusCode}`);
      this.metrics.recordRetry();

      const retryItem = this.retryQueue.enqueue(notification, delivery.error || `HTTP ${delivery.statusCode}`);

      if (delivery.statusCode === 429) {
        this.rateLimiter.triggerCooldown();
      }

      this.eventBus.publish("notification.failed", {
        pluginName: this.metadata.name,
        channel: notification.channel,
        transactionId: notification.transactionId,
        success: false,
        durationMs: delivery.durationMs,
        error: delivery.error || `HTTP ${delivery.statusCode}`,
      });

      return false;
    } catch (err) {
      this.metrics.recordFailure(0, (err as Error).message);
      this.metrics.recordRetry();
      this.retryQueue.enqueue(notification, (err as Error).message);

      this.eventBus.publish("notification.failed", {
        pluginName: this.metadata.name,
        channel: notification.channel,
        transactionId: notification.transactionId,
        success: false,
        error: (err as Error).message,
      });

      return false;
    }
  }

  async sendBatch(notifications: NotificationPayload[]): Promise<boolean[]> {
    if (this._state !== "running" && !this.shutdownInitiated) {
      throw new PluginError(this.metadata.name, "Plugin is not running");
    }

    return Promise.all(notifications.map((n) => this.send(n)));
  }

  override async health(): Promise<HealthCheckResult> {
    const metrics = this.metrics.getSnapshot();
    const retrySize = this.retryQueue.size();
    const dlqSize = this.retryQueue.dlqSize();

    const isHealthy = retrySize < 100 && dlqSize < 50;
    const status = isHealthy ? "healthy" : "degraded";

    return {
      status,
      pluginName: this.metadata.name,
      pluginVersion: this.metadata.version,
      timestamp: Date.now(),
      durationMs: 0,
      message: status === "healthy" ? "Notification plugin operating normally" : `Retry queue: ${retrySize}, DLQ: ${dlqSize}`,
      metrics: {
        uptimeMs: Date.now() - this.startTime,
        transactionsProcessed: metrics.totalSent,
        queueSize: retrySize + dlqSize,
        errorRate: metrics.totalSent > 0 ? metrics.failed / metrics.totalSent : 0,
        avgLatencyMs: metrics.averageLatencyMs,
      },
      errors: dlqSize > 50
        ? [{ code: "DLQ_TOO_LARGE", message: `Dead letter queue has ${dlqSize} items`, timestamp: Date.now(), recovered: false }]
        : undefined,
      warnings: retrySize > 50
        ? [{ code: "RETRY_QUEUE_BACKLOG", message: `Retry queue has ${retrySize} pending items`, timestamp: Date.now() }]
        : undefined,
    };
  }

  getMetrics(): MetricsCollector {
    return this.metrics;
  }

  getRetryQueue(): RetryQueue {
    return this.retryQueue;
  }

  getRateLimiter(): RateLimiter {
    return this.rateLimiter;
  }

  private passesFilter(notification: NotificationPayload): boolean {
    const filterResult = this.filter.shouldSend(notification);
    if (!filterResult.passed) {
      this.metrics.recordFiltered();
    }
    return filterResult.passed;
  }

  private async processRetries(): Promise<void> {
    if (this.shutdownInitiated) return;

    const item = this.retryQueue.getNextRetry();
    if (!item) return;

    try {
      const formatted = formatNotification(
        item.notification,
        this.webhookConfig.format,
        this.webhookConfig.customTemplate,
        this.webhookConfig.includeMetadata,
        this.webhookConfig.maskFields,
        this.webhookConfig.url,
      );

      const delivery = await this.client.send(formatted.body, formatted.contentType);
      const retryResult = this.retryQueue.handleResult(item, delivery);

      if (delivery.success) {
        this.metrics.recordSuccess(delivery.durationMs);
        this.eventBus.publish("notification.sent", {
          pluginName: this.metadata.name,
          channel: item.notification.channel,
          transactionId: item.notification.transactionId,
          success: true,
          durationMs: delivery.durationMs,
        });
      } else {
        if (retryResult.maxRetriesReached) {
          this.logger.warn(`[${this.metadata.name}] Max retries reached for ${item.id}: ${item.lastError}`);
        }
        this.metrics.recordRetry();
      }
    } catch (err) {
      this.retryQueue.handleResult(item, {
        success: false,
        statusCode: 0,
        statusMessage: (err as Error).message,
        durationMs: 0,
        body: "",
        headers: {},
        error: (err as Error).message,
      });
    }
  }
}
