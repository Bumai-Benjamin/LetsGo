// End-to-end tests of the API against a real database with the Supabase migrations
// applied. They run in CI, and locally when TEST_DATABASE_URL is set.
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  SignJWT,
  type CryptoKey,
} from "jose";
import pg from "pg";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const databaseUrl = process.env.TEST_DATABASE_URL;
const ISSUER = "https://test-project.supabase.co/auth/v1";
const RIDER_ID = "a1b2c3d4-0000-4000-8000-0000000000a1";
const NO_PROFILE_ID = "a1b2c3d4-0000-4000-8000-0000000000a2";
const NEW_RIDER_ID = "a1b2c3d4-0000-4000-8000-0000000000a3";
const TEST_USERS = [RIDER_ID, NO_PROFILE_ID, NEW_RIDER_ID];

describe.skipIf(!databaseUrl)("API with a real database", () => {
  let app: INestApplication;
  let db: pg.Client;
  let privateKey: CryptoKey;

  const tokenFor = (
    userId: string,
    issuer = ISSUER,
    claims: Record<string, string> = {},
  ) =>
    new SignJWT({ role: "authenticated", ...claims })
      .setProtectedHeader({ alg: "ES256", kid: "test-key" })
      .setIssuer(issuer)
      .setAudience("authenticated")
      .setSubject(userId)
      .setExpirationTime("10m")
      .sign(privateKey);

  beforeAll(async () => {
    // ConfigModule reads these when the app module is first imported.
    process.env.DATABASE_URL = databaseUrl;
    process.env.SUPABASE_URL = "https://test-project.supabase.co";
    delete process.env.REDIS_URL;

    db = new pg.Client({ connectionString: databaseUrl });
    await db.connect();
    await db.query("delete from public.riders where user_id = any($1)", [
      TEST_USERS,
    ]);
    await db.query("delete from public.users where id = any($1)", [TEST_USERS]);
    await db.query("delete from auth.users where id = any($1)", [TEST_USERS]);
    await db.query("insert into auth.users (id) values ($1), ($2), ($3)", [
      RIDER_ID,
      NO_PROFILE_ID,
      NEW_RIDER_ID,
    ]);
    await db.query(
      "insert into public.users (id, phone, first_name, last_name) values ($1, '+264811234567', 'Ndapewa', 'Shilongo')",
      [RIDER_ID],
    );
    await db.query("insert into public.riders (user_id) values ($1)", [
      RIDER_ID,
    ]);

    const pair = await generateKeyPair("ES256");
    privateKey = pair.privateKey;
    const jwk = {
      ...(await exportJWK(pair.publicKey)),
      kid: "test-key",
      alg: "ES256",
    };

    const { AppModule } = await import("../src/app.module.js");
    const { configureApp } = await import("../src/app.setup.js");
    const { JWT_VERIFIER, JwtVerifier } =
      await import("../src/auth/jwt-verifier.js");
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(JWT_VERIFIER)
      .useValue(new JwtVerifier(createLocalJWKSet({ keys: [jwk] }), ISSUER))
      .compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    if (db) {
      await db.query("delete from public.riders where user_id = any($1)", [
        TEST_USERS,
      ]);
      await db.query("delete from public.users where id = any($1)", [
        TEST_USERS,
      ]);
      await db.query("delete from auth.users where id = any($1)", [TEST_USERS]);
      await db.end();
    }
  });

  it("GET /v1/health works without logging in and reaches the database", async () => {
    const response = await request(app.getHttpServer())
      .get("/v1/health")
      .expect(200);
    expect(response.body).toEqual({
      status: "ok",
      database: "up",
      redis: "not_configured",
      routing: "not_configured",
      search: "not_configured",
    });
  });

  it("GET /v1/me needs a login", async () => {
    const response = await request(app.getHttpServer())
      .get("/v1/me")
      .expect(401);
    expect(response.body).toEqual({
      code: "UNAUTHORIZED",
      message: "Log in to continue",
    });
  });

  it("GET /v1/me refuses a token from another project", async () => {
    const token = await tokenFor(
      RIDER_ID,
      "https://someone-else.supabase.co/auth/v1",
    );
    await request(app.getHttpServer())
      .get("/v1/me")
      .set("Authorization", `Bearer ${token}`)
      .expect(401);
  });

  it("GET /v1/me returns the logged-in rider's profile", async () => {
    const token = await tokenFor(RIDER_ID);
    const response = await request(app.getHttpServer())
      .get("/v1/me")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    expect(response.body).toEqual({
      id: RIDER_ID,
      phone: "+264811234567",
      firstName: "Ndapewa",
      lastName: "Shilongo",
      status: "active",
      isRider: true,
      isDriver: false,
    });
  });

  it("GET /v1/me says when the profile is not created yet", async () => {
    const token = await tokenFor(NO_PROFILE_ID);
    const response = await request(app.getHttpServer())
      .get("/v1/me")
      .set("Authorization", `Bearer ${token}`)
      .expect(404);
    expect(response.body.code).toBe("PROFILE_NOT_FOUND");
  });

  it("PATCH /v1/me needs a first name to create a new profile", async () => {
    const token = await tokenFor(NO_PROFILE_ID, ISSUER, {
      phone: "264810000002",
    });
    const response = await request(app.getHttpServer())
      .patch("/v1/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ lastName: "Amutenya" })
      .expect(400);
    expect(response.body.code).toBe("FIRST_NAME_REQUIRED");
  });

  it("PATCH /v1/me refuses an invalid email", async () => {
    const token = await tokenFor(RIDER_ID);
    const response = await request(app.getHttpServer())
      .patch("/v1/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ email: "not-an-email" })
      .expect(400);
    expect(response.body).toMatchObject({
      code: "INVALID_INPUT",
      message: "Enter a valid email address",
    });
  });

  it("PATCH /v1/me creates the profile from the phone in the login token", async () => {
    const token = await tokenFor(NEW_RIDER_ID, ISSUER, {
      phone: "264817654321",
    });
    const expected = {
      id: NEW_RIDER_ID,
      phone: "+264817654321",
      firstName: "Johanna",
      status: "active",
      isRider: true,
      isDriver: false,
    };
    const first = await request(app.getHttpServer())
      .patch("/v1/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ firstName: " Johanna " })
      .expect(200);
    expect(first.body).toEqual(expected);

    // The app retries saves when signal drops, so the same body twice is safe.
    const again = await request(app.getHttpServer())
      .patch("/v1/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ firstName: "Johanna" })
      .expect(200);
    expect(again.body).toEqual(expected);
  });

  it("PATCH /v1/me changes and clears fields on an existing profile", async () => {
    const token = await tokenFor(NEW_RIDER_ID, ISSUER, {
      phone: "264817654321",
    });
    const added = await request(app.getHttpServer())
      .patch("/v1/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ lastName: "Nangolo", email: "johanna@example.com" })
      .expect(200);
    expect(added.body).toMatchObject({
      firstName: "Johanna",
      lastName: "Nangolo",
      email: "johanna@example.com",
    });

    const cleared = await request(app.getHttpServer())
      .patch("/v1/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ lastName: "", email: "" })
      .expect(200);
    expect(cleared.body).not.toHaveProperty("lastName");
    expect(cleared.body).not.toHaveProperty("email");
  });
});
