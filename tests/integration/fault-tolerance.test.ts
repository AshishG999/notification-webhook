import { describe, it, expect, afterAll } from "vitest";
import { RetryQueue } from "../../src/retry-queue";
import type { NotificationPayload } from "@agstack/plugin-sdk";

describe("Fault Tolerance", () => {
  it("should not retry 400 Bad Request", () => {
    const queue = new RetryQueue({
      maxRetries: 3,
      baseDelayMs: 10,
      maxDelayMs: 1000,
      jitter: false,
      timeoutMs: 5000,
      dlqEnabled: true,
    });
    expect(queue.shouldRetry({ success: false, statusCode: 400, statusMessage: "Bad Request", durationMs: 5, body: "", headers: {} })).toBe(false);
  });

  it("should not retry 401 Unauthorized", () => {
    const queue = new RetryQueue({
      maxRetries: 3,
      baseDelayMs: 10,
      maxDelayMs: 1000,
      jitter: false,
      timeoutMs: 5000,
      dlqEnabled: true,
    });
    expect(queue.shouldRetry({ success: false, statusCode: 401, statusMessage: "Unauthorized", durationMs: 5, body: "", headers: {} })).toBe(false);
  });

  it("should retry 500 Internal Server Error", () => {
    const queue = new RetryQueue({
      maxRetries: 5,
      baseDelayMs: 10,
      maxDelayMs: 1000,
      jitter: false,
      timeoutMs: 5000,
      dlqEnabled: true,
    });
    expect(queue.shouldRetry({ success: false, statusCode: 500, statusMessage: "Internal Server Error", durationMs: 5, body: "", headers: {} })).toBe(true);
  });

  it("should retry 503 Service Unavailable", () => {
    const queue = new RetryQueue({
      maxRetries: 5,
      baseDelayMs: 10,
      maxDelayMs: 1000,
      jitter: false,
      timeoutMs: 5000,
      dlqEnabled: true,
    });
    expect(queue.shouldRetry({ success: false, statusCode: 503, statusMessage: "Service Unavailable", durationMs: 5, body: "", headers: {} })).toBe(true);
  });

  it("should handle DLQ overflow gracefully", () => {
    const queue = new RetryQueue({
      maxRetries: 1,
      baseDelayMs: 0,
      maxDelayMs: 1000,
      jitter: false,
      timeoutMs: 5000,
      dlqEnabled: true,
    });

    const payload: NotificationPayload = { channel: "test", title: "DLQ Test", message: "Will end up in DLQ", severity: "error" };

    for (let i = 0; i < 10; i++) {
      queue.enqueue(payload, "failure");
    }

    let count = 0;
    while (queue.size() > 0) {
      const item = queue.getNextRetry();
      if (item) {
        const result = queue.handleResult(item, { success: false, statusCode: 500, statusMessage: "Error", durationMs: 5, body: "", headers: {} });
        count++;
        if (result.maxRetriesReached) count++;
      }
    }

    expect(queue.dlqSize()).toBe(10);
  });
});
