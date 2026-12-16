import { Controller, Get, Param, Query } from "@nestjs/common";
import { Public } from "../auth/auth.guard.js";
import { DeparturesService } from "./departures.service.js";
import { BookingSettingsService } from "./settings.service.js";

/** What anyone can look at before signing in: towns, prices and departures. */
@Public()
@Controller()
export class CatalogController {
  constructor(
    private readonly departures: DeparturesService,
    private readonly settings: BookingSettingsService,
  ) {}

  /** GET /v1/towns (listTowns) */
  @Get("towns")
  towns() {
    return this.departures.towns();
  }

  /** GET /v1/settings/booking (getBookingSettings) */
  @Get("settings/booking")
  bookingSettings() {
    return this.settings.publicSettings();
  }

  /** GET /v1/departures?from&to&date (searchDepartures) */
  @Get("departures")
  search(
    @Query("from") from: unknown,
    @Query("to") to: unknown,
    @Query("date") date: unknown,
  ) {
    return this.departures.search(from, to, date);
  }

  /** GET /v1/departures/{departureId} (getDeparture) */
  @Get("departures/:departureId")
  departure(@Param("departureId") id: string) {
    return this.departures.detail(id);
  }
}
