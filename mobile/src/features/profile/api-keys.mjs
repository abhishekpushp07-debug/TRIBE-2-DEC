// T17 P3: the avatar query key (dependency-free, so plain Node tests can import it). The account id is part of
// the key and sign-out clears the cache (T9-R1): no account ever reads another's in-memory avatar (JRN-77).
export const keysAvatar = (account, assetId) => ["profile", account, "avatar", assetId];
