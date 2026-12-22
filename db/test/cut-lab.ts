// A database that can be taken away in the middle: a line to it that is cut on demand.
import { connect, createServer, type Socket } from "node:net";
import { admin, atEnd, rowOf, user, worker } from "./drama-lab.ts";
import { adminClient, cloneDb } from "../testdb.mjs";

export interface Line {
  /** The address of the database through this line. */
  url: string;
  /** Ends every connection and takes no new one. */
  cut: () => Promise<void>;
}
export async function openLine(database: string): Promise<Line> {
  const target = new URL(database);
  const [host, port] = [target.hostname, Number(target.port === "" ? 5432 : target.port)];
  const open = new Set<Socket>();
  const join = (from: Socket, to: Socket) => {
    open.add(from);
    from.on("error", () => to.destroy());
    from.on("close", () => {
      open.delete(from);
      to.destroy();
    });
    from.pipe(to);
  };
  const server = createServer((near) => {
    const far = connect(port, host);
    join(near, far);
    join(far, near);
  });
  const cut = () =>
    new Promise<void>((ok) => {
      server.close(() => {
        ok();
      });
      for (const socket of open) socket.destroy();
    });
  await new Promise<void>((ok) => {
    server.listen(0, "127.0.0.1", ok);
  });
  atEnd(cut);
  const at = server.address();
  target.hostname = "127.0.0.1";
  target.port = String(typeof at === "object" ? at?.port : at);
  return { url: target.href, cut };
}

/** Takes the database of these tests away from everybody for good: every connection ends and no new one is taken. */
export async function shutDatabase(): Promise<void> {
  for (const own of [admin, user, worker]) own.on("error", () => null); // ours end with the rest
  const { name } = await rowOf("select current_database() as name");
  const beside = await cloneDb("beside"); // a database is only shut from another one
  const server = await adminClient(beside.name);
  await server.query(`alter database ${String(name)} with allow_connections false`);
  await server.query("select pg_terminate_backend(pid) from pg_stat_activity where datname = $1", [
    name,
  ]);
  await server.end();
  await beside.drop();
}
