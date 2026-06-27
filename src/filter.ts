import type { NotificationPayload } from "@agstack/plugin-sdk";
import type { WebhookFilterConfig, SeverityLevel } from "./config";

const SEVERITY_ORDER: Record<SeverityLevel, number> = {
  info: 0,
  warning: 1,
  error: 2,
  critical: 3,
};

export interface FilterResult {
  passed: boolean;
  reason?: string;
}

export class NotificationFilter {
  private config: WebhookFilterConfig;

  constructor(config: WebhookFilterConfig) {
    this.config = config;
  }

  shouldSend(notification: NotificationPayload): FilterResult {
    if (!this.passesSeverityCheck(notification.severity)) {
      return { passed: false, reason: `severity ${notification.severity} below minimum` };
    }

    if (!this.passesSeverityList(notification.severity)) {
      return { passed: false, reason: `severity ${notification.severity} not in allowed list` };
    }

    if (this.config.environments.length > 0) {
      const env = process.env.NODE_ENV || "development";
      if (!this.config.environments.includes(env)) {
        return { passed: false, reason: `environment ${env} not in allowed list` };
      }
    }

    if (this.config.tags.length > 0 && notification.metadata) {
      const notificationTags = notification.metadata.tags;
      const tags = Array.isArray(notificationTags)
        ? (notificationTags as string[])
        : typeof notificationTags === "string"
          ? [notificationTags]
          : [];

      const hasTag = tags.some((t) => this.config.tags.includes(t));
      if (!hasTag) {
        return { passed: false, reason: "no matching tags" };
      }
    }

    if (this.config.allowedHostnames.length > 0) {
      const hostname = notification.metadata?.hostname as string | undefined;
      if (hostname && !this.config.allowedHostnames.includes(hostname)) {
        return { passed: false, reason: `hostname ${hostname} not in allowed list` };
      }
    }

    if (this.config.blockedHostnames.length > 0) {
      const hostname = notification.metadata?.hostname as string | undefined;
      if (hostname && this.config.blockedHostnames.includes(hostname)) {
        return { passed: false, reason: `hostname ${hostname} in blocked list` };
      }
    }

    if (this.config.allowedRoutes.length > 0 && notification.metadata) {
      const route = notification.metadata.route as string | undefined;
      if (route && !this.config.allowedRoutes.includes(route)) {
        return { passed: false, reason: `route ${route} not in allowed list` };
      }
    }

    if (this.config.customExpressions.length > 0) {
      for (const expr of this.config.customExpressions) {
        if (!this.evaluateExpression(expr, notification)) {
          return { passed: false, reason: `custom expression failed: ${expr}` };
        }
      }
    }

    return { passed: true };
  }

  private passesSeverityCheck(severity: SeverityLevel): boolean {
    const minLevel = SEVERITY_ORDER[this.config.minSeverity] ?? 0;
    const level = SEVERITY_ORDER[severity] ?? 0;
    return level >= minLevel;
  }

  private passesSeverityList(severity: SeverityLevel): boolean {
    if (this.config.severities.length === 0) return true;
    return this.config.severities.includes(severity);
  }

  private evaluateExpression(expression: string, notification: NotificationPayload): boolean {
    try {
      const ctx = {
        severity: notification.severity,
        channel: notification.channel,
        title: notification.title,
        transactionId: notification.transactionId,
        metadata: notification.metadata || {},
        env: process.env.NODE_ENV || "development",
      };

      const fn = new Function("ctx", `return Boolean(${expression})`);
      return fn(ctx);
    } catch {
      return false;
    }
  }
}
