// Environment variables the API needs, checked once at startup so a missing or
// mistyped value stops the server with a clear message instead of failing later.
import { z } from "zod";

const blankAsUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

export const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  SUPABASE_URL: z
    .url({ protocol: /^https?$/ })
    .transform((url) => url.replace(/\/+$/, "")),
  DATABASE_URL: z
    .string()
    .regex(/^postgres(ql)?:\/\//, "must be a postgres:// connection string"),
  DATABASE_CA_CERT: z.preprocess(
    blankAsUndefined,
    z
      .string()
      .optional()
      .transform((pem) => pem?.replace(/\\n/g, "\n")),
  ),
  REDIS_URL: z.preprocess(
    blankAsUndefined,
    z.url({ protocol: /^rediss?$/ }).optional(),
  ),
});

export type Env = z.infer<typeof envSchema>;

/** Used by ConfigModule: returns the parsed values or throws with every problem listed. */
export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    throw new Error(
      `Invalid environment variables:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}
