// Only preloaded in the isolated CLI tests. No connection can leave this process.
import { rootCertificates } from "node:tls";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";

class ProbeClient {
  constructor(options: pg.ClientConfig) {
    if (process.env.PROBE === "failure" || process.env.PROBE === "role") return;
    const expected = {
      application_name: "tribe-migrate",
      host: "db.example.invalid",
      port: 25060,
      database: "tribe-test",
      user: "owner_migrator",
      password: "x@y",
      ssl: { ca: rootCertificates[0], rejectUnauthorized: true },
    };
    if (!isDeepStrictEqual(options, expected)) throw new Error("Unexpected client options");
  }

  connect() {
    if (process.env.PROBE === "failure") throw new Error("private driver detail");
  }

  query(sql: string) {
    if (sql === "select current_user u") {
      if (process.env.PROBE === "query") return Promise.reject(new Error("private driver detail"));
      const u = process.env.PROBE === "role" ? "private-role" : "owner_migrator";
      return Promise.resolve({ rows: [{ u }] });
    }
    if (process.env.PROBE === "role" && !sql.startsWith("select pg_advisory_unlock")) {
      throw new Error("Used the session before checking its role");
    }
    return Promise.resolve({ rows: [] });
  }

  end() {
    if (process.env.PROBE === "end") return Promise.reject(new Error("private driver detail"));
    return Promise.resolve();
  }
}

Object.defineProperty(pg, "Client", { value: ProbeClient });
