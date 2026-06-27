# Troubleshooting

## Common Issues

### Webhook Returns 4xx
- Check authentication configuration
- Verify webhook URL is correct
- Validate payload format matches webhook expectations

### Rate Limited (429)
- Increase `rateLimit.maxPerMinute` if appropriate
- Implement cooldown handling (automatic)
- Reduce notification frequency via filtering

### Connection Timeouts
- Check network connectivity to webhook endpoint
- Increase `timeoutMs` for slow endpoints
- Verify TLS certificates if using HTTPS

### DLQ Growing
- Check webhook endpoint health
- Review `retry.maxRetries` and `retry.baseDelayMs`
- Inspect webhook logs for failure patterns

### Health Check Degraded
- High retry queue indicates delivery problems
- Check retry queue via `plugin.getRetryQueue()`
- Review metrics via `plugin.getMetrics().getSnapshot()`
