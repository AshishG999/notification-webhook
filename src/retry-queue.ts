import type { WebhookRetryConfig } from "./config";
import type { NotificationPayload } from "@agstack/plugin-sdk";
import type { DeliveryResult } from "./client";

export interface RetryItem {
  id: string;
  notification: NotificationPayload;
  attempt: number;
  lastError: string;
  nextRetryAt: number;
  enqueuedAt: number;
}

export interface RetryResult {
  retried: boolean;
  nextAttempt?: number;
  maxRetriesReached: boolean;
}

export class RetryQueue {
  private config: WebhookRetryConfig;
  private queue: RetryItem[] = [];
  private deadLetterQueue: RetryItem[] = [];
  private processing = false;

  constructor(config: WebhookRetryConfig) {
    this.config = config;
  }

  enqueue(notification: NotificationPayload, error: string): RetryItem {
    const item: RetryItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      notification,
      attempt: 0,
      lastError: error,
      nextRetryAt: Date.now() + this.getDelay(0),
      enqueuedAt: Date.now(),
    };
    this.queue.push(item);
    return item;
  }

  shouldRetry(result: DeliveryResult): boolean {
    if (result.success) return false;
    if (result.statusCode >= 400 && result.statusCode < 500) {
      if (result.statusCode === 429) return true;
      return false;
    }
    if (result.statusCode >= 500) return true;
    if (result.error) return true;
    return false;
  }

  handleResult(
    item: RetryItem,
    result: DeliveryResult,
  ): RetryResult {
    if (result.success) {
      return { retried: false, maxRetriesReached: false };
    }

    if (!this.shouldRetry(result)) {
      if (this.config.dlqEnabled) {
        this.deadLetterQueue.push(item);
      }
      return { retried: false, maxRetriesReached: true };
    }

    item.attempt++;

    if (item.attempt > this.config.maxRetries) {
      if (this.config.dlqEnabled) {
        this.deadLetterQueue.push(item);
      }
      return { retried: false, maxRetriesReached: true };
    }

    item.lastError = result.error || `HTTP ${result.statusCode}`;
    item.nextRetryAt = Date.now() + this.getDelay(item.attempt);
    this.queue.push(item);

    return { retried: true, nextAttempt: item.attempt, maxRetriesReached: false };
  }

  getNextRetry(): RetryItem | null {
    const now = Date.now();
    const idx = this.queue.findIndex((item) => item.nextRetryAt <= now);
    if (idx === -1) return null;
    const item = this.queue[idx]!;
    this.queue.splice(idx, 1);
    return item;
  }

  size(): number {
    return this.queue.length;
  }

  dlqSize(): number {
    return this.deadLetterQueue.length;
  }

  getDLQ(): RetryItem[] {
    return [...this.deadLetterQueue];
  }

  clearDLQ(): void {
    this.deadLetterQueue = [];
  }

  pending(): RetryItem[] {
    return [...this.queue];
  }

  reset(): void {
    this.queue = [];
    this.deadLetterQueue = [];
  }

  private getDelay(attempt: number): number {
    const delay = Math.min(
      this.config.baseDelayMs * Math.pow(2, attempt),
      this.config.maxDelayMs,
    );
    return this.config.jitter
      ? delay + Math.random() * delay * 0.5
      : delay;
  }
}
