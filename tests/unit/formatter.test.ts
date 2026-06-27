import { describe, it, expect } from "vitest";
import { formatNotification } from "../../src/formatter";
import type { NotificationPayload } from "@agstack/plugin-sdk";

function makePayload(overrides?: Partial<NotificationPayload>): NotificationPayload {
  return {
    channel: "security",
    title: "Threat Detected",
    message: "SQL injection attempt blocked",
    severity: "critical",
    transactionId: "tx-123",
    metadata: { source: "test", ip: "10.0.0.1" },
    ...overrides,
  };
}

describe("formatNotification", () => {
  const webhookUrl = "https://hooks.example.com/webhook";

  it("should format as JSON", () => {
    const result = formatNotification(makePayload(), "json", "", true, [], webhookUrl);
    const parsed = JSON.parse(result.body);
    expect(parsed.event).toBe("security");
    expect(parsed.severity).toBe("critical");
    expect(parsed.title).toBe("Threat Detected");
  });

  it("should format as compact", () => {
    const result = formatNotification(makePayload(), "compact", "", true, [], webhookUrl);
    const parsed = JSON.parse(result.body);
    expect(parsed.s).toBe("C");
    expect(parsed.t).toBe("Threat Detected");
  });

  it("should format as minimal", () => {
    const result = formatNotification(makePayload(), "minimal", "", true, [], webhookUrl);
    const parsed = JSON.parse(result.body);
    expect(parsed.severity).toBe("critical");
    expect(parsed.title).toBe("Threat Detected");
    expect(parsed.transactionId).toBeUndefined();
  });

  it("should format as detailed", () => {
    const result = formatNotification(makePayload(), "detailed", "", true, [], webhookUrl);
    const parsed = JSON.parse(result.body);
    expect(parsed.event).toBeDefined();
    expect(parsed.system).toBeDefined();
    expect(parsed.event.title).toBe("Threat Detected");
  });

  it("should mask sensitive fields in metadata", () => {
    const payload = makePayload({
      metadata: { password: "supersecret", safeField: "hello" },
    });
    const result = formatNotification(payload, "json", "", true, ["password"], webhookUrl);
    const parsed = JSON.parse(result.body);
    expect(parsed.metadata.password).toBe("su****et");
    expect(parsed.metadata.safeField).toBe("hello");
  });

  it("should apply custom template", () => {
    const result = formatNotification(
      makePayload(),
      "json",
      '{"custom": true, "title": "{title}", "sev": "{severity}"}',
      false,
      [],
      webhookUrl,
    );
    const parsed = JSON.parse(result.body);
    expect(parsed.custom).toBe(true);
    expect(parsed.title).toBe("Threat Detected");
    expect(parsed.sev).toBe("critical");
  });

  it("should strip secrets from webhook URL", () => {
    const result = formatNotification(
      makePayload(),
      "json",
      "",
      false,
      [],
      "https://user:pass@hooks.example.com/webhook",
    );
    const parsed = JSON.parse(result.body);
    expect(parsed.webhookUrl).not.toContain(":pass@");
  });

  it("should set correct contentType", () => {
    const result = formatNotification(makePayload(), "json", "", true, [], webhookUrl);
    expect(result.contentType).toBe("application/json");
  });
});
