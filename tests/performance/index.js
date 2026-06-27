const http = require("node:http");
const { WebhookClient, RetryQueue, formatNotification } = require("../../dist/index.js");

const TEST_PORT = 18999;
let server;

async function runPerformanceTests() {
  console.log("\n=== Performance Tests ===\n");

  const payloads = [];
  server = http.createServer((req, res) => {
    req.on("data", () => {});
    req.on("end", () => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
    });
  });

  await new Promise((resolve) => server.listen(TEST_PORT, "127.0.0.1", resolve));
  const serverUrl = `http://127.0.0.1:${TEST_PORT}/webhook`;

  const client = new WebhookClient({
    url: serverUrl,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    timeoutMs: 5000,
    keepAlive: true,
    maxSockets: 64,
    auth: { type: "none" },
    tls: { rejectUnauthorized: false },
    proxyUrl: "",
  });

  const TOTAL = 10000;
  console.log(`Sending ${TOTAL} notifications...\n`);

  const start = process.hrtime.bigint();
  let successes = 0;
  let failures = 0;

  for (let i = 0; i < TOTAL; i++) {
    const formatted = formatNotification(
      { channel: "perf", title: `Notification ${i}`, message: "x".repeat(100), severity: "info", metadata: { index: i } },
      "compact",
      "",
      false,
      [],
      serverUrl,
    );

    const result = await client.send(formatted.body, formatted.contentType);
    if (result.success) successes++;
    else failures++;
  }

  const end = process.hrtime.bigint();
  const elapsedMs = Number(end - start) / 1e6;

  console.log(`Results:`);
  console.log(`  Sent: ${TOTAL}`);
  console.log(`  Successful: ${successes}`);
  console.log(`  Failed: ${failures}`);
  console.log(`  Elapsed: ${elapsedMs.toFixed(0)} ms`);
  console.log(`  Throughput: ${(TOTAL / (elapsedMs / 1000)).toFixed(0)} notifications/sec`);
  console.log(`  Avg latency: ${(elapsedMs / TOTAL).toFixed(2)} ms/notification`);

  client.dispose();
  await new Promise((resolve) => server.close(resolve));

  console.log("\n=== Performance Tests Complete ===\n");
}

runPerformanceTests().catch(console.error);
