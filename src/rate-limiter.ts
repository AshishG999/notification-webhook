import type { WebhookRateLimitConfig } from "./config";
import type { NotificationPayload } from "@agstack/plugin-sdk";

export interface RateLimitResult {
  allowed: boolean;
  retryAfterMs: number;
  reason?: string;
}

export class RateLimiter {
  private config: WebhookRateLimitConfig;
  private minuteBuckets: number[] = [];
  private hourBuckets: number[] = [];
  private burstTokens: number;
  private lastBurstRefill: number;
  private cooldownUntil = 0;
  private dedupCache = new Map<string, number>();
  private aggregationBuffer: Map<string, NotificationPayload[]> = new Map();

  constructor(config: WebhookRateLimitConfig) {
    this.config = config;
    this.burstTokens = config.burstLimit;
    this.lastBurstRefill = Date.now();
  }

  check(notification: NotificationPayload): RateLimitResult {
    const now = Date.now();

    if (now < this.cooldownUntil) {
      return { allowed: false, retryAfterMs: this.cooldownUntil - now, reason: "cooldown active" };
    }

    if (this.config.deduplicate) {
      const dedupKey = this.buildDedupKey(notification);
      const lastSeen = this.dedupCache.get(dedupKey);
      if (lastSeen && now - lastSeen < this.config.deduplicationWindowMs) {
        return { allowed: false, retryAfterMs: 0, reason: "duplicate suppressed" };
      }
      this.dedupCache.set(dedupKey, now);
      this.pruneDedupCache();
    }

    this.pruneBuckets(this.minuteBuckets, 60000);
    this.pruneBuckets(this.hourBuckets, 3600000);

    if (this.minuteBuckets.length >= this.config.maxPerMinute) {
      const oldest = this.minuteBuckets[0] || now;
      return { allowed: false, retryAfterMs: oldest + 60000 - now, reason: "minute rate limit" };
    }

    if (this.hourBuckets.length >= this.config.maxPerHour) {
      const oldest = this.hourBuckets[0] || now;
      return { allowed: false, retryAfterMs: oldest + 3600000 - now, reason: "hour rate limit" };
    }

    this.refillBurst(now);
    if (this.burstTokens <= 0) {
      return { allowed: false, retryAfterMs: 100, reason: "burst limit exceeded" };
    }

    this.burstTokens--;
    this.minuteBuckets.push(now);
    this.hourBuckets.push(now);

    return { allowed: true, retryAfterMs: 0 };
  }

  triggerCooldown(): void {
    this.cooldownUntil = Date.now() + this.config.cooldownMs;
  }

  getAggregationKey(notification: NotificationPayload): string | null {
    if (!this.config.aggregationWindowMs) return null;
    return `${notification.channel}:${notification.severity}`;
  }

  aggregate(key: string, notification: NotificationPayload): NotificationPayload[] | null {
    const window = this.config.aggregationWindowMs;
    if (!window) return null;

    const existing = this.aggregationBuffer.get(key) || [];
    existing.push(notification);
    this.aggregationBuffer.set(key, existing);

    const first = this.aggregationBuffer.get(key)?.[0];
    if (first && Date.now() - (first.metadata?.timestamp as number || Date.now()) > window) {
      this.aggregationBuffer.delete(key);
      return existing;
    }

    return null;
  }

  flushAggregated(key: string): NotificationPayload[] | null {
    const batch = this.aggregationBuffer.get(key) || null;
    this.aggregationBuffer.delete(key);
    return batch;
  }

  reset(): void {
    this.minuteBuckets = [];
    this.hourBuckets = [];
    this.burstTokens = this.config.burstLimit;
    this.cooldownUntil = 0;
    this.dedupCache.clear();
    this.aggregationBuffer.clear();
  }

  private buildDedupKey(notification: NotificationPayload): string {
    return `${notification.channel}:${notification.severity}:${notification.title}:${notification.transactionId || ""}`;
  }

  private pruneBuckets(buckets: number[], windowMs: number): void {
    const cutoff = Date.now() - windowMs;
    while (buckets.length > 0 && buckets[0]! < cutoff) {
      buckets.shift();
    }
  }

  private pruneDedupCache(): void {
    const cutoff = Date.now() - this.config.deduplicationWindowMs * 2;
    for (const [key, time] of this.dedupCache) {
      if (time < cutoff) this.dedupCache.delete(key);
    }
  }

  private refillBurst(now: number): void {
    const elapsed = now - this.lastBurstRefill;
    if (elapsed >= 1000) {
      this.burstTokens = Math.min(
        this.config.burstLimit,
        this.burstTokens + Math.floor(elapsed / 1000),
      );
      this.lastBurstRefill = now;
    }
  }
}
