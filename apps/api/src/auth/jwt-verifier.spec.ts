import {
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  SignJWT,
  type CryptoKey,
} from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { bearerToken } from "./auth.guard.js";
import { JwtVerifier } from "./jwt-verifier.js";

const ISSUER = "https://test-project.supabase.co/auth/v1";
const USER_ID = "4f3c2a1e-0000-4000-8000-000000000001";

let privateKey: CryptoKey;
let verifier: JwtVerifier;

function token(
  claims: Record<string, unknown> = {},
  options: { expiresIn?: string } = {},
) {
  return new SignJWT({
    role: "authenticated",
    phone: "264811234567",
    aal: "aal1",
    ...claims,
  })
    .setProtectedHeader({ alg: "ES256", kid: "test-key" })
    .setIssuer(ISSUER)
    .setAudience("authenticated")
    .setSubject(USER_ID)
    .setIssuedAt()
    .setExpirationTime(options.expiresIn ?? "1h")
    .sign(privateKey);
}

beforeAll(async () => {
  const pair = await generateKeyPair("ES256");
  privateKey = pair.privateKey;
  const jwk = {
    ...(await exportJWK(pair.publicKey)),
    kid: "test-key",
    alg: "ES256",
  };
  verifier = new JwtVerifier(createLocalJWKSet({ keys: [jwk] }), ISSUER);
});

describe("JwtVerifier", () => {
  it("accepts a valid Supabase access token", async () => {
    await expect(verifier.verify(await token())).resolves.toMatchObject({
      userId: USER_ID,
      role: "authenticated",
      phone: "264811234567",
      aal: "aal1",
    });
  });

  it("rejects an expired token", async () => {
    const expired = await token({}, { expiresIn: "-1m" });
    await expect(verifier.verify(expired)).rejects.toThrow(
      "Access token has expired",
    );
  });

  it("rejects a token from another Supabase project", async () => {
    const other = await new SignJWT({})
      .setProtectedHeader({ alg: "ES256", kid: "test-key" })
      .setIssuer("https://someone-else.supabase.co/auth/v1")
      .setAudience("authenticated")
      .setSubject(USER_ID)
      .setExpirationTime("1h")
      .sign(privateKey);
    await expect(verifier.verify(other)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it("rejects a token signed with a shared secret", async () => {
    const hs256 = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer(ISSUER)
      .setAudience("authenticated")
      .setSubject(USER_ID)
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode("a-guessable-secret-that-must-not-work"));
    await expect(verifier.verify(hs256)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it("rejects garbage", async () => {
    await expect(verifier.verify("not.a.token")).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it("asks the app to retry when Supabase's keys cannot be fetched", async () => {
    const offline = new JwtVerifier(async () => {
      throw new TypeError("fetch failed");
    }, ISSUER);
    await expect(offline.verify(await token())).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});

describe("bearerToken", () => {
  it("reads the token from an Authorization header", () => {
    expect(bearerToken("Bearer abc.def.ghi")).toBe("abc.def.ghi");
    expect(bearerToken("bearer abc")).toBe("abc");
    expect(bearerToken("Basic abc")).toBeUndefined();
    expect(bearerToken(undefined)).toBeUndefined();
  });
});
