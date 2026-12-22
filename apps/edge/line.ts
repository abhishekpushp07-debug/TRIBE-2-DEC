// VD-319.10, .11: the one line that the edge writes for each locked playlist it gives out: the number of the pass, and where it went.
// The worker counts these (apps/worker/src/edge/shared.ts). Where is a hash that only the edge can make, and another one every day,
// so nobody can turn it back into an address or follow a viewer from one day to the next.
// This runs inside the edge function, in the supplier's own small language: see check.ts.

/** The number of the pass in the signed part of an address. The edge has checked the address already. */
const LOCKED = /[?&]v=([0-9a-f]{16})(?:&|$)/;
const HASH = 13;

/** One home or one phone: an IPv4 address, or the first half of an IPv6 one, whose second half a phone changes as it likes. */
function network(ip: string): string {
  if (ip.includes(".")) return ip.slice(ip.lastIndexOf(":") + 1); // "::ffff:" may stand in front of an old one
  const halves = ip.split("::");
  const left = String(halves[0]).split(":");
  const right = halves[1] === undefined ? [] : halves[1].split(":");
  while (left.length + right.length < 8) left.push("0");
  return left.concat(right).slice(0, 4).join(":");
}

/** Null for a free episode and for every file that is no playlist. `mac` is HMAC-SHA256 with the edge's own key, in hex. */
export function lineOf(
  asked: { path: string; address: string; ip: string },
  day: string,
  mac: (text: string) => string,
): string | null {
  const pass = LOCKED.exec(asked.address);
  if (pass === null || !asked.path.endsWith(".m3u8")) return null;
  return `pass ${String(pass[1])} ${mac(`${day} ${network(asked.ip)}`).slice(0, HASH)}`;
}
