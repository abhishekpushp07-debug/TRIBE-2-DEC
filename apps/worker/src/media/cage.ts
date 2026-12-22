// VD-209. ffmpeg and ffprobe open files from strangers, so they run with an empty environment, no protocol but local files,
// a fixed reader for the container found in the first bytes, and hard limits on time, processor, memory and file size.
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { chownSync } from "node:fs";
import { mkdir } from "node:fs/promises";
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

/** A worker that runs as root hands every tool to the user nobody, without rights and, where the machine allows it, without
 * any network. Every tool dies with its worker, also with one that is killed. That user can write in the job's folder and in the machine's public ones (/tmp), nowhere else. */
const NOBODY = 65534;
const root = process.getuid?.() === 0;
const offline = root && spawnSync("unshare", ["--net", "true"]).status === 0;
const DROP = `--reuid=${NOBODY} --regid=${NOBODY} --clear-groups`;
const wrap: string[] = [
  ...(offline ? ["unshare", "--net"] : []),
  ...words(`setpriv ${root ? `${DROP} ` : ""}--no-new-privs --pdeathsig KILL`),
  "prlimit",
];

/** Lets the tool write into a folder of ours. */
function lend(dir: string): void {
  if (root) chownSync(dir, NOBODY, NOBODY);
}
export async function toolFolder(dir: string): Promise<void> {
  await mkdir(dir);
  lend(dir);
}

function start({ tool, args, dir, limits }: Call): ChildProcess {
  lend(dir);
  const cage = [
    `--cpu=${limits.cpuS}`,
    `--as=${limits.memoryMb * MB}`,
    `--fsize=${limits.fileMb * MB}`,
    "--core=0",
    "--nofile=256",
  ];
  const own = tool === "ffmpeg" ? FILTERS : [];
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

/** Runs one tool to its end. Rejects with ToolFailed unless it exits with 0. */
export async function caged(call: Call): Promise<{ stdout: string; stderr: string }> {
  if (call.signal?.aborted === true) throw new ToolFailed("stopped", call.tool);
  const child = start(call);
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

// A signal nobody here sent is one of the limits: SIGXCPU, SIGXFSZ, or SIGKILL after more processor time.
const failure = (code: number | null, signal: string | null, stderr: string) =>
  signal === null
    ? new ToolFailed("exit", `${code ?? ""} ${stderr.slice(-300)}`)
    : new ToolFailed("limit", signal);
