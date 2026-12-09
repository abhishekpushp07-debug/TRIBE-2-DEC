export function label(ok: boolean): string {
  if (!ok) {
    console.log("bad");
  } else {
    console.log("good");
  }
  return ok ? "y" : "n";
}
