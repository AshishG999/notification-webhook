export type HttpMethod = "POST" | "PUT" | "PATCH";

export type AuthType = "bearer" | "api-key" | "basic" | "none";

export type SeverityLevel = "info" | "warning" | "error" | "critical";

export type PayloadFormat = "json" | "compact" | "minimal" | "detailed";

export interface WebhookAuthConfig {
  type: AuthType;
  bearerToken?: string;
  apiKey?: string;
  apiKeyHeader?: string;
  username?: string;
  password?: string;
  customHeaders?: Record<string, string>;
}

export interface WebhookRetryConfig {
  maxRetries: number;
  baseDelayMs: number;
  maxDelayMs: number;
  jitter: boolean;
  timeoutMs: number;
  dlqEnabled: boolean;
}

export interface WebhookRateLimitConfig {
  maxPerMinute: number;
  maxPerHour: number;
  burstLimit: number;
  cooldownMs: number;
  deduplicate: boolean;
  deduplicationWindowMs: number;
  aggregationWindowMs: number;
}

export interface WebhookFilterConfig {
  severities: SeverityLevel[];
  environments: string[];
  tags: string[];
  minSeverity: SeverityLevel;
  allowedHostnames: string[];
  blockedHostnames: string[];
  allowedRoutes: string[];
  customExpressions: string[];
}

export interface WebhookTlsConfig {
  rejectUnauthorized: boolean;
  ca?: string;
  cert?: string;
  key?: string;
  minVersion?: string;
}

export interface WebhookSigningConfig {
  enabled: boolean;
  secret: string;
  algorithm: "sha256" | "sha512";
  headerName: string;
}

export interface NotificationWebhookConfig {
  enabled: boolean;
  priority: number;
  options: Record<string, unknown>;

  url: string;
  method: HttpMethod;
  headers: Record<string, string>;
  timeoutMs: number;
  keepAlive: boolean;
  maxSockets: number;

  auth: WebhookAuthConfig;
  tls: WebhookTlsConfig;
  signing: WebhookSigningConfig;

  format: PayloadFormat;
  customTemplate: string;
  includeMetadata: boolean;
  maskFields: string[];

  retry: WebhookRetryConfig;
  rateLimit: WebhookRateLimitConfig;
  filter: WebhookFilterConfig;

  proxyUrl: string;
  workerCount: number;
  batchDelivery: boolean;
  batchSize: number;
  flushIntervalMs: number;
}

export const DEFAULTS: NotificationWebhookConfig = {
  enabled: true,
  priority: 50,
  options: {},

  url: "",
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "User-Agent": "AGStack-Notification-Webhook/0.1.0",
  },
  timeoutMs: 10000,
  keepAlive: true,
  maxSockets: 64,

  auth: {
    type: "none",
    customHeaders: {},
  },
  tls: {
    rejectUnauthorized: true,
  },
  signing: {
    enabled: false,
    secret: "",
    algorithm: "sha256",
    headerName: "X-Webhook-Signature",
  },

  format: "json",
  customTemplate: "",
  includeMetadata: true,
  maskFields: [
    "password", "secret", "token", "authorization", "api_key",
    "credit_card", "ssn", "otp", "pin", "cvv",
  ],

  retry: {
    maxRetries: 3,
    baseDelayMs: 1000,
    maxDelayMs: 30000,
    jitter: true,
    timeoutMs: 10000,
    dlqEnabled: true,
  },
  rateLimit: {
    maxPerMinute: 60,
    maxPerHour: 1000,
    burstLimit: 10,
    cooldownMs: 1000,
    deduplicate: true,
    deduplicationWindowMs: 5000,
    aggregationWindowMs: 10000,
  },
  filter: {
    severities: ["info", "warning", "error", "critical"],
    environments: [],
    tags: [],
    minSeverity: "info",
    allowedHostnames: [],
    blockedHostnames: [],
    allowedRoutes: [],
    customExpressions: [],
  },

  proxyUrl: "",
  workerCount: 2,
  batchDelivery: false,
  batchSize: 10,
  flushIntervalMs: 5000,
};

export function validateConfig(config: Partial<NotificationWebhookConfig>): NotificationWebhookConfig {
  const merged = { ...DEFAULTS, ...config };
  if (!merged.url) throw new Error("webhook URL is required");
  if (!/^https?:\/\//i.test(merged.url)) throw new Error("webhook URL must start with http:// or https://");
  if (merged.timeoutMs < 100) throw new Error("timeoutMs must be >= 100");
  if (merged.retry.maxRetries < 0) throw new Error("maxRetries must be >= 0");
  if (merged.rateLimit.maxPerMinute < 1) throw new Error("maxPerMinute must be >= 1");
  if (merged.workerCount < 1) throw new Error("workerCount must be >= 1");
  if (merged.batchSize < 1) throw new Error("batchSize must be >= 1");
  return merged;
}
