// A.S. There is no command-line or environment option for the data directory.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";

function tool(name: string, args: string[], input = ""): string {
  const bin = process.env.PGBIN ?? "/usr/lib/postgresql/18/bin";
  const result = execFileSync(join(bin, name), args, {
    env: { LC_ALL: "C", PATH: bin, LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH },
    encoding: "utf8",
    input,
    stdio: "pipe",
    timeout: 20_000,
  });
  return result.trim();
}

function initialize(data: string, port: number) {
  tool("initdb", [
    "-D",
    data,
    "-U",
    "postgres",
    "--auth-local=trust",
    "--auth-host=scram-sha-256",
    "--encoding=UTF8",
    "--locale=C",
  ]);
  appendFileSync(
    join(data, "postgresql.conf"),
    `\nlisten_addresses='127.0.0.1'\nport=${port}\nunix_socket_directories='${data}'\n`,
  );
}
function createAppUser(data: string, port: number, password: string) {
  tool(
    "psql",
    [
      "-X",
      "-v",
      "ON_ERROR_STOP=1",
      "-h",
      data,
      "-p",
      String(port),
      "-U",
      "postgres",
      "-d",
      "postgres",
    ],
    `CREATE ROLE app_user LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD '${password}';`,
  );
}
interface Cluster {
  url: string;
  disconnect: () => void;
  restore: () => void;
  close: () => void;
}
export function temporaryDatabase(port: number): Cluster {
  if (!tool("postgres", ["--version"]).startsWith("postgres (PostgreSQL) 18."))
    throw new Error("Need PostgreSQL 18");
  const data = mkdtempSync("/tmp/tribe-recovery-");
  const password = randomBytes(24).toString("hex");
  function control(action: "start" | "stop") {
    tool("pg_ctl", ["-D", data, "-l", join(data, "server.log"), "-w", "-t", "12", action]);
  }
  function close() {
    if (existsSync(join(data, "postmaster.pid"))) control("stop");
    rmSync(data, { recursive: true, force: true });
  }
  try {
    initialize(data, port);
    control("start");
    createAppUser(data, port, password);
    const url = new URL("postgresql://127.0.0.1/postgres");
    url.port = String(port);
    url.username = "app_user";
    url.password = password;
    return {
      url: url.href,
      disconnect: () => {
        control("stop");
      },
      restore: () => {
        control("start");
      },
      close,
    };
  } catch (error) {
    close();
    throw error;
  }
}
