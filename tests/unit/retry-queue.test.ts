import { describe, it, expect, beforeEach } from "vitest";
import { RetryQueue } from "../../src/retry-queue";
import type { DeliveryResult } from "../../src/client";
import type { NotificationPayload } from "@agstack/plugin-sdk";
import type { WebhookRetryConfig } from "../../src/config";

function makePayload(): NotificationPayload {
  return { channel: "test", title: "Test", message: "test", severity: "info" };
}

function makeConfig(overrides?: Partial<WebhookRetryConfig>): WebhookRetryConfig {
  return {
    maxRetries: 3,
    baseDelayMs: 10,
    maxDelayMs: 1000,
    jitter: false,
    timeoutMs: 5000,
    dlqEnabled: true,
    ...overrides,
  };
}

function result(overrides?: Partial<DeliveryResult>): DeliveryResult {
  return {
    success: true,
    statusCode: 200,
    statusMessage: "OK",
    durationMs: 10,
    body: "",
    headers: {},
    ...overrides,
  };
}

describe("RetryQueue", () => {
  it("should enqueue failed notifications for retry", () => {
    const queue = new RetryQueue(makeConfig());
    const item = queue.enqueue(makePayload(), "Connection refused");
    expect(item.attempt).toBe(0);
    expect(queue.size()).toBe(1);
  });

  it("should not retry successful deliveries", () => {
    const queue = new RetryQueue(makeConfig());
    expect(queue.shouldRetry(result({ success: true }))).toBe(false);
  });

  it("should retry 5xx responses", () => {
    const queue = new RetryQueue(makeConfig());
    expect(queue.shouldRetry(result({ success: false, statusCode: 500 }))).toBe(true);
  });

  it("should retry 429 rate limiting responses", () => {
    const queue = new RetryQueue(makeConfig());
    expect(queue.shouldRetry(result({ success: false, statusCode: 429 }))).toBe(true);
  });

  it("should not retry 4xx client errors", () => {
    const queue = new RetryQueue(makeConfig());
    expect(queue.shouldRetry(result({ success: false, statusCode: 400 }))).toBe(false);
    expect(queue.shouldRetry(result({ success: false, statusCode: 404 }))).toBe(false);
  });

  it("should retry network errors", () => {
    const queue = new RetryQueue(makeConfig());
    expect(queue.shouldRetry(result({ success: false, error: "ETIMEDOUT" }))).toBe(true);
  });

  it("should move to DLQ after max retries", () => {
    const queue = new RetryQueue(makeConfig({ maxRetries: 2 }));
    const item = queue.enqueue(makePayload(), "error");

    const r1 = queue.handleResult(item, result({ success: false, statusCode: 500 }));
    expect(r1.retried).toBe(true);

    item.attempt = 1;
    const r2 = queue.handleResult(item, result({ success: false, statusCode: 500 }));
    expect(r2.retried).toBe(true);

    item.attempt = 2;
    const r3 = queue.handleResult(item, result({ success: false, statusCode: 500 }));
    expect(r3.maxRetriesReached).toBe(true);
    expect(queue.dlqSize()).toBe(1);
  });

  it("should get next retry item when ready", () => {
    const queue = new RetryQueue(makeConfig({ baseDelayMs: 0 }));
    queue.enqueue(makePayload(), "error");
    const item = queue.getNextRetry();
    expect(item).not.toBeNull();
  });

  it("should not return retry items before their delay", () => {
    const queue = new RetryQueue(makeConfig({ baseDelayMs: 10000 }));
    queue.enqueue(makePayload(), "error");
    const item = queue.getNextRetry();
    expect(item).toBeNull();
  });
});
