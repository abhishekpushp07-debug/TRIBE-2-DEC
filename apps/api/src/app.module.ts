import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller";
import { AuthController, MeController } from "./auth";

@Module({ controllers: [HealthController, AuthController, MeController] })
export class AppModule {}
