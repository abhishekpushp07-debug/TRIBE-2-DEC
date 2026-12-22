// VD-209. ffmpeg and ffprobe open files from strangers, so they run with an empty environment, no protocol but local files,
// a fixed reader for the container found in the first bytes, and hard limits on time, processor, memory and file size.
import { spawn, type ChildProcess } from "node:child_process";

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

/** The input arguments for a file from outside. */
export const source = (demuxer: string, file: string): string[] => [
  "-protocol_whitelist",
  "file",
  "-codec_whitelist",
  DECODERS,
  "-f",
  demuxer,
  "-i",
  file,
];

function start({ tool, args, dir, limits }: Call): ChildProcess {
  const cage = [
    `--cpu=${limits.cpuS}`,
    `--as=${limits.memoryMb * MB}`,
    `--fsize=${limits.fileMb * MB}`,
    "--core=0",
    "--nofile=256",
  ];
  return spawn("prlimit", [...cage, "nice", "-n", "10", tool, ...args], {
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

/** Runs one tool to its end. Rejects with ToolFailed unless it exits with 0. */
export function caged(call: Call): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    if (call.signal?.aborted === true) {
      reject(new ToolFailed("stopped", call.tool));
      return;
    }
    const child = start(call);
    let [stdout, stderr] = ["", ""];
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
    child.stdout?.setEncoding("utf8").on("data", (text: string) => {
      call.onOutput?.(text);
      stdout += text;
      if (stdout.length > OUTPUT) stop("limit", "output");
    });
    child.stderr?.setEncoding("utf8").on("data", (text: string) => {
      stderr = (stderr + text).slice(-8192);
    });
    child.on("error", reject);
    child.on("close", (code, signal) => {
      clearTimeout(wall);
      call.signal?.removeEventListener("abort", lost);
      if (code === 0) resolve({ stdout, stderr });
      else reject(cause ?? ended(code, signal, stderr));
    });
  });
}

// A signal nobody here sent is one of the limits: SIGXCPU, SIGXFSZ, or SIGKILL after more processor time.
const ended = (code: number | null, signal: string | null, stderr: string) =>
  signal === null
    ? new ToolFailed("exit", `${code ?? ""} ${stderr.slice(-300)}`)
    : new ToolFailed("limit", signal);
