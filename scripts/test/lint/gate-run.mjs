// L2-L5 exercise make lint in disposable repos. L1 only exercises individual tools.
import { tempRepo as baseRepo } from "./lint-run.mjs";

/**
 * @param {import("node:test").TestContext} t
 * @param {Record<string, string>} [files]
 */
export const tempRepo = (t, files = {}) => baseRepo(t, files);
