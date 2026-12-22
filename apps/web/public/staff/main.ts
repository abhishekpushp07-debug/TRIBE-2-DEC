// VD-913: one page that says whether people can watch right now. What it shows comes from our API; when that gives no answer, from
// the watcher at another supplier. It asks again every ten seconds while somebody can see it.
import type {
  Answer,
  ReadLiveAnswer,
  StaffLoginBody,
} from "../../../../packages/contracts/src/client.gen.ts";
import { page } from "./dom.ts";
import { api, askOutside, inTime, kept } from "./doors.ts";
import { type Layout, layOut } from "./layout.ts";
import type { Range, Scene } from "./scene.ts";
import { type Language, TEXTS } from "./texts.ts";

const EVERY_MS = 10_000;
/** So long after its opening the page waits for our API alone; on a slow network a little longer. Then the last picture is shown. */
const PATIENCE_MS = 1300;
const LEAST_MS = 800;

const chosen = localStorage.getItem("language") ?? navigator.language;
interface State extends Omit<Scene, "t" | "now" | "source"> {
  language: Language;
  range: Range;
  /** `asking`: before the first answer. */
  source: Scene["source"] | "asking";
  /** `closed`: nobody is signed in. `refused`: somebody without the right. `new`: the opening was not written down yet. */
  door: "new" | "open" | "closed" | "refused";
  /** The server's clock minus the one of this phone. */
  ahead: number;
}
const state: State = {
  language: chosen.startsWith("hi") ? "hi" : "en",
  range: "hour",
  source: "asking",
  door: "new",
  ahead: 0,
  picture: null,
  outside: null,
  measure: "success",
  split: null,
  inside: [],
};
const layout: { now: Layout | null } = { now: null };

/** The newer of our own picture and the watcher's: the worker gives the watcher one even while our API is away. */
function lastPicture(): ReadLiveAnswer | null {
  const [mine, theirs] = [state.picture, state.outside?.picture ?? null];
  if (mine === null || theirs === null) return mine ?? theirs;
  return Date.parse(mine.now) > Date.parse(theirs.now) ? mine : theirs;
}
function draw(): void {
  const { source, door } = state;
  if (source === "asking" || layout.now === null) return;
  const { form, refusal, live, parts } = layout.now;
  form.hidden = source === "away" || door !== "closed";
  refusal.hidden = source === "away" || door !== "refused";
  live.hidden = source === "api" && door !== "open";
  const picture = source === "api" ? state.picture : lastPicture();
  const now = Date.now() + state.ahead;
  for (const part of parts) part.draw({ ...state, source, picture, now, t: TEXTS[state.language] });
}
/** The server's word on the time comes with every answer. */
function setClock(now: string): void {
  state.ahead = Date.parse(now) - Date.now();
}

/** Nothing came, or our API could not ask its database: it is away. Any other refusal is about the person. */
function refused(answer: Exclude<Answer<unknown>, { kind: "value" }>): void {
  if (answer.kind === "no-network" || answer.problem.status >= 500) {
    state.source = "away";
    return;
  }
  kept.signOut();
  state.source = "api";
  state.door = answer.problem.status === 401 ? "closed" : "refused";
  state.picture = null;
}
/** Each opening is written down once, before the first figure is asked for. */
async function openDoor(): Promise<void> {
  const answer = await api.openLive(inTime());
  if (answer.kind !== "value") {
    refused(answer);
    return;
  }
  state.door = "open";
  if (answer.value.pass !== null) kept.pass(answer.value.pass);
}
async function askApi(): Promise<void> {
  if (state.door !== "open") await openDoor();
  if (state.door !== "open") return;
  const answer = await api.readLive({ range: state.range }, inTime());
  if (answer.kind !== "value") {
    refused(answer);
    return;
  }
  state.source = "api";
  state.picture = answer.value;
  setClock(answer.value.now);
}
async function askSplit(): Promise<void> {
  if (state.door !== "open" || state.measure === "errors") return;
  const answer = await api.splitLive({ inside: state.inside[0]?.key ?? "" }, inTime());
  if (answer.kind === "value") state.split = answer.value;
}
async function askWatcher(): Promise<void> {
  state.outside = await askOutside();
  if (state.outside !== null) setClock(state.outside.now);
}
/** Both are asked at once, and each is drawn when it answers. */
const refresh = (): { ours: Promise<void>; theirs: Promise<void> } => ({
  ours: askApi().then(draw).then(askSplit).then(draw),
  theirs: askWatcher().then(draw),
});

async function enter(who: StaffLoginBody): Promise<string> {
  const { wrong, noAnswer } = TEXTS[state.language];
  const answer = await api.staffLogin({ body: who }, inTime());
  if (answer.kind === "problem" && answer.problem.status < 500) return wrong;
  if (answer.kind !== "value") return noAnswer;
  kept.signIn(answer.value.token);
  state.door = "new";
  await refresh().ours;
  return "";
}
function leave(): void {
  void api.staffLogout(inTime());
  kept.signOut();
  Object.assign(state, { door: "closed", picture: null, split: null, inside: [] });
  draw();
}
/** Another figure or another group; its answer is drawn when it comes. */
function look(at: Partial<Pick<State, "measure" | "inside">>): void {
  Object.assign(state, at);
  draw();
  void askSplit().then(draw);
}
function speak(language: Language): void {
  localStorage.setItem("language", language);
  state.language = language;
  build();
  draw();
}
function build(): void {
  layout.now = layOut(state.language, {
    enter,
    leave,
    look,
    speak,
    range: (range) => {
      state.range = range;
      refresh();
    },
  });
}

const isSeen = () => page.visibilityState === "visible";
function askAgain(): void {
  if (isSeen() && (state.source === "away" || state.door === "open")) refresh();
}
build();
const { theirs } = refresh();
const patience = new Promise((done) => {
  setTimeout(done, Math.max(LEAST_MS, PATIENCE_MS - performance.now()));
});
void Promise.all([theirs, patience]).then(() => {
  if (state.source === "asking") state.source = "away";
  draw();
});
setInterval(draw, 1000);
setInterval(askAgain, EVERY_MS);
page.addEventListener("visibilitychange", askAgain);
