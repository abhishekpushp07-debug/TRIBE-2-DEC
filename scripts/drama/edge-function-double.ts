// TEST-DOUBLE(provider=cloudfront, paid=yes): our function at the edge, for edge-double.ts. Its live stage answers the requests; its
// API is as documented: signed calls, two stages, and a change only for whoever names the last state.
import type { IncomingMessage, ServerResponse } from "node:http";
import { type BlockList, packed, type Rules, running, sha256 } from "./edge-rules.ts";
import { bodyOf, type Settings, signedByAws } from "./purge-double.ts";

const MOST_BYTES = 10_240;
/** A version of the function as it lies at the supplier. */
interface Stage {
  code: string;
  comment: string;
  state: string;
}
export interface FunctionDouble {
  /** The live stage at work. */
  ours: Rules;
  /** The SHA-256 of the live stage's bytes, and the lines that it wrote. */
  rules: () => string;
  log: string[];
  /** One call of the supplier's API. */
  serve: (req: IncomingMessage, res: ServerResponse) => Promise<void>;
}
const part = (xml: string, name: string) =>
  new RegExp(`<${name}>([^<]*)</${name}>`, "u").exec(xml)?.[1] ?? "";

class OurFunction implements FunctionDouble {
  readonly log: string[] = [];
  readonly #env: Settings;
  readonly #path: string;
  readonly #work: (stage: Stage) => Rules;
  #next: Stage;
  #live: Stage;
  #answer: Rules;
  #changes = 0;
  constructor(env: Settings, list: BlockList, code: string) {
    this.#env = env;
    this.#path = `/2020-05-31/function/${env.EDGE_PUBLISH_TARGET ?? ""}`;
    this.#work = (stage) => running(stage.code, list, (line) => this.log.push(line));
    this.#next = { code, comment: "", state: "ETVF0" };
    this.#live = this.#next;
    this.#answer = this.#work(this.#live);
  }
  ours: Rules = (asked) => this.#answer(asked);
  rules = (): string => sha256(this.#live.code);

  #update(body: string): number {
    const code = Buffer.from(part(body, "FunctionCode"), "base64").toString();
    if (Buffer.byteLength(code) > MOST_BYTES) return 413;
    const known = part(body, "KeyValueStoreARN") === this.#env.EDGE_LIST_TARGET;
    if (!known || part(body, "Runtime") !== "cloudfront-js-2.0") return 400;
    this.#next = { code, comment: part(body, "Comment"), state: `ETVF${++this.#changes}` };
    return 200;
  }
  #change(req: IncomingMessage, body: string): number {
    if (req.headers["if-match"] !== this.#next.state) return 412;
    if (req.method === "PUT" && req.url === this.#path) return this.#update(body);
    if (req.method !== "POST" || req.url !== `${this.#path}/publish`) return 404;
    this.#live = this.#next;
    this.#answer = this.#work(this.#live);
    return 200;
  }
  serve: FunctionDouble["serve"] = async (req, res) => {
    const body = await bodyOf(req);
    const { EDGE_PUBLISH_KEY_ID: id, EDGE_PUBLISH_SECRET: secret } = this.#env;
    if (!signedByAws(req, body, { id, secret })) return void res.writeHead(403).end();
    const status = req.method === "GET" ? 200 : this.#change(req, body);
    const live = req.url === `${this.#path}/describe?Stage=LIVE`;
    const { comment, state } = live ? this.#live : this.#next;
    res.writeHead(status, { etag: state });
    res.end(
      `<FunctionSummary><FunctionConfig><Comment>${comment}</Comment></FunctionConfig></FunctionSummary>`,
    );
  };
}
/** From the start our own file runs, as if it had gone out before. */
export const functionDouble = async (env: Settings, list: BlockList): Promise<FunctionDouble> =>
  new OurFunction(env, list, await packed());
