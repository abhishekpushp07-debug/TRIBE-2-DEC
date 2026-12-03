// Canonical list of public keys trusted to sign GET /api/v1/flags (decision 0007). Public keys only; never a private
// key. Add a key here before the server starts signing with it, so old clients keep verifying during rotation.
// Open item: "prod-1" is created at the release phase (Tribe 98) and added here then.
export const trustedKeys: Readonly<Record<string, string>> = Object.freeze({
  "preview-1": "JvTlhxGtn85NhDBco4cY63uSfwa9StilUDQqFdnlHeE=", // base64, raw 32-byte Ed25519 public key
});
