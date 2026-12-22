export function validDigest(value: string): boolean {
  if (typeof value !== "string" || value.length !== 44) return false;
  const bytes = Buffer.from(value, "base64");
  return bytes.length === 32 && bytes.toString("base64") === value;
}
