import { skip, todo } from "node:test";
import * as nt from "node:test";
void skip("skipped", () => {});
void todo("later", () => {});
void nt.test("namespace", () => {});
