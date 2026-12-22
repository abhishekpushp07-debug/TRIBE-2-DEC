// The browsers of this machine, and the screens they stand for. Test data only.
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  type Browser,
  type BrowserContextOptions,
  type BrowserType,
  chromium,
  firefox,
  webkit,
} from "playwright";
import { atEnd } from "./drama-lab.ts";

const ENGINES: [name: string, type: BrowserType][] = [
  ["Chrome", chromium],
  ["Firefox", firefox],
  ["Safari's engine", webkit],
];
/** Playwright looks for its own builds; a machine may hold another one under the plain name (scripts/ui-runner.mjs). */
function programOf(type: BrowserType): string | undefined {
  const plain = join(process.env.PLAYWRIGHT_BROWSERS_PATH ?? "", type.name());
  return [type.executablePath(), plain].find((path) => path !== "" && existsSync(path));
}
export interface Engine {
  name: string;
  browser: Browser;
}
/** Every engine that is installed. The names of the others are printed: what they would show was not run. */
export async function engines(): Promise<Engine[]> {
  const found: Engine[] = [];
  for (const [name, type] of ENGINES) {
    const executablePath = programOf(type);
    if (executablePath === undefined) {
      console.log(`${name} is not on this machine: not run`);
      continue;
    }
    const browser = await type.launch({ executablePath });
    atEnd(() => browser.close());
    found.push({ name, browser });
  }
  return found;
}

const ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Mobile Safari/537.36";
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true };
export const SIZES = {
  android: { ...phone, userAgent: ANDROID },
  iphone: { ...phone, userAgent: IPHONE },
  desktop: { viewport: { width: 1280, height: 800 } },
} satisfies Record<string, BrowserContextOptions>;
