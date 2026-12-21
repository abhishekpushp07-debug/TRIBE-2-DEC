// D-229: the migration CLI imports this source directly on Node 24, before any build.
import { X509Certificate } from "node:crypto";
import type { ClientConfig } from "pg";

export const migrationRoleError = "refusing: migrations run only as owner_migrator";

function databaseTls(host: string, ca: string) {
  if (host === "127.0.0.1" || host === "::1") return false;
  let valid: boolean;
  try {
    valid = new X509Certificate(ca).ca;
  } catch {
    valid = false;
  }
  if (!valid) throw new Error("Invalid CA_CERT");
  return { ca, rejectUnauthorized: true };
}

function validAuthority(url: URL): boolean {
  const protocol = ["postgres:", "postgresql:"].includes(url.protocol);
  const host = url.hostname !== "" && !url.hostname.includes("%");
  return protocol && host && url.port !== "0";
}

function databaseEndpoint(value: string): URL {
  const url = URL.parse(value);
  if (url?.hash !== "" || !validAuthority(url)) {
    throw new Error("Invalid DATABASE_URL");
  }
  return url;
}

// pg parses a connection string after its options, replacing ssl. Only the
// endpoint and login fields reach the driver, never the bound URL.
export function databaseOptions(
  value: string,
  ca: string,
  role: "app_user" | "owner_migrator",
): ClientConfig {
  const url = databaseEndpoint(value);
  if (url.username !== role) {
    throw new Error(role === "owner_migrator" ? migrationRoleError : "Invalid DATABASE_URL");
  }
  const extra = [...url.searchParams.keys()].some((key) => key !== "sslmode");
  if (!url.password || url.pathname.length < 2 || extra) throw new Error("Invalid DATABASE_URL");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const ssl = databaseTls(host, ca);
  try {
    return {
      user: url.username,
      host,
      ssl,
      port: Number(url.port || 5432),
      database: decodeURIComponent(url.pathname.slice(1)),
      password: decodeURIComponent(url.password),
    };
  } catch {
    throw new Error("Invalid DATABASE_URL");
  }
}
