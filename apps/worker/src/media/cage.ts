// VD-209. ffmpeg and ffprobe open files from strangers, so they run with an empty environment, no protocol but local files,
// a fixed reader for the container found in the first bytes, and hard limits on time, processor, memory and file size.
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { randomInt } from "node:crypto";
import { chown, lstat, mkdir, readdir, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Readable } from "node:stream";

export interface Limits {
  cpuS: number;
  wallS: number;
  memoryMb: number;
  fileMb: number;
}
export interface Call {
  tool: "ffmpeg" | "ffprobe";
  args: string[];
  /** The job's folder: the working directory, and the only place the arguments name. */
  dir: string;
  limits: Limits;
  signal?: AbortSignal | undefined;
  /** Sees the output while the tool runs, for progress. */
  onOutput?: ((text: string) => void) | undefined;
  /** Takes the raw output as it comes; the tool waits meanwhile. */
  read?: ((bytes: Readable) => Promise<void>) | undefined;
}
/** exit: the tool gave up on the file. limit: it ran past its cage. stopped: the job was taken away. */
export class ToolFailed extends Error {
  readonly kind: "exit" | "limit" | "stopped";
  constructor(kind: ToolFailed["kind"], detail: string) {
    super(`${kind}: ${detail}`);
    this.kind = kind;
  }
}

const PATH = "/usr/local/bin:/usr/bin:/bin";
const OUTPUT = 16 * 1024 * 1024;
const MB = 1024 * 1024;
// Only these ever decode a master. A codec outside the list is refused at inspection.
const DECODERS =
  "h264,hevc,vp8,libvpx,vp9,libvpx-vp9,av1,libdav1d,mpeg4,prores,mjpeg,png,webp,aac,mp3,mp3float,opus,libopus,vorbis," +
  "libvorbis,ac3,eac3,flac,alac,pcm_s16le,pcm_s24le,pcm_s32le,pcm_f32le,pcm_s16be,pcm_s24be";

/** Fixed arguments, written as one line. Never for a file name. */
export const words = (line: string): string[] => line.split(" ");

/** The number of threads is ours and not the machine's: every thread takes memory, and on a large machine a tool would run
 * into its limit. */
const FILTERS = words("-filter_threads 4 -filter_complex_threads 4");

/** The input arguments for a file from outside. */
export const source = (demuxer: string, file: string, threads = 4): string[] => [
  "-threads",
  String(threads),
  "-protocol_whitelist",
  "file",
  "-codec_whitelist",
  DECODERS,
  "-f",
  demuxer,
  "-i",
  file,
];

/** A worker that runs as root gives every job a user of its own, out of a range that nothing else on a machine uses, and
 * runs the job's tools as that user, without rights, network or a view of any other process. The user can write in the
 * job's folder and in the machine's public ones (/tmp), nowhere else, and no other job's user can open that folder. */
const USERS = { first: 1_900_000_000, count: 200_000_000 };
const root = process.getuid?.() === 0;
const SPACES = "--net --pid --fork --kill-child --mount-proc";
const alone = root && spawnSync("unshare", words(`${SPACES} true`)).status === 0;

/** The user whose tools work in a folder. A folder of the worker's own gets a new user the first time. */
async function userOf(dir: string): Promise<number> {
  const { uid } = await stat(dir);
  if (!root || uid !== 0) return uid;
  const user = USERS.first + randomInt(USERS.count);
  await chown(dir, user, user);
  return user;
}
export async function jobFolder(dir: string): Promise<void> {
  await mkdir(dir, { mode: 0o700 });
  await userOf(dir);
}
/** A folder inside a job's folder. */
export async function toolFolder(dir: string): Promise<void> {
  await mkdir(dir, { mode: 0o700 });
  const user = await userOf(dirname(dir));
  if (root) await chown(dir, user, user);
}

/** The first process of a space cannot be ended by its own limits, so a shell stands there and the tool behind it. The
 * signal at a worker's death is set twice: it is lost when a process changes its user. */
function wrapped(user: number): string[] {
  const drop = root ? `--reuid=${user} --regid=${user} --clear-groups ` : "";
  return [
    ...words("setpriv --pdeathsig KILL"),
    ...(alone ? ["unshare", ...words(SPACES)] : []),
    ...words(`setpriv ${drop}--no-new-privs --pdeathsig KILL sh -c`),
    'unset PWD; "$@"; exit $?',
    ...words("sh prlimit"),
  ];
}

function start({ tool, args, dir, limits }: Call, user: number): ChildProcess {
  const cage = [
    `--cpu=${limits.cpuS}`,
    `--as=${limits.memoryMb * MB}`,
    `--fsize=${limits.fileMb * MB}`,
    "--core=0",
    "--nofile=256",
  ];
  const own = tool === "ffmpeg" ? FILTERS : [];
  const wrap = wrapped(user);
  const [first = "", ...rest] = [...wrap, ...cage, "nice", "-n", "10", tool, ...own, ...args];
  return spawn(first, rest, {
    cwd: dir,
    env: { PATH },
    stdio: ["ignore", "pipe", "pipe"],
    detached: true, // its own process group, so that the whole of it can be ended
  });
}

function end(child: ChildProcess): void {
  if (child.pid === undefined || child.exitCode !== null) return;
  try {
    process.kill(-child.pid, "SIGKILL");
  } catch {
    child.kill("SIGKILL"); // the group is already gone
  }
}

/** Collects text output, or lets the caller take the raw bytes. Resolves with the text when all of it is there. */
function collect(child: ChildProcess, { read, onOutput }: Call, tooMuch: () => void) {
  if (!child.stdout) return Promise.resolve("");
  if (read) return read(child.stdout).then(() => "");
  const out = child.stdout.setEncoding("utf8");
  let stdout = "";
  out.on("data", (text: string) => {
    onOutput?.(text);
    stdout += text;
    if (stdout.length > OUTPUT) tooMuch();
  });
  return new Promise<string>((resolve) => {
    out.on("close", () => {
      resolve(stdout);
    });
  });
}

/** The worker reads and writes in this folder as root and would follow a link anywhere. No tool of ours makes one. */
async function onlyFiles(dir: string): Promise<void> {
  const found = await readdir(dir, { recursive: true, withFileTypes: true });
  const kinds = found.map(async (entry) => {
    if (entry.isDirectory()) return true;
    return entry.isFile() && (await lstat(join(entry.parentPath, entry.name))).nlink === 1;
  });
  if ((await Promise.all(kinds)).includes(false))
    throw new Error("a tool left something that is neither a plain file nor a folder");
}

/** Runs one tool to its end. Rejects with ToolFailed unless it exits with 0. */
export async function caged(call: Call): Promise<{ stdout: string; stderr: string }> {
  const user = await userOf(call.dir);
  if (call.signal?.aborted === true) throw new ToolFailed("stopped", call.tool);
  try {
    return await watched(start(call, user), call);
  } finally {
    await onlyFiles(call.dir); // nothing the tool started is alive now, so nothing can come after this look
  }
}

async function watched(
  child: ChildProcess,
  call: Call,
): Promise<{ stdout: string; stderr: string }> {
  let stderr = "";
  let cause: ToolFailed | undefined;
  const stop = (kind: "limit" | "stopped", detail: string) => {
    cause ??= new ToolFailed(kind, detail);
    end(child);
  };
  const wall = setTimeout(() => {
    stop("limit", "wall clock");
  }, call.limits.wallS * 1000);
  const lost = () => {
    stop("stopped", call.tool);
  };
  call.signal?.addEventListener("abort", lost, { once: true });
  child.stderr?.setEncoding("utf8").on("data", (text: string) => {
    stderr = (stderr + text).slice(-8192);
  });
  const ended = new Promise<[number | null, string | null]>((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (...how) => {
      resolve(how);
    });
  });
  try {
    const output = collect(child, call, () => {
      stop("limit", "output");
    });
    const [[code, signal], stdout] = await Promise.all([ended, output]);
    if (code !== 0) throw cause ?? failure(code, signal, stderr);
    return { stdout, stderr };
  } finally {
    clearTimeout(wall);
    call.signal?.removeEventListener("abort", lost);
    end(child);
  }
}

/** A signal that nobody here sent is one of the limits: too much processor time, too large a file, or no memory left. The
 * shell in front reports it as 128 and its number; ffmpeg's own codes lie above 160. */
function failure(code: number | null, signal: string | null, stderr: string): ToolFailed {
  if (signal !== null) return new ToolFailed("limit", signal);
  const told = code ?? 0;
  if (told > 128 && told < 160) return new ToolFailed("limit", `signal ${told - 128}`);
  return new ToolFailed("exit", `${told} ${stderr.slice(-300)}`);
}
