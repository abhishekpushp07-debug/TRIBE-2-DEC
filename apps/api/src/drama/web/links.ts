// VD-322.04, .07 and .13: what a share link says, and the way from the page into the app. Runs in the browser. The edge keeps one
// page for a code, whatever stands behind its "?", so only this script reads that.

/** The second to begin at, and the id of the link that was sent, for the watch records. */
export interface Link {
  second: number;
  id: string;
}
export function readLink(address: string): Link {
  const { searchParams } = new URL(address);
  const [at = "", id = ""] = ["t", "l"].map((name) => searchParams.get(name) ?? "");
  return { second: /^\d{1,5}$/u.test(at) ? Number(at) : 0, id: /^\w{1,16}$/u.test(id) ? id : "" };
}

const isAndroid = (): boolean => /android/iu.test(navigator.userAgent);
/** Null where our app does not run, or is not in the store yet: no button there leads to it. */
export const appHere = (app: string): string | null => (app !== "" && isAndroid() ? app : null);

interface Place extends Link {
  code: string;
}
/**
 * The app opens at the same episode and second. Without the app the store opens, with the same place in the note that an app
 * gets at its first start after the install.
 */
export function appLink(app: string, { code, second, id }: Place): string {
  const mark = id === "" ? "" : `&l=${id}`;
  const note = encodeURIComponent(`s=${code}&t=${second}${mark}`);
  const store = `https://play.google.com/store/apps/details?id=${app}&referrer=${note}`;
  const parts = [
    "scheme=https",
    `package=${app}`,
    `S.browser_fallback_url=${encodeURIComponent(store)}`,
  ];
  return `intent://${location.host}/s/${code}?t=${second}${mark}#Intent;${parts.join(";")};end`;
}
