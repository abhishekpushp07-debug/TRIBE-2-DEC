// The whole page in one language: the way in, the sentence for those without the right, and the live part.
import type { StaffLoginBody } from "../../../../packages/contracts/src/client.gen.ts";
import { button, el, type Elem, page } from "./dom.ts";
import type { Part, Range, Scene } from "./scene.ts";
import { signInForm } from "./signin.ts";
import { type Language, TEXTS } from "./texts.ts";
import { timeOf } from "./time.ts";
import { topOf } from "./top.ts";
import { whereOf } from "./where.ts";

interface Acts {
  /** Answers with what was wrong, or with nothing. */
  enter: (who: StaffLoginBody) => Promise<string>;
  leave: () => void;
  look: (at: Partial<Pick<Scene, "measure" | "inside">>) => void;
  range: (range: Range) => void;
  speak: (language: Language) => void;
}
export interface Layout {
  form: Elem;
  refusal: Elem;
  live: Elem;
  parts: readonly Part[];
}

export function layOut(language: Language, acts: Acts): Layout {
  const t = TEXTS[language];
  const where = whereOf(t, (inside) => {
    acts.look({ inside });
  });
  const time = timeOf(t, acts.range);
  const top = topOf(t, (measure) => {
    acts.look({ measure, inside: [] });
    (where.node.hidden ? time : where).node.scrollIntoView();
  });
  const parts = [top, where, time];
  const out = button("leave", acts.leave, t.leave);
  const live = el("div", { class: "live" }, ...parts.map(({ node }) => node), out);
  const form = signInForm(t, acts.enter);
  const refusal = el("p", { role: "alert" }, t.noRight);
  for (const node of [live, form, refusal]) node.hidden = true;
  const other = button(
    "language",
    () => {
      acts.speak(language === "en" ? "hi" : "en");
    },
    t.other,
  );
  const head = el("header", {}, el("span", {}, t.title), other);
  page.title = t.title;
  page.documentElement.setAttribute("lang", language);
  page.body.replaceChildren(head, el("main", {}, form, refusal, live));
  return { form, refusal, live, parts };
}
