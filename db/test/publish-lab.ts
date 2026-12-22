// VD-304.10: an edge at CloudFront, an empty object store, and the tool that publishes the rules, as a command and as functions.
import type { Rules, Site } from "../../scripts/drama/edge-publish.ts";
import { checkSite, type CheckSite, targetOf } from "./check-lab.ts";
import type { Json } from "./drama-lab.ts";
import { toolSite } from "./tool-lab.ts";

type Write = Site["shelf"]["putJson"];
export interface PublishSite extends Pick<CheckSite, "edge"> {
  /** publish and back of the tool, and its supplier. */
  tool: Json;
  rules: Rules;
  /** Our function as somebody with another secret meets it. */
  thief: Rules;
  /** What publish and back need; a test may put its own way of writing to the store in. */
  at: (write?: Write) => Site;
  write: Write;
  /** The status of one honest play. */
  play: () => Promise<number>;
  /** What the command prints. */
  command: (...words: string[]) => Promise<string>;
}
export async function publishSite(): Promise<PublishSite> {
  const tool: Json = await import("../../scripts/drama/edge-publish.ts");
  const s = await checkSite("cloudfront");
  const { env, store, run } = await toolSite("scripts/drama/edge-publish.ts", s.env);
  const rules = tool.openRules(env);
  const target = targetOf(s.pass(), `${s.locked}/360/000.m4s`);
  const write: Write = (key, text, seconds) => store.putJson(key, text, seconds);
  return {
    tool,
    edge: s.edge,
    rules,
    thief: tool.openRules({ ...env, EDGE_PUBLISH_SECRET: "another-secret-for-tests" }),
    at: (putJson = write) => ({
      rules,
      shelf: {
        list: (prefix) => store.list(prefix),
        get: (key, file) => store.get(key, file),
        putJson,
      },
    }),
    write,
    play: async () => (await s.ask(target)).status,
    command: async (...words) => {
      const { code, out, err } = await run(...words);
      if (code !== 0) throw new Error(err);
      return out;
    },
  };
}
