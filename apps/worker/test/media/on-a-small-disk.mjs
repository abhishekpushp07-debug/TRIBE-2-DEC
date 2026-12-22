// Started by onSmallDisk() on a disk of its own: makes one run of qualities there and prints what kind of end it had.
import { jobFolder } from "../../dist/src/media/cage.js";
import { inspect } from "../../dist/src/media/inspect.js";
import { qualities } from "../../dist/src/media/qualities.js";

const [film = "", which = "", disk = "", promised = ""] = process.argv.slice(2);
const dir = `${disk}/job`;
await jobFolder(dir);
const video = await inspect(film, dir);
if (promised !== "0") video.seconds = Number(promised);
const plan = await qualities([film, video], { dir, tag: null });
const end = await plan
  .make(which === "first" ? "first" : "rest", () => null)
  .then(
    () => "made",
    (/** @type {unknown} */ error) => (error instanceof Error ? error.constructor.name : "unknown"),
  );
console.log(end);
