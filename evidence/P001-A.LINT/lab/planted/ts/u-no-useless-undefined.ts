export function label(flag: boolean): string {
  let text: string | undefined = undefined;
  if (flag) {
    text = "on";
  }
  return text ?? "off";
}
