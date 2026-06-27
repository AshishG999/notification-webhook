import type { WebhookAuthConfig } from "./config";

export interface AuthHeaders {
  [key: string]: string;
}

export function buildAuthHeaders(auth: WebhookAuthConfig): AuthHeaders {
  const headers: AuthHeaders = { ...(auth.customHeaders || {}) };

  switch (auth.type) {
    case "bearer":
      if (!auth.bearerToken) throw new Error("Bearer token required");
      headers["Authorization"] = `Bearer ${auth.bearerToken}`;
      break;

    case "api-key": {
      if (!auth.apiKey) throw new Error("API key required");
      const headerName = auth.apiKeyHeader || "X-API-Key";
      headers[headerName] = auth.apiKey;
      break;
    }

    case "basic": {
      if (!auth.username || !auth.password) throw new Error("Username and password required for basic auth");
      const encoded = Buffer.from(`${auth.username}:${auth.password}`).toString("base64");
      headers["Authorization"] = `Basic ${encoded}`;
      break;
    }

    case "none":
      break;
  }

  return headers;
}
