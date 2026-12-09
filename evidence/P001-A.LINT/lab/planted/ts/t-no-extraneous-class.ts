export class MathUtil {
  static add(a: number, b: number): number {
    return a + b;
  }
}
function Module(_meta: object) {
  return (target: object, _context: ClassDecoratorContext): void => {
    console.log(target);
  };
}
@Module({})
export class AppModule {}
