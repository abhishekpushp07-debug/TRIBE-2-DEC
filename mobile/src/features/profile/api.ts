// Tribe 17 P2: the profile routes through the auth client (T11 retry and one Idempotency-Key per action,
// the session refresh, T12 client protocol). Query keys carry the account id; sign-out clears the whole cache (T9-R1).
import { authed } from "@/src/features/auth/session";

import type { FieldChange, FieldName, Profile } from "./logic";

export type Preview = { as: "guest" | "campus"; fields: Partial<Record<FieldName, string | null>> };

export const keys = {
  me: (account: string) => ["profile", account, "me"] as const,
  preview: (account: string, as: "guest" | "campus") => ["profile", account, "preview", as] as const,
};

export const getMe = () => authed<Profile>("/api/v1/profile/me");

export const saveMe = (expected_rev: number, fields: Partial<Record<FieldName, FieldChange>>) =>
  authed<Profile>("/api/v1/profile/me", { method: "PATCH", body: { expected_rev, fields } });

export const getPreview = (as: "guest" | "campus") => authed<Preview>(`/api/v1/profile/me/preview?as=${as}`);
