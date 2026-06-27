import { describe, it, expect } from "vitest";
import { NotificationFilter } from "../../src/filter";
import type { NotificationPayload } from "@agstack/plugin-sdk";
import type { WebhookFilterConfig } from "../../src/config";

function makePayload(overrides?: Partial<NotificationPayload>): NotificationPayload {
  return {
    channel: "test",
    title: "Test Notification",
    message: "This is a test",
    severity: "info",
    ...overrides,
  };
}

describe("NotificationFilter", () => {
  it("should pass all notifications with default config", () => {
    const filter = new NotificationFilter({
      severities: [],
      environments: [],
      tags: [],
      minSeverity: "info",
      allowedHostnames: [],
      blockedHostnames: [],
      allowedRoutes: [],
      customExpressions: [],
    });
    expect(filter.shouldSend(makePayload()).passed).toBe(true);
  });

  it("should filter by minimum severity", () => {
    const filter = new NotificationFilter({
      severities: [],
      environments: [],
      tags: [],
      minSeverity: "error",
      allowedHostnames: [],
      blockedHostnames: [],
      allowedRoutes: [],
      customExpressions: [],
    });
    expect(filter.shouldSend(makePayload({ severity: "info" })).passed).toBe(false);
    expect(filter.shouldSend(makePayload({ severity: "error" })).passed).toBe(true);
    expect(filter.shouldSend(makePayload({ severity: "critical" })).passed).toBe(true);
  });

  it("should filter by allowed severities", () => {
    const filter = new NotificationFilter({
      severities: ["critical"],
      environments: [],
      tags: [],
      minSeverity: "info",
      allowedHostnames: [],
      blockedHostnames: [],
      allowedRoutes: [],
      customExpressions: [],
    });
    expect(filter.shouldSend(makePayload({ severity: "info" })).passed).toBe(false);
    expect(filter.shouldSend(makePayload({ severity: "critical" })).passed).toBe(true);
  });

  it("should filter by environment", () => {
    const original = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    const filter = new NotificationFilter({
      severities: [],
      environments: ["production"],
      tags: [],
      minSeverity: "info",
      allowedHostnames: [],
      blockedHostnames: [],
      allowedRoutes: [],
      customExpressions: [],
    });
    expect(filter.shouldSend(makePayload()).passed).toBe(true);

    const filter2 = new NotificationFilter({
      severities: [],
      environments: ["staging"],
      tags: [],
      minSeverity: "info",
      allowedHostnames: [],
      blockedHostnames: [],
      allowedRoutes: [],
      customExpressions: [],
    });
    expect(filter2.shouldSend(makePayload()).passed).toBe(false);
    process.env.NODE_ENV = original;
  });
});
