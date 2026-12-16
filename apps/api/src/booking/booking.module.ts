import { Logger, Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Env } from "../config/env.js";
import { BookingController } from "./booking.controller.js";
import { BookingsService } from "./bookings.service.js";
import { CatalogController } from "./catalog.controller.js";
import { DeparturesService } from "./departures.service.js";
import { HoldsService } from "./holds.service.js";
import { PAYMENT_GATEWAY, TestPaymentGateway } from "./payments.js";
import { BookingSettingsService } from "./settings.service.js";
import { TICKET_SIGNER, TicketSigner } from "./tickets.js";

/** Intercity seat booking: search, seat holds, bookings and the deposit (SDD 5, module Bookings). */
@Module({
  controllers: [CatalogController, BookingController],
  providers: [
    BookingSettingsService,
    DeparturesService,
    HoldsService,
    BookingsService,
    {
      provide: PAYMENT_GATEWAY,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const provider = config.get("PAYMENT_PROVIDER", { infer: true });
        if (config.get("NODE_ENV", { infer: true }) === "production") {
          new Logger("Payments").warn(
            `PAYMENT_PROVIDER is "${provider}": deposits are approved without charging a card`,
          );
        }
        return new TestPaymentGateway();
      },
    },
    {
      provide: TICKET_SIGNER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const key = config.get("TICKET_SIGNING_KEY", { infer: true });
        if (!key) {
          new Logger("Tickets").warn(
            "TICKET_SIGNING_KEY is not set: tickets are signed with a key made at start-up",
          );
        }
        return new TicketSigner(key);
      },
    },
  ],
})
export class BookingModule {}
