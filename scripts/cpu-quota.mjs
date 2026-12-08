// D-146 / REQ-1420: performance numbers are labelled with the cgroup CPU quota (the pod shows more CPUs than it may use:
// 16 visible, cpu.max 400000 100000 = 4). Importable (cpuQuota()) and runnable (prints one JSON line).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
export function cpuQuota() {
  const [q, p] = readFileSync(process.env.CPU_MAX_FILE || "/sys/fs/cgroup/cpu.max", "utf8").trim().split(/\s+/);
  const n = q === "max" ? null : Number(q) / Number(p);
  return { cpu_quota: n, label: n ? `${n}-CPU quota (cgroup cpu.max ${q}/${p})` : `no CPU quota (cpu.max ${q})` };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(cpuQuota()));
