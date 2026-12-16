import {
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { errors, jwtVerify, type JWTVerifyGetKey } from "jose";

/** Who is calling, taken from a verified Supabase access token. */
export interface AuthUser {
  userId: string;
  role: string;
  phone?: string;
  email?: string;
  /** "aal2" once the user has passed two-factor authentication (staff). */
  aal?: string;
  sessionId?: string;
}

export const JWT_VERIFIER = Symbol("JWT_VERIFIER");

/**
 * Checks Supabase access tokens against the project's published signing keys, so the
 * API never needs a shared secret. Only tokens issued by this project for signed-in
 * users are accepted.
 */
export class JwtVerifier {
  private readonly logger = new Logger("Auth");

  constructor(
    private readonly keys: JWTVerifyGetKey,
    private readonly issuer: string,
  ) {}

  async verify(token: string): Promise<AuthUser> {
    try {
      const { payload } = await jwtVerify(token, this.keys, {
        issuer: this.issuer,
        audience: "authenticated",
        algorithms: ["ES256", "RS256"],
      });
      if (!payload.sub)
        throw new UnauthorizedException("Access token has no user");
      const claim = (name: string) =>
        typeof payload[name] === "string" && payload[name] !== ""
          ? (payload[name] as string)
          : undefined;
      return {
        userId: payload.sub,
        role: claim("role") ?? "authenticated",
        phone: claim("phone"),
        email: claim("email"),
        aal: claim("aal"),
        sessionId: claim("session_id"),
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      if (error instanceof errors.JWTExpired) {
        throw new UnauthorizedException("Access token has expired");
      }
      // Supabase's key server could not be reached: the token may be fine, so ask the
      // app to retry rather than logging the user out.
      if (error instanceof errors.JWKSTimeout || error instanceof TypeError) {
        this.logger.error(
          `Could not fetch Supabase signing keys: ${String(error)}`,
        );
        throw new ServiceUnavailableException({
          code: "AUTH_UNAVAILABLE",
          message: "Can't check your login right now. Try again in a moment.",
        });
      }
      if (error instanceof errors.JOSEError) {
        throw new UnauthorizedException("Access token is not valid");
      }
      throw error;
    }
  }
}
