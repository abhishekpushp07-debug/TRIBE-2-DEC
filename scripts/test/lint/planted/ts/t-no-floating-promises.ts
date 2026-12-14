import { test } from "node:test";
async function save(): Promise<void> {
  await Promise.resolve();
}
export function run(): void {
  save();
}
test("saves", async () => {
  await save();
});
