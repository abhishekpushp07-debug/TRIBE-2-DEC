// Dramas that wait for the release clock.
import { type Stage, only } from "./drama.ts";

/** A scheduled drama whose `count` episodes are all due since a minute ago. */
export async function dueDrama(s: Stage, count: number): Promise<string> {
  const who = await s.account();
  await s.as(who, "insert into app.channels (owner_id, name) values ($1, 'T')", [who.id]);
  const { id } = only(
    await s.as(
      who,
      `insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made)
       select id, $1, 'T', 'hi', '{family}', 'U', false from app.channels where owner_id = $1 returning id`,
      [who.id],
    ),
  );
  await s.as(
    who,
    "insert into app.episodes (drama_id, owner_id, number) select $1, $2, n from generate_series(1, $3::int) n",
    [id, who.id, count],
  );
  for (const where of ["dramas set $ where id", "episodes set $ where drama_id"]) {
    const due = "state = 'scheduled', release_at = now() - interval '1 minute'";
    await s.as(who, `update app.${where.replace("$", due)} = $1`, [id]);
  }
  return id;
}

/** The numbers of its episodes that are out. */
export async function released(s: Stage, id: string): Promise<number[]> {
  const read = `select number from app.episodes where drama_id = $1 and state = 'published' order by number`;
  return (await s.seed(read, [id])).map((e) => e.number);
}
