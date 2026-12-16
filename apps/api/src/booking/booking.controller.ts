import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
} from "@nestjs/common";
import { CurrentUser } from "../auth/auth.guard.js";
import type { AuthUser } from "../auth/jwt-verifier.js";
import { BookingsService } from "./bookings.service.js";
import { HoldsService } from "./holds.service.js";

/** The Idempotency-Key header: one per action, so a retry never repeats it. */
export function requestKey(header: string | undefined): string {
  const key = header?.trim();
  if (!key || key.length > 100 || !/^[A-Za-z0-9._:-]+$/.test(key)) {
    throw new BadRequestException({
      code: "IDEMPOTENCY_KEY_REQUIRED",
      message: "Send an Idempotency-Key header with a unique value (a UUID)",
    });
  }
  return key;
}

/** Holding seats and booking them: needs a signed-in rider. */
@Controller()
export class BookingController {
  constructor(
    private readonly holds: HoldsService,
    private readonly bookings: BookingsService,
  ) {}

  /** POST /v1/holds (holdSeats) */
  @Post("holds")
  hold(
    @CurrentUser() caller: AuthUser,
    @Headers("idempotency-key") key: string | undefined,
    @Body() body: unknown,
  ) {
    return this.holds.hold(caller.userId, body, requestKey(key));
  }

  /** DELETE /v1/holds/{holdId} (releaseHold) */
  @Delete("holds/:holdId")
  @HttpCode(204)
  async release(
    @CurrentUser() caller: AuthUser,
    @Param("holdId") holdId: string,
  ) {
    await this.holds.release(caller.userId, holdId);
  }

  /** POST /v1/seat-alerts (createSeatAlert) */
  @Post("seat-alerts")
  @HttpCode(204)
  async seatAlert(@CurrentUser() caller: AuthUser, @Body() body: unknown) {
    await this.bookings.alertWhenSeatOpens(caller.userId, body);
  }

  /** POST /v1/bookings (createBooking) */
  @Post("bookings")
  book(
    @CurrentUser() caller: AuthUser,
    @Headers("idempotency-key") key: string | undefined,
    @Body() body: unknown,
  ) {
    return this.bookings.book(caller.userId, body, requestKey(key));
  }

  /** GET /v1/bookings (listMyBookings) */
  @Get("bookings")
  list(@CurrentUser() caller: AuthUser) {
    return this.bookings.list(caller.userId);
  }

  /** GET /v1/bookings/{bookingId} (getBooking) */
  @Get("bookings/:bookingId")
  get(@CurrentUser() caller: AuthUser, @Param("bookingId") id: string) {
    return this.bookings.get(caller.userId, id);
  }

  /** POST /v1/bookings/{bookingId}/cancel (cancelBooking) */
  @Post("bookings/:bookingId/cancel")
  @HttpCode(200)
  cancel(@CurrentUser() caller: AuthUser, @Param("bookingId") id: string) {
    return this.bookings.cancel(caller.userId, id);
  }
}
