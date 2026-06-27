import * as crypto from "node:crypto";

const SENSITIVE_PATTERNS = [
  /password/i,
  /secret/i,
  /token/i,
  /auth/i,
  /api[-_]?key/i,
  /credit[-_]?card/i,
  /ssn/i,
  /otp/i,
  /pin/i,
  /cvv/i,
  /bearer/i,
  /jwt/i,
  /private[-_]?key/i,
];

function maskValue(value: string): string {
  if (value.length <= 4) return "****";
  if (value.length <= 8) return value.slice(0, 2) + "****" + value.slice(-2);
  return value.slice(0, 2) + "****" + value.slice(-2);
}

export function maskSensitiveFields(
  data: unknown,
  customFields: string[] = [],
): unknown {
  const patterns = [
    ...SENSITIVE_PATTERNS,
    ...customFields.map((f) => new RegExp(f, "i")),
  ];

  function walk(value: unknown): unknown {
    if (value === null || value === undefined) return value;
    if (typeof value === "string") return value;
    if (typeof value === "number" || typeof value === "boolean") return value;
    if (Array.isArray(value)) return value.map(walk);
    if (typeof value === "object") {
      const result: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
        if (patterns.some((p) => p.test(key))) {
          result[key] = typeof val === "string" ? maskValue(val) : "****";
        } else {
          result[key] = walk(val);
        }
      }
      return result;
    }
    return value;
  }

  return walk(data);
}

export function signPayload(
  payload: string,
  secret: string,
  algorithm: "sha256" | "sha512",
): string {
  return crypto
    .createHmac(algorithm, secret)
    .update(payload, "utf-8")
    .digest("hex");
}

export function verifySignature(
  payload: string,
  signature: string,
  secret: string,
  algorithm: "sha256" | "sha512",
): boolean {
  const expected = signPayload(payload, secret, algorithm);
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}

export function stripSecretsFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.password) {
      parsed.password = "****";
    }
    if (parsed.username) {
      parsed.username = parsed.username.slice(0, 2) + "****";
    }
    return parsed.toString();
  } catch {
    return url.replace(/\/\/[^@]+@/, "//****:****@");
  }
}
