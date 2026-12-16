import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { createRemoteJWKSet } from "jose";
import type { Env } from "../config/env.js";
import { AuthGuard } from "./auth.guard.js";
import { JWT_VERIFIER, JwtVerifier } from "./jwt-verifier.js";

@Module({
  providers: [
    {
      provide: JWT_VERIFIER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const supabaseUrl = config.get("SUPABASE_URL", { infer: true });
        // Supabase publishes its token-signing keys here; jose caches and refreshes them.
        const keys = createRemoteJWKSet(
          new URL(`${supabaseUrl}/auth/v1/.well-known/jwks.json`),
        );
        return new JwtVerifier(keys, `${supabaseUrl}/auth/v1`);
      },
    },
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
  exports: [JWT_VERIFIER],
})
export class AuthModule {}
