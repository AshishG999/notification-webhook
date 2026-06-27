import { describe, it, expect, beforeEach } from "vitest";
import { RateLimiter } from "../../src/rate-limiter";
import type { NotificationPayload } from "@agstack/plugin-sdk";
import type { WebhookRateLimitConfig } from "../../src/config";

function makePayload(): NotificationPayload {
  return { channel: "test", title: "Test", message: "test", severity: "info" };
}

function makeConfig(overrides?: Partial<WebhookRateLimitConfig>): WebhookRateLimitConfig {
  return {
    maxPerMinute: 60,
    maxPerHour: 1000,
    burstLimit: 10,
    cooldownMs: 1000,
    deduplicate: false,
    deduplicationWindowMs: 5000,
    aggregationWindowMs: 0,
    ...overrides,
  };
}

describe("RateLimiter", () => {
  it("should allow initial requests", () => {
    const limiter = new RateLimiter(makeConfig({ maxPerMinute: 10 }));
    for (let i = 0; i < 10; i++) {
      const result = limiter.check(makePayload());
      expect(result.allowed).toBe(true);
    }
  });

  it("should block when minute limit exceeded", () => {
    const limiter = new RateLimiter(makeConfig({ maxPerMinute: 5, maxPerHour: 1000, burstLimit: 100 }));
    for (let i = 0; i < 5; i++) {
      expect(limiter.check(makePayload()).allowed).toBe(true);
    }
    expect(limiter.check(makePayload()).allowed).toBe(false);
  });

  it("should deduplicate identical notifications", () => {
    const limiter = new RateLimiter(makeConfig({ deduplicate: true, deduplicationWindowMs: 10000 }));
    const payload = makePayload();
    expect(limiter.check(payload).allowed).toBe(true);
    const result = limiter.check(payload);
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain("duplicate");
  });

  it("should enforce cooldown", () => {
    const limiter = new RateLimiter(makeConfig({ cooldownMs: 5000 }));
    limiter.triggerCooldown();
    const result = limiter.check(makePayload());
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain("cooldown");
  });

  it("should reset state", () => {
    const limiter = new RateLimiter(makeConfig({ maxPerMinute: 1, burstLimit: 100 }));
    expect(limiter.check(makePayload()).allowed).toBe(true);
    expect(limiter.check(makePayload()).allowed).toBe(false);
    limiter.reset();
    expect(limiter.check(makePayload()).allowed).toBe(true);
  });
});
