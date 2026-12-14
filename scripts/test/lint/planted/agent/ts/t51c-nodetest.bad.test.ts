import { skip, todo } from "node:test";
import * as nt from "node:test";
import { only } from "node:test";
import { expectFailure } from "node:test";
void skip("skipped", () => {});
void todo("later", () => {});
void nt.test("namespace", () => {});
void only("focused", () => {});
void expectFailure("expected to fail", () => {});
