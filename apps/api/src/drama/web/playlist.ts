// VD-322.06: the two playlists of a package, read by our own player. Runs in the browser. It reads what our converter writes and
// what HLS says of those lines, and nothing else.

/** One quality, as the main playlist names it. */
export interface Quality {
  /** Lines of picture on the short edge, and bits a second in the heaviest segment. */
  width: number;
  rate: number;
  codecs: string;
  file: string;
}
export interface Captions {
  language: string;
  file: string;
}
export interface Main {
  /** Smallest first. */
  qualities: Quality[];
  captions: Captions[];
}
export interface Segment {
  file: string;
  /** Seconds from the beginning of the episode. */
  from: number;
  to: number;
}
export interface Parts {
  /** The start file, without which no segment can be read. */
  start: string;
  segments: Segment[];
}

/** KEY=value and KEY="value, with commas". */
const PAIR = /([A-Z-]+)=(?:"([^"]*)"|([^,]*))/gu;
function fieldsOf(line: string): (name: string) => string {
  const fields = new Map(
    Array.from(line.matchAll(PAIR), ([, name = "", quoted, plain = ""]) => [name, quoted ?? plain]),
  );
  return (name) => fields.get(name) ?? "";
}
const linesOf = (text: string): string[] => text.split(/\r?\n/u).filter((line) => line !== "");
/** A name in a playlist, seen from the folder of that playlist. */
const beside = (list: string, name: string): string => list.replace(/[^/]*$/u, name);

export function readMain(text: string): Main {
  const lines = linesOf(text);
  const qualities = lines.flatMap((line, i): Quality[] => {
    if (!line.startsWith("#EXT-X-STREAM-INF:")) return [];
    const field = fieldsOf(line);
    const [width, rate] = [Number.parseInt(field("RESOLUTION"), 10), Number(field("BANDWIDTH"))];
    return [{ width, rate, codecs: field("CODECS"), file: lines[i + 1] ?? "" }];
  });
  const captions = lines
    .filter((line) => line.startsWith("#EXT-X-MEDIA:TYPE=SUBTITLES"))
    .map(fieldsOf)
    .map((field) => ({ language: field("LANGUAGE"), file: field("URI") }));
  return { qualities: qualities.sort((a, b) => a.rate - b.rate), captions };
}

/** `list` is the playlist's own name, since every file in it is named from there. */
export function readParts(list: string, text: string): Parts {
  const lines = linesOf(text);
  const start = fieldsOf(lines.find((line) => line.startsWith("#EXT-X-MAP:")) ?? "")("URI");
  let at = 0;
  const segments = lines.flatMap((line, i): Segment[] => {
    const seconds = /^#EXTINF:([\d.]+)/u.exec(line)?.[1];
    if (seconds === undefined) return [];
    const from = at;
    at += Number(seconds);
    return [{ file: beside(list, lines[i + 1] ?? ""), from, to: at }];
  });
  return { start: beside(list, start), segments };
}
