// VD-303.10: 100,000 holders rush to a new locked episode, at one hundredth: 1,000 of them in 60 seconds, half with a pass in hand.
//   node scripts/drama/load/pass-rush.ts <holders> <seconds>
// With every ten holders comes one who holds nothing and must be refused. The rush is steep: 13 of 100 come in the first second,
// half in the first quarter. The API must be built.
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { seedDrama } from "@tribe/fixtures";
import { type Place, placeIn } from "../../../db/test/pass-phone.ts";
import { type Edge, startEdge } from "../edge-double.ts";
import { open, print, round, type Site } from "../load-site.ts";
import * as lab from "./pass-site.ts";

/** What a phone loads before a 90 second episode has played: two lists, the header, and its segments. */
const FILES = ["master.m3u8", "360/index.m3u8", "360/init.mp4"].concat(
  Array.from({ length: 15 }, (_, i) => `360/${String(i).padStart(3, "0")}.m4s`),
);
const NEW = 41;
/** Of every eleven who come five have a pass in hand, five ask for one, and one holds nothing. */
const kindOf = (i: number): Phone["kind"] => {
  if (i % 11 === 10) return "stranger";
  return (i % 11) % 2 === 0 ? "in hand" : "asks";
};

interface Phone {
  kind: "in hand" | "asks" | "stranger";
  headers: Record<string, string>;
  /** The answer to a pass call from before the new episode, "" without one. */
  pass: string;
}
interface Rush {
  drama: string;
  /** The package of the new episode. */
  pack: string;
  api: lab.Send;
  edge: lab.Send;
}
const count = { played: 0, files: 0, wrong: 0 };
const waited: number[] = [];

/** Right is a pass for a holder and the lock for a stranger. */
async function ask({ api, drama }: Rush, { kind, headers }: Phone): Promise<string> {
  const from = performance.now();
  const { status, text } = await api(`POST /api/v1/dramas/${drama}/pass`, { headers });
  waited.push(performance.now() - from);
  const locked = status === 403 && text.includes('"EPISODE_LOCKED"');
  if (kind === "stranger" ? !locked : status !== 200) count.wrong++;
  return status === 200 ? text : "";
}
/** The cards everybody gets, a pass when there is none in hand, then every file by the edge. */
async function watch(rush: Rush, phone: Phone): Promise<void> {
  const next = await rush.api(`GET /api/v1/public/dramas/${rush.drama}/next?after=${NEW - 1}`);
  const pass = phone.pass === "" ? await ask(rush, phone) : phone.pass;
  if (pass === "") return;
  const place = placeIn(pass, next.text, NEW);
  if (place) await play(rush, place);
  else count.wrong++;
}
async function play({ edge, pack }: Rush, { signed, path }: Place): Promise<void> {
  const folder = new URL(signed.base).pathname + path;
  for (const file of FILES) {
    const { status, text } = await edge(`GET ${folder}${file}?${signed.query}`);
    count[status === 200 && text === `${pack}:${file}` ? "files" : "wrong"]++;
  }
  count.played++;
}

/** A drama of 40 episodes and one more that waits, whose files lie in the edge's folder. */
async function show(admin: Site["admin"], owner: string, folder: string) {
  const drama = await seedDrama(admin, owner, { released: NEW - 1, drafts: 1 });
  const pack = drama.episodes[NEW - 1]?.package ?? "";
  for (const file of FILES) {
    const path = join(folder, "p", drama.id, pack, file);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, `${pack}:${file}`);
  }
  return { drama: drama.id, pack };
}
/** Everyone who will come. The holders get their grant now, and half of them their pass. */
async function crowd({ api, drama }: Rush, admin: Site["admin"], all: readonly lab.Person[]) {
  await admin.query(
    `insert into app.grants (account_id, drama_id, source, source_key)
     select a, $1, 'promo', gen_random_uuid()::text from unnest($2::uuid[]) a`,
    [drama, all.filter((_, i) => kindOf(i) !== "stranger").map((person) => person.account)],
  );
  await admin.query("analyze");
  const phones: Phone[] = [];
  for (const [i, person] of all.entries()) {
    const [kind, headers] = [kindOf(i), { authorization: `Bearer ${lab.tokenOf(person)}` }];
    const early =
      kind === "in hand" ? await api(`POST /api/v1/dramas/${drama}/pass`, { headers }) : null;
    phones.push({ kind, headers, pass: early?.text ?? "" });
  }
  return phones;
}

function report(phones: readonly Phone[], seconds: number, { stats }: Edge): void {
  const of = (kind: Phone["kind"]) => phones.filter((phone) => phone.kind === kind).length;
  const holders = phones.length - of("stranger");
  print("VD-303.10 the rush to a new locked episode", {
    scale: round(100_000 / holders),
    seconds,
    holders,
    passes_in_hand: of("in hand"),
    strangers: of("stranger"),
    pass_calls: waited.length,
    pass_p50_ms: round(lab.share(waited, 0.5), 1),
    pass_p95_ms: round(lab.share(waited, 0.95), 1),
    pass_worst_ms: round(Math.max(...waited), 1),
    wrong: count.wrong,
    played: count.played,
    files_played: count.files,
    files_by_the_edge: stats.hits + stats.reads,
    reads_behind_the_edge: stats.reads,
  });
}
async function run([holders = 1_000, seconds = 60]: number[]): Promise<void> {
  const [site, folder] = [await open(0), await mkdtemp(join(tmpdir(), "rush-"))];
  const env = await lab.edgeEnv();
  const edge = await startEdge(env, folder);
  const api = await lab.openApi({ ...env, DATABASE_URL: site.links.app_user });
  const [owner, ...all] = await lab.people(site.links.app_user, 1 + Math.round(holders * 1.1));
  const made = await show(site.admin, owner?.account ?? "", folder);
  const rush = { ...made, api: lab.sender(api.url), edge: lab.sender(edge.url) };
  const phones = await crowd(rush, site.admin, all);

  const release =
    "update app.episodes set state = 'published', published_at = now() where drama_id = $1 and number = $2";
  await site.admin.query(release, [rush.drama, NEW]);
  const due = (i: number) => seconds * 1000 * (i / phones.length) ** 2;
  await lab.byClock(phones.length, due, async (i) => {
    const phone = phones[i];
    if (phone) await watch(rush, phone);
  });
  report(phones, seconds, edge);
  await api.stop();
  await edge.close();
  await rm(folder, { recursive: true });
  await site.close();
}

await run(process.argv.slice(2).map(Number));
