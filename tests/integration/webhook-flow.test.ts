import { describe, it, expect, beforeAll, afterAll } from "vitest";
import * as http from "node:http";
import { WebhookClient } from "../../src/client";
import { NotificationFilter } from "../../src/filter";
import { RateLimiter } from "../../src/rate-limiter";
import { RetryQueue } from "../../src/retry-queue";
import { formatNotification } from "../../src/formatter";
import type { NotificationPayload } from "@agstack/plugin-sdk";

let testServer: http.Server;
let serverUrl: string;
let receivedPayloads: string[] = [];

describe("Webhook Integration", () => {
  beforeAll(async () => {
    receivedPayloads = [];
    testServer = http.createServer((req, res) => {
      let body = "";
      req.on("data", (chunk) => { body += chunk; });
      req.on("end", () => {
        receivedPayloads.push(body);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
      });
    });

    await new Promise<void>((resolve) => {
      testServer.listen(0, "127.0.0.1", () => {
        const addr = testServer.address() as any;
        serverUrl = `http://127.0.0.1:${addr.port}/webhook`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise((resolve) => testServer?.close(resolve));
  });

  it("should deliver notification to webhook server", async () => {
    const client = new WebhookClient({
      url: serverUrl,
      method: "POST",
      headers: { "Content-Type": "application/json" },
      timeoutMs: 5000,
      keepAlive: false,
      maxSockets: 10,
      auth: { type: "none" },
      tls: { rejectUnauthorized: false },
      proxyUrl: "",
    });

    const notification: NotificationPayload = {
      channel: "test",
      title: "Integration Test",
      message: "Hello from webhook plugin",
      severity: "info",
      transactionId: "integ-tx-1",
    };

    const formatted = formatNotification(notification, "json", "", true, [], serverUrl);
    const result = await client.send(formatted.body, formatted.contentType);

    expect(result.success).toBe(true);
    expect(result.statusCode).toBe(200);
    expect(receivedPayloads).toHaveLength(1);

    const parsed = JSON.parse(receivedPayloads[0]!);
    expect(parsed.title).toBe("Integration Test");

    client.dispose();
  });

  it("should handle delivery failure gracefully", async () => {
    const client = new WebhookClient({
      url: "http://127.0.0.1:1/webhook",
      method: "POST",
      headers: { "Content-Type": "application/json" },
      timeoutMs: 1000,
      keepAlive: false,
      maxSockets: 10,
      auth: { type: "none" },
      tls: { rejectUnauthorized: false },
      proxyUrl: "",
    });

    const notification: NotificationPayload = {
      channel: "test",
      title: "Fail Test",
      message: "Should fail",
      severity: "error",
    };

    const formatted = formatNotification(notification, "json", "", true, [], serverUrl);
    const result = await client.send(formatted.body, formatted.contentType);

    expect(result.success).toBe(false);
    expect(result.error).toBeTruthy();

    client.dispose();
  });

  it("should filter notifications by severity", () => {
    const filter = new NotificationFilter({
      severities: ["critical"],
      environments: [],
      tags: [],
      minSeverity: "critical",
      allowedHostnames: [],
      blockedHostnames: [],
      allowedRoutes: [],
      customExpressions: [],
    });

    expect(filter.shouldSend({ channel: "test", title: "Info", message: "test", severity: "info" }).passed).toBe(false);
    expect(filter.shouldSend({ channel: "test", title: "Critical", message: "test", severity: "critical" }).passed).toBe(true);
  });

  it("should rate limit notifications", () => {
    const limiter = new RateLimiter({
      maxPerMinute: 2,
      maxPerHour: 100,
      burstLimit: 10,
      cooldownMs: 10000,
      deduplicate: false,
      deduplicationWindowMs: 0,
      aggregationWindowMs: 0,
    });

    const payload: NotificationPayload = { channel: "test", title: "Rate", message: "test", severity: "info" };

    expect(limiter.check(payload).allowed).toBe(true);
    expect(limiter.check(payload).allowed).toBe(true);
    expect(limiter.check(payload).allowed).toBe(false);
  });

  it("should retry failed deliveries", async () => {
    const queue = new RetryQueue({
      maxRetries: 2,
      baseDelayMs: 0,
      maxDelayMs: 0,
      jitter: false,
      timeoutMs: 5000,
      dlqEnabled: true,
    });

    const payload: NotificationPayload = { channel: "test", title: "Retry", message: "test", severity: "error" };

    queue.enqueue(payload, "timeout");
    expect(queue.size()).toBe(1);

    const item = queue.getNextRetry();
    expect(item).not.toBeNull();
  });
});
