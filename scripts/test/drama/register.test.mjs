// VD-102.01: the decision register and the rulings of 22 December, and one planted line for each thing nobody may say again.
import assert from "node:assert/strict";
import { test } from "node:test";
import { check, copyOf, read } from "./tree.ts";

const REGISTER = "plan/02-decision-register.md";
const RULINGS = "plan/depth/rulings.md";
const SCRIPT = "register-check.ts";

test("VD-102.01 the register holds the rulings of 22 December, and nothing in force says the opposite", () => {
  const { status, said } = check(SCRIPT);
  assert.deepEqual([status, said], [0, ["register-check: 0 problems"]]);
});

test("VD-102.01 a planted line that says the opposite is named with its file and line", (t) => {
  const { dir, edit } = copyOf(t, [REGISTER, RULINGS]);
  // Into D-232, an older decision that is still in force, and then under the rulings.
  const older = read(REGISTER)
    .split("\n")
    .findIndex((line) => line.startsWith("## D-232 "));
  const last = read(RULINGS).split("\n").length;
  for (const planted of [
    "- Every drama opens with 4 free episodes.",
    "- We take Mux for dramas.",
    "- The app plays HEVC at launch.",
    "- The ladder has four qualities.",
    "- A view counts after 30 s.",
    "- Offline copies live for 30 days.",
    "- Sessions live 30 days.",
  ]) {
    edit(REGISTER, (text) =>
      text
        .split("\n")
        .toSpliced(older + 1, 0, planted)
        .join("\n"),
    );
    edit(RULINGS, (text) => `${text}\n${planted}\n`);
    const { status, said } = check(SCRIPT, dir);
    const where = said.map((line) => line.split(": ")[0]);
    const expected = [`${REGISTER}:${older + 2}`, `${RULINGS}:${last + 1}`, "register-check"];
    assert.deepEqual([status, where], [1, expected], planted);
  }
});

test("VD-102.01 a missing decision and a missing ruling are named", (t) => {
  const { dir, edit } = copyOf(t, [REGISTER, RULINGS]);
  edit(REGISTER, (text) => text.replace(/^## D-237 .*$/mu, ""));
  edit(RULINGS, (text) => text.replace(/^18\. .*$/mu, ""));
  const { status, said } = check(SCRIPT, dir);
  assert.equal(status, 1);
  assert.deepEqual(said.slice(0, 2), [
    `${REGISTER}: D-237 is missing`,
    `${RULINGS}: ruling 18 is missing`,
  ]);
});
