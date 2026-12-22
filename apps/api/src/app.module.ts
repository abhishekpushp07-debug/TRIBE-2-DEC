import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller";
import { AuthController, MeController } from "./auth";
import * as catalogue from "./drama/catalogue";
import * as feed from "./drama/feed";
import * as ops from "./drama/ops";
import * as playback from "./drama/playback";
import * as safety from "./drama/safety";
import * as social from "./drama/social";
import * as studio from "./drama/studio";
import * as uploads from "./drama/uploads";
import * as watch from "./drama/watch";

@Module({ controllers: [HealthController, AuthController, MeController,
  ...catalogue.CONTROLLERS, ...uploads.CONTROLLERS, ...playback.CONTROLLERS, ...watch.CONTROLLERS,
  ...feed.CONTROLLERS, ...social.CONTROLLERS, ...safety.CONTROLLERS, ...studio.CONTROLLERS,
  ...ops.CONTROLLERS] })
export class AppModule {}
