// What stands around the live page in its tests (VD-913.09): the video supplier with one drama on it, and a server that takes every
// call and never answers.
import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";
import { startEdge } from "../../scripts/drama/edge-double.ts";
import type { Lab } from "./safety-kit.ts";

/** The settings of an API whose video supplier stands at this port. */
export const edgeAt = (port: number): Record<string, string> => ({
  EDGE_SUPPLIER: "bunny",
  EDGE_BASE_URL: `http://127.0.0.1:${port}`,
  EDGE_SIGNING_KEY: "a-zone-key-for-tests",
});
/** The lists and the first piece of a video. */
const FILES = {
  "master.m3u8": "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=400000\n360/index.m3u8\n",
  "360/index.m3u8": '#EXTM3U\n#EXT-X-MAP:URI="init.mp4"\n#EXTINF:2.0,\n000.m4s\n',
  "360/000.m4s": "video",
};
/** A public drama whose first episode has its files at the supplier. `close` shuts the supplier before the test ends. */
export async function videoAt(
  t: TestContext,
  db: Lab,
  edge: Record<string, string>,
): Promise<{ drama: string; close: () => Promise<void> }> {
  const { id, channel, episodes } = await db.drama();
  // a channel without a name for its address has no public page
  await db.admin("insert into app.handles (handle, channel_id) values ('watched', $1)", [channel]);
  const sql = "select package from app.media_assets where episode_id = $1";
  const [file] = await db.admin(sql, [episodes[0]]);
  const folder = await mkdtemp(join(tmpdir(), "live-video-"));
  t.after(() => rm(folder, { recursive: true }));
  const base = join(folder, "p", id, String(file?.package));
  await mkdir(join(base, "360"), { recursive: true });
  for (const [name, body] of Object.entries(FILES)) await writeFile(join(base, name), body);
  const supplier = await startEdge(edge, folder);
  t.after(() => supplier.close());
  return { drama: id, close: () => supplier.close() };
}
/** The address of the server that never answers. */
export async function mute(t: TestContext): Promise<string> {
  const server = createServer();
  t.after(() => server.close());
  await once(server.listen(0, "127.0.0.1"), "listening");
  const at = server.address();
  return `http://127.0.0.1:${typeof at === "object" && at !== null ? at.port : 0}`;
}
