// Trusted signing keys (decision 0007, REQ-27), mirrored from mobile/src/flags/trusted_keys.ts. The key lists are
// generated from it. "preview-1" is trusted only by a positive preview signal:
// - a development build (NODE_ENV "development", the web equivalent of __DEV__), or
// - a backend URL containing ".preview." (the backend's canonical detection).
// Anything else, including a missing URL, is production: it trusts no preview key.
import { PREVIEW_BUILD_KEYS, PRODUCTION_BUILD_KEYS } from "../generated/flags.js";

export function isPreviewBuild(dev, backendUrl) {
  return dev === true || (typeof backendUrl === "string" && backendUrl.includes(".preview."));
}

export function keysFor(preview) {
  return Object.freeze(preview ? { ...PRODUCTION_BUILD_KEYS, ...PREVIEW_BUILD_KEYS } : { ...PRODUCTION_BUILD_KEYS });
}

export const trustedKeys = keysFor(isPreviewBuild(process.env.NODE_ENV === "development", process.env.REACT_APP_BACKEND_URL));
