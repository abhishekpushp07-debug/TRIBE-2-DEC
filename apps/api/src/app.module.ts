import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller";
import { AuthController, MeController } from "./auth";
import * as catalogue from "./drama/catalogue";
import * as playback from "./drama/playback";
import * as uploads from "./drama/uploads";
import * as watch from "./drama/watch";

@Module({ controllers: [HealthController, AuthController, MeController,
  ...catalogue.CONTROLLERS, ...uploads.CONTROLLERS, ...playback.CONTROLLERS, ...watch.CONTROLLERS] })
export class AppModule {}
