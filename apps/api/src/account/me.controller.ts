import { Controller, Get, Inject, NotFoundException } from "@nestjs/common";
import { eq } from "drizzle-orm";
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
}
