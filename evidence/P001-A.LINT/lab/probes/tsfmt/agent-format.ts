type Message = { line: number; ruleId: string | null; message: string };
type Result = { filePath: string; messages: readonly Message[] };
export default function format(results: readonly Result[]): string {
  return results.flatMap((r) => r.messages.map((m) => `${r.filePath}:${m.line} ${m.ruleId ?? "-"}: ${m.message}`)).join("\n");
}
