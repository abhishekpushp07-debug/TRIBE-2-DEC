// The sheet for a report to the authorities (VD-715.08): one line for every field of their forms, with what we know or who fills it in.
// NCMEC's names are those of report.cybertip.org/ispws/documentation, read on 22 December 2026. The portal's form opens only after
// a login, so its lines are checked at the first test report (OA-11).
/** A value of ours, or who fills it in. */
export type Said = string | null | { fill: string };
interface File {
  sha256: string;
  uploadedAt: string;
  /** Whether it was ever at a public address. */
  shown: "yes" | "no";
}
export interface Facts {
  id: string;
  /** Where a guest could see it. */
  url: string | null;
  profile: string | null;
  reportedAt: string | null;
  openedAt: string;
  person: {
    id: string;
    phone: Said;
    name: string | null;
    bio: string | null;
    handle: string | null;
  };
  files: File[];
}
export type Field = { field: string; value: string } | { field: string; fill: string };

const YOU = { fill: "whoever files the report" };
const NOT_KEPT = { fill: "we do not keep it" };
const line = ([field, said]: [string, Said]): Field => {
  if (typeof said === "string" && said !== "") return { field, value: said };
  return { field, fill: typeof said === "object" && said !== null ? said.fill : "not on record" };
};

function told({ id, reportedAt, openedAt, files }: Facts): string {
  const how =
    reportedAt === null
      ? `Our own checks found it on ${openedAt}.`
      : `It was reported to us on ${reportedAt}.`;
  return `${how} A person of our child safety team confirmed it. The account is frozen and ${files.length} files are kept sealed. Our case: ${id}.`;
}
const happened = (f: Facts): string => f.files[0]?.uploadedAt ?? f.reportedAt ?? f.openedAt;
const hashes = (f: Facts): string => f.files.map((file) => file.sha256).join("\n");

const cybercrime = (f: Facts): [string, Said][] => [
  ["Category", "Online child sexual abuse material"],
  ["Date and time of the incident", happened(f)],
  ["Reason for a delay in reporting", YOU],
  ["State", YOU],
  ["District", YOU],
  ["Police station", YOU],
  ["Where it happened", "Website"],
  ["Website address", f.url],
  ["Evidence", hashes(f)],
  ["Description", told(f)],
  ["Suspect: name", f.person.name],
  ["Suspect: mobile number", f.person.phone],
  ["Suspect: account", f.person.id],
  ["Suspect: address", NOT_KEPT],
  ["Complainant: name", YOU],
  ["Complainant: mobile number", YOU],
  ["Complainant: email", YOU],
  ["Complainant: address", YOU],
];
const ncmec = (f: Facts): [string, Said][] => [
  ["incidentType", "Child Pornography (possession, manufacture, and distribution)"],
  ["platform", "Tribe"],
  ["incidentDateTime", happened(f)],
  ["escalateToHighPriority", YOU],
  ["url", f.url],
  ["reportingPerson.firstName", YOU],
  ["reportingPerson.lastName", YOU],
  ["reportingPerson.email", YOU],
  ["contactPerson", YOU],
  ["person.phone", f.person.phone],
  ["espIdentifier", f.person.id],
  ["espService", "Tribe"],
  ["screenName", f.person.handle],
  ["displayName", f.person.name],
  ["profileUrl", f.profile],
  ["profileBio", f.person.bio],
  ["ipCaptureEvent", NOT_KEPT],
  ["accountTemporarilyDisabled", "true"],
  ["originalFileName", NOT_KEPT],
  ["originalFileHash", hashes(f)],
  ["uploadedToEspTimestamp", f.files.map((file) => file.uploadedAt).join("\n")],
  ["locationOfFile", f.url],
  ["fileViewedByEsp", YOU],
  ["publiclyAvailable", String(f.files.some((file) => file.shown === "yes"))],
  ["additionalInfo", told(f)],
];
export const sheet = (f: Facts): { route: string; address: string; fields: Field[] }[] => [
  { route: "cybercrime", address: "https://cybercrime.gov.in", fields: cybercrime(f).map(line) },
  { route: "ncmec", address: "https://report.cybertip.org", fields: ncmec(f).map(line) },
];
