import { describe, it, expect } from "vitest";
import { MetricsCollector } from "../../src/metrics";

describe("MetricsCollector", () => {
  it("should start with zero metrics", () => {
    const metrics = new MetricsCollector();
    const snapshot = metrics.getSnapshot();
    expect(snapshot.totalSent).toBe(0);
    expect(snapshot.averageLatencyMs).toBe(0);
  });

  it("should record successful delivery", () => {
    const metrics = new MetricsCollector();
    metrics.recordSuccess(100);
    const snapshot = metrics.getSnapshot();
    expect(snapshot.successful).toBe(1);
    expect(snapshot.totalSent).toBe(1);
    expect(snapshot.averageLatencyMs).toBe(100);
  });

  it("should record failed delivery", () => {
    const metrics = new MetricsCollector();
    metrics.recordFailure(200, "Connection reset");
    const snapshot = metrics.getSnapshot();
    expect(snapshot.failed).toBe(1);
    expect(snapshot.lastError).toBe("Connection reset");
  });

  it("should track failure reasons", () => {
    const metrics = new MetricsCollector();
    metrics.recordFailure(0, "timeout");
    metrics.recordFailure(0, "timeout");
    metrics.recordFailure(0, "500");
    const snapshot = metrics.getSnapshot();
    expect(snapshot.failureReasons.get("timeout")).toBe(2);
    expect(snapshot.failureReasons.get("500")).toBe(1);
  });

  it("should compute average latency", () => {
    const metrics = new MetricsCollector();
    metrics.recordSuccess(100);
    metrics.recordSuccess(200);
    metrics.recordSuccess(300);
    expect(metrics.getAverageLatency()).toBe(200);
  });

  it("should reset state", () => {
    const metrics = new MetricsCollector();
    metrics.recordSuccess(100);
    metrics.recordFailure(50, "error");
    metrics.reset();
    const snapshot = metrics.getSnapshot();
    expect(snapshot.totalSent).toBe(0);
    expect(snapshot.failed).toBe(0);
  });
});
