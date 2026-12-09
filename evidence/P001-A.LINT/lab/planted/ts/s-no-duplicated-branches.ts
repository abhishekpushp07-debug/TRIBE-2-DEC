export function route(n: number): void {
  if (n > 10) {
    console.log("big");
    console.log(n);
  } else if (n > 5) {
    console.log("big");
    console.log(n);
  } else {
    console.log("small");
  }
}
