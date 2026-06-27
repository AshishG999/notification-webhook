export interface DeliveryMetricsSnapshot {
  totalSent: number;
  successful: number;
  failed: number;
  retried: number;
  dlqCount: number;
  pendingRetries: number;
  averageLatencyMs: number;
  lastDeliveryAt: number | null;
  lastError: string | null;
  deliveryLatencies: number[];
  failureReasons: Map<string, number>;
  retryCount: number;
  rateLimitedCount: number;
  filteredCount: number;
}

export class MetricsCollector {
  private totalSent = 0;
  private successful = 0;
  private failed = 0;
  private retried = 0;
  private retryCount = 0;
  private rateLimitedCount = 0;
  private filteredCount = 0;
  private latencies: number[] = [];
  private lastDeliveryAt: number | null = null;
  private lastError: string | null = null;
  private failureReasons = new Map<string, number>();

  recordSuccess(latencyMs: number): void {
    this.totalSent++;
    this.successful++;
    this.lastDeliveryAt = Date.now();
    this.latencies.push(latencyMs);
    if (this.latencies.length > 1000) this.latencies.shift();
  }

  recordFailure(latencyMs: number, reason: string): void {
    this.totalSent++;
    this.failed++;
    this.lastError = reason;
    this.lastDeliveryAt = Date.now();
    this.failureReasons.set(reason, (this.failureReasons.get(reason) || 0) + 1);
  }

  recordRetry(): void {
    this.retried++;
    this.retryCount++;
  }

  recordRateLimited(): void {
    this.rateLimitedCount++;
  }

  recordFiltered(): void {
    this.filteredCount++;
  }

  getAverageLatency(): number {
    if (this.latencies.length === 0) return 0;
    return this.latencies.reduce((a, b) => a + b, 0) / this.latencies.length;
  }

  getSnapshot(): DeliveryMetricsSnapshot {
    return {
      totalSent: this.totalSent,
      successful: this.successful,
      failed: this.failed,
      retried: this.retried,
      dlqCount: 0,
      pendingRetries: 0,
      averageLatencyMs: this.getAverageLatency(),
      lastDeliveryAt: this.lastDeliveryAt,
      lastError: this.lastError,
      deliveryLatencies: [...this.latencies].slice(-100),
      failureReasons: new Map(this.failureReasons),
      retryCount: this.retryCount,
      rateLimitedCount: this.rateLimitedCount,
      filteredCount: this.filteredCount,
    };
  }

  reset(): void {
    this.totalSent = 0;
    this.successful = 0;
    this.failed = 0;
    this.retried = 0;
    this.retryCount = 0;
    this.rateLimitedCount = 0;
    this.filteredCount = 0;
    this.latencies = [];
    this.lastDeliveryAt = null;
    this.lastError = null;
    this.failureReasons.clear();
  }
}
