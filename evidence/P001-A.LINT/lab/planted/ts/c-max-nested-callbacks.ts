export function walk(xs: readonly number[]): void {
  xs.forEach((a) => {
    xs.forEach((b) => {
      xs.forEach((c) => {
        xs.forEach((d) => {
          console.log(a + b + c + d);
        });
      });
    });
  });
}
