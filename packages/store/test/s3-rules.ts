// TEST-DOUBLE(provider=object-store, paid=yes): the two rules a bucket can carry, kept and obeyed as versitygw does.
import { type Answer, type Call, refuse } from "./answer.ts";

const NONE = { cors: "NoSuchCORSConfiguration", policy: "NoSuchBucketPolicy" };
const listed = (rule: string, name: string) =>
  [...rule.matchAll(new RegExp(`<${name}>([^<]*)</`, "gu"))].map(([, value]) => value);

export class Rules {
  readonly #kept = new Map<string, Buffer>();

  /** Undefined when the call is not about a rule. */
  serve({ method, query, body }: Call): Answer | undefined {
    const name = query.has("cors") ? "cors" : "policy";
    if (!query.has(name)) return undefined;
    if (method === "PUT") {
      this.#kept.set(name, body);
      return { status: 200 };
    }
    const kept = this.#kept.get(name);
    return kept ? { status: 200, body: [kept] } : refuse(404, NONE[name]);
  }
  /** What a browser asks before it sends to another origin. */
  preflight({ headers }: Call): Answer {
    const rule = String(this.#kept.get("cors") ?? "");
    const read = (name: string) => String(headers[name] ?? "");
    const [origin, method] = [read("origin"), read("access-control-request-method")];
    const asked = read("access-control-request-headers");
    const allowed = listed(rule, "AllowedHeader");
    const right =
      listed(rule, "AllowedOrigin").includes(origin) &&
      listed(rule, "AllowedMethod").includes(method);
    if (!right || asked.split(",").some((name) => !allowed.includes(name))) {
      return refuse(403, "AccessForbidden");
    }
    return {
      status: 200,
      headers: { "access-control-allow-origin": origin, "access-control-allow-headers": asked },
    };
  }
  /** A second key may read what the policy names for it, and nothing else. */
  admits(who: string, { method, key }: Call): boolean {
    const policy = String(this.#kept.get("policy") ?? "");
    if (!policy.includes(`"${who}"`) || key === "" || !/GET|HEAD/u.test(method)) return false;
    const names = [...policy.matchAll(/"arn:aws:s3:::[^/"]+\/([^"]+)"/gu)].map(
      ([, name = ""]) => name,
    );
    return names.some((name) =>
      name.endsWith("*") ? key.startsWith(name.slice(0, -1)) : key === name,
    );
  }
}
