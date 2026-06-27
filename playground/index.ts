import * as http from "node:http";
import { NotificationWebhookPlugin } from "../src";
import { DEFAULTS, validateConfig } from "../src/config";

const PLAYGROUND_PORT = 18990;

async function main() {
  console.log("=== Notification Webhook Plugin Playground ===\n");

  const testServer = http.createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", () => {
      console.log(`  Webhook received: ${req.method} ${req.url} (${body.length} bytes)`);
      try {
        const parsed = JSON.parse(body);
        console.log(`    Title: ${parsed.title || parsed.t}`);
        console.log(`    Severity: ${parsed.severity || parsed.s}`);
      } catch {}
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
    });
  });

  await new Promise<void>((resolve) => testServer.listen(PLAYGROUND_PORT, "127.0.0.1", resolve));
  const webhookUrl = `http://127.0.0.1:${PLAYGROUND_PORT}/webhook`;
  console.log(`Test webhook server running at ${webhookUrl}\n`);

  const config = validateConfig({
    ...DEFAULTS,
    url: webhookUrl,
    method: "POST",
    format: "json",
    timeoutMs: 5000,
    workerCount: 1,
    retry: { ...DEFAULTS.retry, maxRetries: 2, baseDelayMs: 500 },
    rateLimit: { ...DEFAULTS.rateLimit, maxPerMinute: 100, burstLimit: 20 },
    filter: { ...DEFAULTS.filter, minSeverity: "info" },
  });

  const mockContext = {
    eventBus: {
      subscribe: () => {},
      unsubscribe: () => {},
      publish: (type: string, payload: any) => console.log(`  [Event] ${type}`),
      getDeadLetterEvents: () => [],
    },
    logger: {
      debug: console.log,
      info: console.log,
      warn: console.warn,
      error: console.error,
    },
    lifecycle: {
      onBeforeShutdown: (handler: () => Promise<void>) => {},
      state: "running",
    },
    health: {
      check: async () => ({ status: "healthy" as const, pluginName: "", pluginVersion: "", timestamp: Date.now(), durationMs: 0 }),
      getStatus: () => "healthy" as const,
      onHealthChange: () => {},
    },
    runtimeVersion: "0.2.0",
    sdkVersion: "0.1.0",
    nodeVersion: process.version,
    platform: process.platform,
    startedAt: Date.now(),
    getPluginConfiguration: () => undefined,
    getCapabilities: () => [],
  };

  const plugin = new NotificationWebhookPlugin();
  await plugin.initialize(mockContext as any, {
    enabled: true,
    priority: 50,
    options: config,
  });

  await plugin.start();

  const events = [
    { channel: "security", title: "SQL Injection Detected", message: "Blocked SQL injection attempt on /api/users", severity: "critical" as const, transactionId: "tx-001" },
    { channel: "error", title: "High Response Time", message: "Request to /api/orders took 12.5s", severity: "warning" as const, transactionId: "tx-002" },
    { channel: "system", title: "Worker Failure", message: "Worker-3 crashed with OOM", severity: "error" as const, transactionId: "tx-003" },
    { channel: "security", title: "XSS Attempt Blocked", message: "Cross-site scripting attempt detected on /api/search", severity: "critical" as const, transactionId: "tx-004" },
    { channel: "performance", title: "Database Slow Query", message: "Query took 8.2s: SELECT * FROM orders", severity: "warning" as const, transactionId: "tx-005" },
    { channel: "info", title: "Queue Drained", message: "Successfully processed 5000 queued transactions", severity: "info" as const },
  ];

  console.log("Sending notification events...\n");

  for (const event of events) {
    const start = Date.now();
    const result = await plugin.send(event);
    const elapsed = Date.now() - start;
    console.log(`  [${result ? "OK" : "FAIL"}] ${event.severity.toUpperCase()} - ${event.title} (${elapsed}ms)`);
  }

  await new Promise((r) => setTimeout(r, 1000));

  const health = await plugin.health();
  console.log("\nHealth Check:");
  console.log(`  Status: ${health.status}`);
  console.log(`  Sent: ${health.metrics?.transactionsProcessed}`);
  console.log(`  Queue: ${health.metrics?.queueSize}`);

  console.log("\nShutting down...");
  await plugin.shutdown();
  await new Promise((resolve) => testServer.close(resolve));

  console.log("=== Playground Complete ===");
}

main().catch(console.error);
