import { describe, expect, it } from "vitest";
import { poolConfig } from "./database.module.js";

describe("poolConfig", () => {
  it("does not use SSL for a database on this machine", () => {
    const config = poolConfig({
      DATABASE_URL: "postgres://postgres:postgres@localhost:5432/letsgo",
    });
    expect(config.ssl).toBe(false);
  });

  it("verifies the server when a CA certificate is given", () => {
    const config = poolConfig({
      DATABASE_URL: "postgresql://u:p@pooler.example.com:5432/postgres",
      DATABASE_CA_CERT: "-----BEGIN CERTIFICATE-----",
    });
    expect(config.ssl).toEqual({
      ca: "-----BEGIN CERTIFICATE-----",
      rejectUnauthorized: true,
    });
  });

  it("still encrypts without a CA, and drops SSL settings from the URL", () => {
    const config = poolConfig({
      DATABASE_URL:
        "postgresql://u:p@pooler.example.com:5432/postgres?sslmode=require&application_name=api",
    });
    expect(config.ssl).toEqual({ rejectUnauthorized: false });
    expect(config.connectionString).not.toContain("sslmode");
    expect(config.connectionString).toContain("application_name=api");
  });
});
