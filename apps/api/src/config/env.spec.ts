import { describe, expect, it } from "vitest";
import { validateEnv } from "./env.js";

const valid = {
  SUPABASE_URL: "https://uzuenxiysilffubogrwt.supabase.co/",
  DATABASE_URL:
    "postgresql://postgres.ref:secret@pooler.example.com:5432/postgres",
};

describe("validateEnv", () => {
  it("fills in defaults and tidies the Supabase URL", () => {
    const env = validateEnv(valid);
    expect(env.PORT).toBe(3000);
    expect(env.NODE_ENV).toBe("development");
    expect(env.SUPABASE_URL).toBe("https://uzuenxiysilffubogrwt.supabase.co");
    expect(env.REDIS_URL).toBeUndefined();
  });

  it("treats blank optional values as not set and restores line breaks in the CA", () => {
    const env = validateEnv({
      ...valid,
      REDIS_URL: " ",
      DATABASE_CA_CERT: "-----BEGIN-----\\nabc",
    });
    expect(env.REDIS_URL).toBeUndefined();
    expect(env.DATABASE_CA_CERT).toBe("-----BEGIN-----\nabc");
  });

  it("lists every problem at once", () => {
    expect(() =>
      validateEnv({
        SUPABASE_URL: "not a url",
        DATABASE_URL: "mysql://x",
        REDIS_URL: "http://x",
      }),
    ).toThrow(/SUPABASE_URL[\s\S]*DATABASE_URL[\s\S]*REDIS_URL/);
  });
});
