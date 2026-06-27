import * as http from "node:http";
import * as https from "node:https";
import * as tls from "node:tls";
import type { WebhookAuthConfig, WebhookTlsConfig, HttpMethod } from "./config";
import { buildAuthHeaders } from "./auth";

export interface DeliveryResult {
  success: boolean;
  statusCode: number;
  statusMessage: string;
  durationMs: number;
  body: string;
  headers: Record<string, string>;
  error?: string;
}

export interface WebhookClientOptions {
  url: string;
  method: HttpMethod;
  headers: Record<string, string>;
  timeoutMs: number;
  keepAlive: boolean;
  maxSockets: number;
  auth: WebhookAuthConfig;
  tls: WebhookTlsConfig;
  proxyUrl: string;
}

export class WebhookClient {
  private options: WebhookClientOptions;
  private agent: http.Agent | https.Agent;
  private keepAliveAgent: http.Agent | https.Agent | null = null;

  constructor(options: WebhookClientOptions) {
    this.options = options;
    this.agent = this.createAgent();
  }

  async send(payload: string, contentType: string): Promise<DeliveryResult> {
    const startTime = Date.now();
    const url = new URL(this.options.url);
    const isHttps = url.protocol === "https:";

    const headers: Record<string, string> = {
      ...this.options.headers,
      "Content-Type": contentType,
      "Content-Length": Buffer.byteLength(payload, "utf-8").toString(),
    };

    try {
      const authHeaders = buildAuthHeaders(this.options.auth);
      Object.assign(headers, authHeaders);
    } catch (err) {
      return {
        success: false,
        statusCode: 0,
        statusMessage: "Auth error",
        durationMs: Date.now() - startTime,
        body: "",
        headers: {},
        error: (err as Error).message,
      };
    }

    return new Promise<DeliveryResult>((resolve) => {
      const options: http.RequestOptions = {
        hostname: url.hostname,
        port: url.port ? parseInt(url.port, 10) : isHttps ? 443 : 80,
        path: url.pathname + url.search,
        method: this.options.method,
        headers,
        timeout: this.options.timeoutMs,
        agent: this.agent,
      };

      const tlsOpts = options as https.RequestOptions;
      tlsOpts.rejectUnauthorized = this.options.tls.rejectUnauthorized;
      if (this.options.tls.ca) {
        tlsOpts.ca = this.options.tls.ca;
      }
      if (this.options.tls.cert) {
        tlsOpts.cert = this.options.tls.cert;
      }
      if (this.options.tls.key) {
        tlsOpts.key = this.options.tls.key;
      }

      const req = (isHttps ? https : http).request(options, (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          const body = Buffer.concat(chunks).toString("utf-8");
          const statusCode = res.statusCode ?? 0;
          const isSuccess = statusCode >= 200 && statusCode < 300;

          resolve({
            success: isSuccess,
            statusCode,
            statusMessage: res.statusMessage || "",
            durationMs: Date.now() - startTime,
            body,
            headers: res.headers as Record<string, string>,
          });
        });
      });

      req.on("error", (err: Error) => {
        resolve({
          success: false,
          statusCode: 0,
          statusMessage: err.message,
          durationMs: Date.now() - startTime,
          body: "",
          headers: {},
          error: err.message,
        });
      });

      req.on("timeout", () => {
        req.destroy();
        resolve({
          success: false,
          statusCode: 0,
          statusMessage: "Timeout",
          durationMs: Date.now() - startTime,
          body: "",
          headers: {},
          error: "Request timed out",
        });
      });

      req.write(payload);
      req.end();
    });
  }

  dispose(): void {
    if (this.keepAliveAgent) {
      this.keepAliveAgent.destroy();
      this.keepAliveAgent = null;
    }
    this.agent.destroy();
  }

  private createAgent(): http.Agent | https.Agent {
    const url = new URL(this.options.url);
    const isHttps = url.protocol === "https:";
    const agentOptions: http.AgentOptions = {
      keepAlive: this.options.keepAlive,
      maxSockets: this.options.maxSockets,
      timeout: this.options.timeoutMs,
    };

    if (isHttps) {
      const tlsOptions: tls.ConnectionOptions = {
        rejectUnauthorized: this.options.tls.rejectUnauthorized,
      };
      if (this.options.tls.minVersion) {
        (tlsOptions as any).minVersion = this.options.tls.minVersion;
      }
      this.keepAliveAgent = new https.Agent({
        ...agentOptions,
        ...tlsOptions,
      });
    } else {
      this.keepAliveAgent = new http.Agent(agentOptions);
    }

    return this.keepAliveAgent;
  }
}
