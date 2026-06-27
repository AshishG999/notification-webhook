# Configuration Guide

## Full Reference

```typescript
interface NotificationWebhookConfig {
  url: string;
  method: "POST" | "PUT" | "PATCH";
  headers: Record<string, string>;
  timeoutMs: number;
  keepAlive: boolean;
  maxSockets: number;

  auth: {
    type: "bearer" | "api-key" | "basic" | "none";
    bearerToken?: string;
    apiKey?: string;
    apiKeyHeader?: string;
    username?: string;
    password?: string;
    customHeaders?: Record<string, string>;
  };

  tls: {
    rejectUnauthorized: boolean;
    ca?: string;
    cert?: string;
    key?: string;
    minVersion?: string;
  };

  signing: {
    enabled: boolean;
    secret: string;
    algorithm: "sha256" | "sha512";
    headerName: string;
  };

  format: "json" | "compact" | "minimal" | "detailed";
  customTemplate: string;
  includeMetadata: boolean;
  maskFields: string[];

  retry: {
    maxRetries: number;
    baseDelayMs: number;
    maxDelayMs: number;
    jitter: boolean;
    timeoutMs: number;
    dlqEnabled: boolean;
  };

  rateLimit: {
    maxPerMinute: number;
    maxPerHour: number;
    burstLimit: number;
    cooldownMs: number;
    deduplicate: boolean;
    deduplicationWindowMs: number;
    aggregationWindowMs: number;
  };

  filter: {
    severities: SeverityLevel[];
    environments: string[];
    minSeverity: SeverityLevel;
    allowedHostnames: string[];
    blockedHostnames: string[];
    customExpressions: string[];
  };
}
```

## Payload Formats

- `json` — Full JSON object with event, severity, title, message, metadata
- `compact` — Minimal single-letter keys for bandwidth efficiency
- `minimal` — Only severity, title, message (truncated at 500 chars)
- `detailed` — Structured with event, metadata, attachments, system sections

## Rate Limiting

- `maxPerMinute` — Sliding window, blocks when exceeded
- `maxPerHour` — Longer window for sustained limits
- `burstLimit` — Token bucket for sudden spikes
- `cooldownMs` — Cooldown after 429 responses
- `deduplicate` — Suppresses identical notifications within window
