// @tribe/fixtures (P002 J): planted values for the redaction test (JRN-1111). None of them is real.
export const PLANTED = {
  bearer: "Bearer tribeplantedtoken0123456789abcdef",
  cookie: "tribe_sid=plantedcookie9f8e7d6c5b4a",
  email: "planted.person@example.com",
  phone: "+919876543210",
  otpCode: "482913",
  mediaLink: "https://media.example.invalid/hls/clip9/master.m3u8?t=plantedmediatoken42",
  card: "4111111111111111",
  upi: "planted@okaxis",
} as const;
export const plantedValues = (): string[] => [
  "tribeplantedtoken0123456789abcdef", "plantedcookie9f8e7d6c5b4a", PLANTED.email, PLANTED.phone, "9876543210",
  PLANTED.otpCode, "plantedmediatoken42", PLANTED.card, PLANTED.upi,
];
export * from "./concurrency";
export * from "./standard";
export * from "./faults";
export * from "./expiry";
export * from "./drama";
