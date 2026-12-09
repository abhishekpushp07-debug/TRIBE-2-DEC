export function grade(score: number): string {
  if (score > 95) {
    return "g0";
  }
  if (score > 90) {
    return "g1";
  }
  if (score > 85) {
    return "g2";
  }
  if (score > 80) {
    return "g3";
  }
  if (score > 75) {
    return "g4";
  }
  if (score > 70) {
    return "g5";
  }
  if (score > 65) {
    return "g6";
  }
  if (score > 60) {
    return "g7";
  }
  if (score > 55) {
    return "g8";
  }
  if (score > 50) {
    return "g9";
  }
  return "none";
}
