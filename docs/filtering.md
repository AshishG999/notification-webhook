# Filtering Guide

## Severity Filtering

Only send notifications that meet the minimum severity threshold:

```typescript
filter: {
  minSeverity: "warning"  // blocks "info" notifications
}
```

Or specify exact allowed severities:

```typescript
filter: {
  severities: ["critical", "error"]
}
```

## Environment Filtering

Only send when running in specific environments:

```typescript
filter: {
  environments: ["production", "staging"]
}
```

## Tag-Based Filtering

Notifications with matching metadata tags:

```typescript
filter: {
  tags: ["security", "database"]
}

// Notification must have metadata.tags containing at least one matching tag
```

## Hostname Filtering

```typescript
filter: {
  allowedHostnames: ["app-1", "app-2"],  // only these hosts
  blockedHostnames: ["dev-box"],          // never this host
}
```

## Custom Expressions

JavaScript expressions evaluated against the notification context:

```typescript
filter: {
  customExpressions: [
    "ctx.severity === 'critical' || ctx.metadata.errorRate > 0.1",
    "ctx.memory?.usage > 90"
  ]
}
```

Context object includes: `severity`, `channel`, `title`, `transactionId`, `metadata`, `env`
