import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Patch,
} from "@nestjs/common";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { CurrentUser } from "../auth/auth.guard.js";
import type { AuthUser } from "../auth/jwt-verifier.js";
import { DB, type Database } from "../database/database.module.js";
import { drivers, riders, users } from "../database/schema.js";

/** The User object from the API spec. */
export interface UserResponse {
  id: string;
  phone: string;
  firstName: string;
  lastName?: string;
  email?: string;
  status: "active" | "suspended" | "deleted";
  isRider: boolean;
  isDriver: boolean;
}

/** Body of PATCH /v1/me. An empty lastName or email clears it. */
const updateMeSchema = z
  .object({
    firstName: z
      .string()
      .trim()
      .min(1, "Enter a first name")
      .max(60, "Use 60 characters or fewer"),
    lastName: z.string().trim().max(60, "Use 60 characters or fewer"),
    email: z.union([z.literal(""), z.email("Enter a valid email address")]),
  })
  .partial()
  .strict();

/** Supabase stores phone numbers without the leading +; the API always returns E.164. */
export function toE164(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, "");
  return digits.startsWith("+") ? digits : `+${digits}`;
}

@Controller("me")
export class MeController {
  constructor(@Inject(DB) private readonly db: Database) {}

  /** GET /v1/me (getMe): the logged-in user's profile. */
  @Get()
  async getMe(@CurrentUser() caller: AuthUser): Promise<UserResponse> {
    const [row] = await this.db
      .select({
        id: users.id,
        phone: users.phone,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
        status: users.status,
        riderId: riders.userId,
        driverId: drivers.userId,
      })
      .from(users)
      .leftJoin(riders, eq(riders.userId, users.id))
      .leftJoin(drivers, eq(drivers.userId, users.id))
      .where(eq(users.id, caller.userId))
      .limit(1);

    if (!row || row.status === "deleted" || !row.phone) {
      throw new NotFoundException({
        code: "PROFILE_NOT_FOUND",
        message: "Finish signing up to create your profile",
      });
    }
    return {
      id: row.id,
      phone: row.phone,
      firstName: row.firstName,
      ...(row.lastName ? { lastName: row.lastName } : {}),
      ...(row.email ? { email: row.email } : {}),
      status: row.status,
      isRider: row.riderId !== null,
      isDriver: row.driverId !== null,
    };
  }

  /**
   * PATCH /v1/me (updateMe): update the name or email. The first call after signing in
   * creates the profile from the phone number in the login token, so the rider app can
   * save the name on the phone first and send it whenever it has signal. Sending the
   * same body twice gives the same result.
   */
  @Patch()
  async updateMe(
    @CurrentUser() caller: AuthUser,
    @Body() body: unknown,
  ): Promise<UserResponse> {
    const parsed = updateMeSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        code: "INVALID_INPUT",
        message: parsed.error.issues[0]?.message ?? "Check what you entered",
        details: { issues: z.flattenError(parsed.error).fieldErrors },
      });
    }
    const input = parsed.data;

    await this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ status: users.status })
        .from(users)
        .where(eq(users.id, caller.userId))
        .limit(1);

      if (!existing) {
        if (!input.firstName) {
          throw new BadRequestException({
            code: "FIRST_NAME_REQUIRED",
            message: "Enter your first name to finish signing up",
          });
        }
        if (!caller.phone) {
          throw new BadRequestException({
            code: "PHONE_REQUIRED",
            message: "Log in with your phone number to sign up",
          });
        }
        await tx
          .insert(users)
          .values({
            id: caller.userId,
            phone: toE164(caller.phone),
            firstName: input.firstName,
            lastName: input.lastName || null,
            email: input.email || null,
          })
          .onConflictDoNothing();
      } else if (existing.status === "deleted") {
        throw new NotFoundException({
          code: "PROFILE_NOT_FOUND",
          message: "This account has been deleted",
        });
      } else {
        const changes: Partial<typeof users.$inferInsert> = {};
        if (input.firstName !== undefined) changes.firstName = input.firstName;
        if (input.lastName !== undefined)
          changes.lastName = input.lastName || null;
        if (input.email !== undefined) changes.email = input.email || null;
        if (Object.keys(changes).length > 0) {
          await tx
            .update(users)
            .set(changes)
            .where(eq(users.id, caller.userId));
        }
      }
      // Everyone who signs in can ride; the driver app adds the driver record.
      await tx
        .insert(riders)
        .values({ userId: caller.userId })
        .onConflictDoNothing();
    });

    return this.getMe(caller);
  }
}
