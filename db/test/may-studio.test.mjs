// The stand-in of 0049: the owner may, a stranger may not, and a right that nobody wrote down is nobody's.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { Stage, only } from "./drama.ts";

const s = await Stage.open("may_studio");
after(() => s.close());

test("the owner of a channel may do what is written, a stranger and a guest nothing", async () => {
  const [owner, stranger] = [await s.account(), await s.account()];
  const add = "insert into app.channels (owner_id, name) values ($1, 'One') returning id";
  const channel = only(await s.seed(add, [owner.id])).id;
  const may = async (
    /** @type {import("./drama.ts").Account | null} */ who,
    /** @type {string} */ wanted,
  ) => only(await s.as(who, "select app.may_studio($1, $2)::text as word", [channel, wanted])).word;
  assert.deepEqual(
    [
      await may(owner, "edit"),
      await may(owner, "fly"),
      await may(stranger, "edit"),
      await may(null, "read"),
    ],
    ["true", "false", "false", "false"],
  );
});
