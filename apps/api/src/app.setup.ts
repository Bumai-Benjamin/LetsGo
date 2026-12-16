import type { INestApplication } from "@nestjs/common";

/** Settings shared by the real server and the tests: every route lives under /v1. */
export function configureApp<T extends INestApplication>(app: T): T {
  app.setGlobalPrefix("v1");
  app.enableShutdownHooks();
  return app;
}
