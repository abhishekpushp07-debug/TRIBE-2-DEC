// VD-602.01, .02, .04 (plan 08): films dropped in one go become drafts of one drama, in one transaction. A number that is missing,
// doubtful, there twice or taken is asked for, and until every question has its answer nothing is made.
import type { PoolClient } from "pg";
import { type Doubt, type EpisodeSetInput, type NamedFile, readNames } from "@tribe/validators";
import { add, freeNumbers, seasonsAlong } from "../catalogue/episodes";
import { Refused } from "../catalogue/reply";
import { type Episode, ownEpisodes } from "../catalogue/rows";
import { openFor } from "./bulk-kit";

type Films = EpisodeSetInput["files"];
type Answer = NonNullable<Films[number]["answer"]>;
type Film = NamedFile & Pick<Films[number], "answer">;
interface Slot {
  id: string;
  number: number;
  season: number;
  state: string;
  released: boolean;
}
interface Question {
  file: number;
  name: string;
  number: number | null;
  doubt: Doubt | "taken";
  choices: Answer[];
}

/** The creator's word first, then what the name says. Of two with one number, one may be left out. */
function readFilms(files: Films, drama = ""): Film[] {
  const names = files.map(({ name }) => name);
  const films = readNames(names, drama).map((read, i): Film => {
    const said = files[i];
    const sure = said?.number !== undefined || read.doubt === "double";
    return { ...read, ...said, doubt: sure ? null : read.doubt };
  });
  const numbers = films.filter(({ answer }) => answer !== "skip").map(({ number }) => number);
  const twice = ({ number }: Film) => numbers.filter((other) => other === number).length > 1;
  return films.map((film) =>
    film.doubt === null && twice(film) ? { ...film, doubt: "double" } : film,
  );
}

/** A released number stays with its episode, so only its film can change. */
function choicesFor({ state, released }: Slot): Answer[] {
  if (state === "removed") return ["skip"];
  return state === "draft" && !released ? ["replace", "renumber", "skip"] : ["replace", "skip"];
}
function ask(film: Film, slot: Slot | undefined): Pick<Question, "doubt" | "choices"> | null {
  const { answer, doubt } = film;
  if (answer === "skip") return null;
  if (doubt) return { doubt, choices: ["skip"] };
  const choices = slot ? choicesFor(slot) : [];
  if (!slot || (answer && choices.includes(answer))) return null;
  return { doubt: "taken", choices };
}

export async function makeSet(c: PoolClient, id: string, files: Films): Promise<void> {
  const drama = await openFor(c, id, "upload");
  const { rows } = await c.query<Slot>(
    `select id, number, season, state, published_at is not null as released from app.episodes
     where drama_id = $1 order by number for no key update`,
    [id],
  );
  const held = new Map(rows.map((slot) => [slot.number, slot]));
  const films = readFilms(files, drama.title);
  const others = films.flatMap(({ kind }, i) =>
    kind === "video" ? [] : [{ path: `files.${i}.name`, code: "NOT_VIDEO", row: i + 1 }],
  );
  if (others.length > 0) throw new Refused("VALIDATION_FAILED", { issues: others });
  const at = ({ number }: Film) => held.get(number ?? 0);
  const questions = films.flatMap((film, file): Question[] => {
    const question = ask(film, at(film));
    return question ? [{ file, name: film.name, number: film.number, ...question }] : [];
  });
  if (questions.length > 0) throw new Refused("SET_QUESTIONS", { questions });

  await fill(c, id, { rows, wanted: films.filter(({ answer }) => answer !== "skip"), at });
}

interface Settled {
  rows: readonly Slot[];
  wanted: readonly Film[];
  at: (film: Film) => Slot | undefined;
}
/** A draft that gives its number away gets the lowest free one. Whatever names no season stands in that of its place. */
async function fill(c: PoolClient, id: string, { rows, wanted, at }: Settled): Promise<void> {
  const away = wanted
    .filter(({ answer }) => answer === "renumber")
    .flatMap((film) => at(film) ?? []);
  const slots = wanted
    .filter((film) => !at(film) || film.answer === "renumber")
    .map(({ number, season, title }) => ({
      number: number ?? 0,
      season: season ?? undefined,
      title,
    }));
  const places = freeNumbers([...rows, ...slots].map(({ number }) => number)).slice(0, away.length);
  if (places.length < away.length) throw new Refused("EPISODES_FULL");
  const seasons = seasonsAlong([
    ...rows.filter((slot) => !away.includes(slot)),
    ...slots,
    ...places.map((number) => ({ number })),
  ]);
  await c.query(
    `update app.episodes e set number = place.number, season = place.season
     from unnest($1::uuid[], $2::int[], $3::int[]) place (id, number, season) where e.id = place.id`,
    [away.map((slot) => slot.id), places, places.map((number) => seasons.get(number))],
  );
  const placed = slots.map((slot) => ({ ...slot, season: seasons.get(slot.number) }));
  if (placed.length > 0) await add(c, id, placed);
}

interface Made {
  files: { name: string; number: number | null; episode_id: string | null }[];
  episodes: Episode[];
}
/** Each file and the episode its upload belongs to. */
export async function madeSet(c: PoolClient, id: string, files: Films): Promise<Made> {
  const { episodes } = await ownEpisodes(c, id);
  const places = readFilms(files).map(({ name, number, answer }) => {
    const place = answer === "skip" ? null : number;
    return {
      name,
      number: place,
      episode_id: episodes.find((e) => e.number === place)?.id ?? null,
    };
  });
  return { files: places, episodes };
}
