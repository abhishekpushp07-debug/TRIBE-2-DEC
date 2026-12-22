// PostgreSQL servers of one test. `empty` is a new server with nobody in it but the administrator, reached by a private socket.
// `bootstrapped` is one that scripts/pg-bootstrap.sh alone has set up in an empty folder, and that a test may also stop.
import { execFile } from "node:child_process";
import { appendFile, chmod, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";
import { promisify } from "node:util";
import pg from "pg";

const run = promisify(execFile);
const BIN = process.env.PGBIN ?? "/usr/lib/postgresql/18/bin";
const SCRIPT = join(import.meta.dirname, "../../scripts/pg-bootstrap.sh");

// PostgreSQL refuses to run as root, so root starts the private server as the postgres user.
const root = process.getuid?.() === 0;
const server = (tool: string, args: string[]) =>
  root
    ? run("runuser", ["-u", "postgres", "--", join(BIN, tool), ...args])
    : run(join(BIN, tool), args);

const INIT = "-U postgres --locale=C -E UTF8 --auth-local=trust --auth-host=reject --no-sync";
const SETTINGS = "\nport = 5432\nlisten_addresses = ''\nunix_socket_directories = '.'\n";

async function startPrivateServer(home: string): Promise<void> {
  if (root) await run("chown", ["postgres:", home]);
  await server("initdb", ["-D", home, ...INIT.split(" ")]);
  await appendFile(join(home, "postgresql.conf"), SETTINGS);
  await server("pg_ctl", ["-D", home, "-l", join(home, "startup.log"), "-w", "start"]);
}

export async function empty(t: TestContext): Promise<(user: string) => Promise<pg.Client>> {
  const home = await mkdtemp(join(tmpdir(), "roles-"));
  const clients = new Set<pg.Client>();
  let started = false;
  t.after(async () => {
    await Promise.all(Array.from(clients, (c) => c.end()));
    if (started) await server("pg_ctl", ["-D", home, "-w", "stop", "-m", "fast"]);
    await rm(home, { recursive: true, force: true });
  });
  await startPrivateServer(home);
  started = true;
  return async (user) => {
    const c = new pg.Client({ host: home, port: 5432, database: "postgres", user, ssl: false });
    await c.connect();
    clients.add(c);
    return c;
  };
}

interface Cluster {
  /** What a script needs to work on this cluster and on no other. */
  env: NodeJS.ProcessEnv;
  /** The address of the database for one of the three logins. */
  url: (login: string) => string;
  connect: (login: string) => Promise<pg.Client>;
  start: () => Promise<unknown>;
  stop: () => Promise<unknown>;
}

export async function bootstrapped(t: TestContext): Promise<Cluster> {
  const home = await mkdtemp(join(tmpdir(), "bootstrap-"));
  await chmod(home, 0o755); // the postgres user goes through it
  const file = join(home, "app.env");
  const port = String(20_000 + (process.pid % 10_000));
  const env = { ...process.env, PGDATA: join(home, "data"), PGPORT: port, PGAPP_ENV: file };
  const start = () => run("bash", [SCRIPT], { env });
  const stop = () => run("bash", [SCRIPT, "stop"], { env });
  const clients: pg.Client[] = [];
  t.after(async () => {
    await Promise.all(clients.map((c) => c.end()));
    await stop();
    await rm(home, { recursive: true, force: true });
  });
  await start();
  const words = (await readFile(file, "utf8")).split(/=|\n/u);
  const url = (login: string): string =>
    words.find((word) => word.startsWith(`postgresql://${login}:`)) ?? "";
  const connect = async (login: string): Promise<pg.Client> => {
    const c = new pg.Client({ connectionString: url(login) });
    await c.connect();
    clients.push(c);
    return c;
  };
  return { env, url, connect, start, stop };
}
