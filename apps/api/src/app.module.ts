import { DynamicModule, Module, type Type } from "@nestjs/common";
import { HealthController } from "./health.controller";
import { OpenApiController } from "./openapi";
@Module({})
export class AppModule {
  static register(extra: Type[] = []): DynamicModule { return { module: AppModule, imports: extra, controllers: [HealthController, OpenApiController] }; }
}
