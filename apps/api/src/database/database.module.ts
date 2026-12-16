import {
  Global,
  Inject,
  Logger,
  Module,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import type { Env } from "../config/env.js";
import * as schema from "./schema.js";

export const PG_POOL = Symbol("PG_POOL");
export const DB = Symbol("DB");
export type Database = NodePgDatabase<typeof schema>;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

/**
 * Connection settings for the Supabase database. Remote connections are always
 * encrypted; with DATABASE_CA_CERT set, the server's certificate is also checked.
 */
export function poolConfig(env: {
  DATABASE_URL: string;
  DATABASE_CA_CERT?: string | undefined;
}): pg.PoolConfig {
  const url = new URL(env.DATABASE_URL);
  // SSL comes from the options below; settings in the URL would override them.
  for (const param of ["ssl", "sslmode", "sslcert", "sslkey", "sslrootcert"]) {
    url.searchParams.delete(param);
  }
  const isLocal = LOCAL_HOSTS.has(url.hostname);
  return {
    connectionString: url.toString(),
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    ssl: isLocal
      ? false
      : env.DATABASE_CA_CERT
        ? { ca: env.DATABASE_CA_CERT, rejectUnauthorized: true }
        : { rejectUnauthorized: false },
  };
}

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const logger = new Logger("Database");
        const caCert = config.get("DATABASE_CA_CERT", { infer: true });
        if (!caCert) {
          logger.warn(
            "DATABASE_CA_CERT is not set: the connection is encrypted but the server is not verified",
          );
        }
        const pool = new pg.Pool(
          poolConfig({
            DATABASE_URL: config.get("DATABASE_URL", { infer: true }),
            DATABASE_CA_CERT: caCert,
          }),
        );
        // An idle connection dropped by the server must not crash the API.
        pool.on("error", (error) =>
          logger.error(`Idle database connection failed: ${error.message}`),
        );
        return pool;
      },
    },
    {
      provide: DB,
      inject: [PG_POOL],
      useFactory: (pool: pg.Pool): Database =>
        drizzle({ client: pool, schema }),
    },
  ],
  exports: [PG_POOL, DB],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(PG_POOL) private readonly pool: pg.Pool) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
