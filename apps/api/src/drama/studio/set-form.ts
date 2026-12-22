// VD-602.07 (plan 08): language, genre, rating, AI statement and rights, said once for a set. The drama keeps the language and the
// rating it has; an episode that differs carries its own.
import type { PoolClient } from "pg";
import type { SetForm } from "@tribe/validators";
import { Refused } from "../catalogue/reply";
import { type Drama, type Episode, ownDrama, ownEpisodes } from "../catalogue/rows";
import { WRITE } from "../safety/rights";
import { openFor, remember } from "./bulk-kit";

type About = Pick<SetForm, "language" | "rating" | "descriptors">;
const EPISODES = `update app.episodes e set (language, rating, descriptors) =
    (select n.language, n.rating, n.descriptors from jsonb_populate_record(e, x.row) n)
  from jsonb_array_elements($2::jsonb) x (row) where e.drama_id = $1 and e.id = (x.row ->> 'id')::uuid`;
const DRAMA = `update app.dramas set genres = $2, ai_made = $3, rating = $4, descriptors = $5 where id = $1`;

const same = (one: readonly string[], other: readonly string[]) =>
  one.toSorted().join(" ") === other.toSorted().join(" ");

export async function saveForm(c: PoolClient, id: string, form: SetForm): Promise<void> {
  const drama = await openFor(c, id, "edit");
  const { episodes, rights, ...set } = form;
  // The first set of a drama gives it its rating.
  const { rating, descriptors } = drama.rating === null ? set : drama;
  await c.query(DRAMA, [id, set.genres, set.ai_made, rating, descriptors]);
  const { picture, story, music, proof = null, realPerson, personConsent } = rights;
  await c.query(WRITE, [id, picture, story, music, proof, realPerson, personConsent]);
  const rows = episodes.map(({ id: episode, ...own }) => {
    const reasons = own.rating === undefined ? set.descriptors : [];
    const its: About = { language: set.language, rating: set.rating, descriptors: reasons, ...own };
    const plain = its.rating === rating && same(its.descriptors, descriptors);
    return {
      id: episode,
      language: its.language === drama.language ? null : its.language,
      rating: plain ? null : its.rating,
      descriptors: plain ? [] : its.descriptors,
    };
  });
  const done = await c.query(EPISODES, [id, JSON.stringify(rows)]);
  if (done.rowCount !== rows.length) throw new Refused("NOT_FOUND");
  // The licence belongs to this drama's work, so it is not offered for the next.
  await remember(c, "form", {
    ...set,
    rights: { picture, story, music, realPerson, personConsent },
  });
}

export async function savedForm(
  c: PoolClient,
  id: string,
  form: SetForm,
): Promise<{ drama: Drama; episodes: Episode[] }> {
  const { episodes } = await ownEpisodes(c, id);
  const ids = new Set(form.episodes.map((one) => one.id));
  return { drama: await ownDrama(c, id), episodes: episodes.filter((one) => ids.has(one.id)) };
}

type Offered = Omit<SetForm, "episodes">;
export async function lastForm(c: PoolClient): Promise<{ form: Offered | null }> {
  const last =
    "select body from app.studio_memory where account_id = (select app.me()) and kind = 'form'";
  const { rows } = await c.query<{ body: Offered }>(last);
  return { form: rows[0]?.body ?? null };
}
