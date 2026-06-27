import type { PayloadFormat, SeverityLevel } from "./config";
import type { NotificationPayload } from "@agstack/plugin-sdk";
import { maskSensitiveFields, stripSecretsFromUrl } from "./security";

export interface FormattedPayload {
  body: string;
  contentType: string;
  size: number;
}

export function formatNotification(
  notification: NotificationPayload,
  format: PayloadFormat,
  customTemplate: string,
  includeMetadata: boolean,
  maskFields: string[],
  webhookUrl: string,
): FormattedPayload {
  let body: string;
  let contentType = "application/json";

  switch (format) {
    case "json":
      body = formatJson(notification, includeMetadata, maskFields, webhookUrl);
      break;
    case "compact":
      body = formatCompact(notification, maskFields);
      break;
    case "minimal":
      body = formatMinimal(notification, maskFields);
      break;
    case "detailed":
      body = formatDetailed(notification, includeMetadata, maskFields, webhookUrl);
      break;
    default:
      body = formatJson(notification, includeMetadata, maskFields, webhookUrl);
  }

  if (customTemplate) {
    body = applyTemplate(customTemplate, notification, webhookUrl);
    contentType = "application/json";
  }

  return {
    body,
    contentType,
    size: Buffer.byteLength(body, "utf-8"),
  };
}

function formatJson(
  notification: NotificationPayload,
  includeMetadata: boolean,
  maskFields: string[],
  webhookUrl: string,
): string {
  const payload: Record<string, unknown> = {
    event: notification.channel,
    severity: notification.severity,
    title: notification.title,
    message: notification.message,
    timestamp: new Date().toISOString(),
    source: "agstack",
  };

  if (notification.transactionId) {
    payload.transactionId = notification.transactionId;
  }

  if (includeMetadata && notification.metadata) {
    payload.metadata = maskSensitiveFields(notification.metadata, maskFields);
  }

  if (notification.attachments && notification.attachments.length > 0) {
    payload.attachments = notification.attachments.map((a) => ({
      filename: a.filename,
      contentType: a.contentType,
      size: Buffer.byteLength(a.content, "utf-8"),
    }));
  }

  payload.webhookUrl = stripSecretsFromUrl(webhookUrl);

  return JSON.stringify(payload);
}

function formatCompact(
  notification: NotificationPayload,
  maskFields: string[],
): string {
  const payload = {
    s: notification.severity[0].toUpperCase(),
    t: notification.title,
    m: notification.message.length > 200
      ? notification.message.slice(0, 197) + "..."
      : notification.message,
    ts: new Date().toISOString(),
    c: notification.channel,
  };
  return JSON.stringify(payload);
}

function formatMinimal(
  notification: NotificationPayload,
  maskFields: string[],
): string {
  const payload = {
    severity: notification.severity,
    title: notification.title,
    message: notification.message.length > 500
      ? notification.message.slice(0, 497) + "..."
      : notification.message,
  };
  return JSON.stringify(payload);
}

function formatDetailed(
  notification: NotificationPayload,
  includeMetadata: boolean,
  maskFields: string[],
  webhookUrl: string,
): string {
  return JSON.stringify({
    event: {
      channel: notification.channel,
      severity: notification.severity,
      title: notification.title,
      message: notification.message,
      transactionId: notification.transactionId,
    },
    metadata: includeMetadata && notification.metadata
      ? maskSensitiveFields(notification.metadata, maskFields)
      : undefined,
    attachments: notification.attachments?.map((a) => ({
      filename: a.filename,
      contentType: a.contentType,
      size: Buffer.byteLength(a.content, "utf-8"),
    })),
    system: {
      source: "agstack",
      timestamp: new Date().toISOString(),
      webhookUrl: stripSecretsFromUrl(webhookUrl),
    },
  });
}

function applyTemplate(
  template: string,
  notification: NotificationPayload,
  webhookUrl: string,
): string {
  let result = template
    .replace(/\{channel\}/g, notification.channel)
    .replace(/\{severity\}/g, notification.severity)
    .replace(/\{title\}/g, notification.title)
    .replace(/\{message\}/g, notification.message)
    .replace(/\{transactionId\}/g, notification.transactionId || "")
    .replace(/\{timestamp\}/g, new Date().toISOString())
    .replace(/\{webhookUrl\}/g, stripSecretsFromUrl(webhookUrl));

  if (notification.metadata) {
    for (const [key, value] of Object.entries(notification.metadata)) {
      result = result.replace(
        new RegExp(`\\{metadata\\.${key}\\}`, "g"),
        String(value ?? ""),
      );
    }
  }

  return result;
}
