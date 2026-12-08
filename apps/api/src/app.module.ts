import { DynamicModule, Module, type Type } from "@nestjs/common";
import { HealthController } from "./health.controller";
import { OpenApiController } from "./openapi";
import { AuthController, MeController } from "./auth";
@Module({})
export class AppModule {
  static register(extra: Type[] = []): DynamicModule { return { module: AppModule, imports: extra, controllers: [HealthController, OpenApiController, AuthController, MeController] }; }
}
