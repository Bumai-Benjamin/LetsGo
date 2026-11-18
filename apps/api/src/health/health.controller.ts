import { Controller, Get, Inject } from "@nestjs/common";
import type { Redis } from "ioredis";
import type pg from "pg";
import { Public } from "../auth/auth.guard.js";
import { PG_POOL } from "../database/database.module.js";
import { REDIS } from "../redis/redis.module.js";

type Check = "up" | "down" | "not_configured";

export interface HealthReport {
  status: "ok" | "degraded";
  database: Check;
  redis: Check;
  routing: Check;
  search: Check;
}

const CHECK_TIMEOUT_MS = 2_000;

function withTimeout<T>(work: Promise<T>): Promise<T> {
  return Promise.race([
    work,
    new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new Error("timed out")),
        CHECK_TIMEOUT_MS,
      ).unref(),
    ),
  ]);
}

/** GET /v1/health: used by the hosting platform and uptime checks (no login needed). */
@Controller("health")
export class HealthController {
  constructor(
    @Inject(PG_POOL) private readonly pool: pg.Pool,
    @Inject(REDIS) private readonly redis: Redis | null,
  ) {}

  @Public()
  @Get()
  async check(): Promise<HealthReport> {
    const [database, redis] = await Promise.all([
      this.checkDatabase(),
      this.checkRedis(),
    ]);
    // Routing and search are hosted services, wired up with LG-91.
    const report: HealthReport = {
      status: "ok",
      database,
      redis,
      routing: "not_configured",
      search: "not_configured",
    };
    if (database !== "up" || redis === "down") report.status = "degraded";
    return report;
  }

  private async checkDatabase(): Promise<Check> {
    try {
      // Also proves PostGIS is installed where the schema expects it.
      await withTimeout(
        this.pool.query("select extensions.postgis_lib_version()"),
      );
      return "up";
    } catch {
      return "down";
    }
  }

  private async checkRedis(): Promise<Check> {
    if (!this.redis) return "not_configured";
    try {
      return (await withTimeout(this.redis.ping())) === "PONG" ? "up" : "down";
    } catch {
      return "down";
    }
  }
}
