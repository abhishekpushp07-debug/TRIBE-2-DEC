export function outer(): () => () => () => number {
  return function one() {
    return function two() {
      return function three() {
        return function four() {
          return 4;
        }();
      };
    };
  };
}
