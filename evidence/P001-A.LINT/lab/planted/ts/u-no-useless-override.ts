export class Base {
  greet(name: string): string {
    return `hi ${name}`;
  }
}
export class Child extends Base {
  override greet(name: string): string {
    return super.greet(name);
  }
}
