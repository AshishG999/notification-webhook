# Authentication Guide

## Bearer Token

```typescript
auth: {
  type: "bearer",
  bearerToken: "eyJhbGciOiJIUzI1NiIs..."
}
```

Adds header: `Authorization: Bearer <token>`

## API Key

```typescript
auth: {
  type: "api-key",
  apiKey: "sk-abc123",
  apiKeyHeader: "X-API-Key"  // optional, defaults to X-API-Key
}
```

## Basic Auth

```typescript
auth: {
  type: "basic",
  username: "admin",
  password: "secure-password"
}
```

Adds header: `Authorization: Basic <base64(username:password)>`

## Custom Headers

```typescript
auth: {
  type: "none",
  customHeaders: {
    "X-Custom-Auth": "custom-value"
  }
}
```

## Payload Signing

When `signing.enabled` is true, the plugin adds an HMAC signature header:

```typescript
signing: {
  enabled: true,
  secret: "your-signing-secret",
  algorithm: "sha256",
  headerName: "X-Webhook-Signature"
}
```
