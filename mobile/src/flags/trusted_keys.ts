// Canonical list of public keys trusted to sign GET /api/v1/flags (decision 0007). Public keys only; never a private
// key. Add a key here before the server starts signing with it, so old clients keep verifying during rotation.
// Open item: "prod-1" is created at the release phase (Tribe 98) and added to PRODUCTION_KEYS then.
//
// REQ-27: "preview-1" is trusted only by dev/preview builds. A build counts as preview only when that is positive:
// - a development build (__DEV__), or
// - its backend URL is a preview URL, using the same rule as the backend's canonical detection (".preview." in the URL).
// Anything else, including an unknown or missing URL, is a production build: it trusts no preview key, so a
// production server that signed with preview-1 would be treated exactly like a failed fetch (built-in defaults).
const PREVIEW_KEYS: Readonly<Record<string, string>> = Object.freeze({
  "preview-1": "JvTlhxGtn85NhDBco4cY63uSfwa9StilUDQqFdnlHeE=", // base64, raw 32-byte Ed25519 public key
});
const PRODUCTION_KEYS: Readonly<Record<string, string>> = Object.freeze({});

declare const __DEV__: boolean | undefined;

export function isPreviewBuild(dev: boolean | undefined, backendUrl: string | undefined): boolean {
  return dev === true || (typeof backendUrl === "string" && backendUrl.includes(".preview."));
}

export function keysFor(preview: boolean): Readonly<Record<string, string>> {
  return Object.freeze(preview ? { ...PRODUCTION_KEYS, ...PREVIEW_KEYS } : { ...PRODUCTION_KEYS });
}

export const trustedKeys: Readonly<Record<string, string>> = keysFor(
  isPreviewBuild(typeof __DEV__ === "undefined" ? undefined : __DEV__, process.env.EXPO_PUBLIC_BACKEND_URL),
);
