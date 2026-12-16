// Drizzle definitions of the LetsGo tables, used by the API to build queries.
//
// The SQL files in supabase/migrations are the source of truth for the database.
// This file lists only tables and columns (constraints, indexes and triggers live in
// SQL), and test/database.int.spec.ts fails if it drifts from the migrated database.
// When a migration changes a table, update the matching definition here.

import {
  bigint,
  boolean,
  date,
  inet,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  time,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { geographyLineString, geographyPoint } from "./postgis.js";

export const actorType = pgEnum("actor_type", [
  "rider",
  "owner",
  "driver",
  "staff",
  "system",
]);

export const alertStatus = pgEnum("alert_status", [
  "open",
  "acknowledged",
  "resolved",
]);

export const appKind = pgEnum("app_kind", ["rider", "owner"]);

export const approvalStatus = pgEnum("approval_status", [
  "pending",
  "approved",
  "rejected",
  "suspended",
]);

export const authorType = pgEnum("author_type", [
  "rider",
  "owner",
  "driver",
  "staff",
]);

export const bookingStatus = pgEnum("booking_status", [
  "held",
  "booked",
  "boarded",
  "completed",
  "cancelled",
  "no_show",
  "refunded",
  "released",
]);

export const departureStatus = pgEnum("departure_status", [
  "scheduled",
  "sales_closed",
  "boarding",
  "on_the_road",
  "arrived",
  "cancelled",
]);

export const documentType = pgEnum("document_type", [
  "driving_licence",
  "transport_permit",
  "vehicle_registration",
  "roadworthy",
  "insurance",
  "profile_photo",
]);

export const ownerKind = pgEnum("owner_kind", ["person", "business"]);

export const partyType = pgEnum("party_type", ["rider", "owner", "driver"]);

export const paymentStatus = pgEnum("payment_status", [
  "pending",
  "succeeded",
  "failed",
  "refunded",
]);

export const payoutStatus = pgEnum("payout_status", [
  "pending",
  "paid",
  "failed",
]);

export const placeLabel = pgEnum("place_label", [
  "home",
  "work",
  "school",
  "other",
]);

export const platform = pgEnum("platform", ["android", "ios"]);

export const pointKind = pgEnum("point_kind", ["pickup", "dropoff", "stop"]);

export const raterType = pgEnum("rater_type", ["rider", "driver"]);

export const refundReason = pgEnum("refund_reason", [
  "departure_cancelled",
  "paid_after_hold",
  "staff_decision",
]);

export const refundStatus = pgEnum("refund_status", [
  "pending",
  "succeeded",
  "failed",
]);

export const reviewStatus = pgEnum("review_status", [
  "pending",
  "approved",
  "rejected",
]);

export const seatState = pgEnum("seat_state", [
  "free",
  "held",
  "booked",
  "off_sale",
]);

export const staffRole = pgEnum("staff_role", [
  "admin",
  "operations",
  "finance",
]);

export const staffStatus = pgEnum("staff_status", ["active", "disabled"]);

export const stopType = pgEnum("stop_type", ["point", "door"]);

export const ticketKind = pgEnum("ticket_kind", [
  "complaint",
  "lost_item",
  "payment",
  "other",
]);

export const ticketStatus = pgEnum("ticket_status", [
  "open",
  "in_progress",
  "closed",
]);

export const userStatus = pgEnum("user_status", [
  "active",
  "suspended",
  "deleted",
]);

export const vehicleKind = pgEnum("vehicle_kind", ["sedan", "minibus", "bus"]);

export const vehicleStatus = pgEnum("vehicle_status", [
  "pending",
  "approved",
  "inactive",
]);

export const auditLog = pgTable("audit_log", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  staffUserId: uuid("staff_user_id").notNull(),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: uuid("entity_id"),
  before: jsonb("before"),
  after: jsonb("after"),
  ipAddress: inet("ip_address"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const bookingEvents = pgTable("booking_events", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  bookingId: uuid("booking_id").notNull(),
  fromStatus: bookingStatus("from_status"),
  toStatus: bookingStatus("to_status").notNull(),
  actorType: actorType("actor_type").notNull(),
  actorId: uuid("actor_id"),
  details: jsonb("details"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const bookingPassengers = pgTable("booking_passengers", {
  id: uuid("id").primaryKey().defaultRandom().notNull(),
  bookingId: uuid("booking_id").notNull(),
  departureId: uuid("departure_id").notNull(),
  seatNumber: smallint("seat_number").notNull(),
  name: text("name").notNull(),
  phone: text("phone"),
  isRider: boolean("is_rider").default(false).notNull(),
  ticketSentAt: timestamp("ticket_sent_at", {
    withTimezone: true,
    mode: "string",
  }),
  boardedAt: timestamp("boarded_at", { withTimezone: true, mode: "string" }),
  noShowAt: timestamp("no_show_at", { withTimezone: true, mode: "string" }),
  releasedAt: timestamp("released_at", { withTimezone: true, mode: "string" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const bookings = pgTable("bookings", {
  id: uuid("id").primaryKey().defaultRandom().notNull(),
  reference: text("reference").notNull(),
  riderId: uuid("rider_id").notNull(),
  departureId: uuid("departure_id").notNull(),
  status: bookingStatus("status").default("held").notNull(),
  heldUntil: timestamp("held_until", { withTimezone: true, mode: "string" }),
  pickupType: stopType("pickup_type").default("point").notNull(),
  pickupLocation: geographyPoint("pickup_location"),
  pickupAddress: text("pickup_address"),
  dropoffType: stopType("dropoff_type").default("point").notNull(),
  dropoffLocation: geographyPoint("dropoff_location"),
  dropoffAddress: text("dropoff_address"),
  bags: smallint("bags").notNull(),
  parcels: smallint("parcels").notNull(),
  seatCount: smallint("seat_count").notNull(),
  fareCents: integer("fare_cents").notNull(),
  doorFeeCents: integer("door_fee_cents").default(0).notNull(),
  extraFeeCents: integer("extra_fee_cents").default(0).notNull(),
  depositRate: numeric("deposit_rate", { precision: 5, scale: 4 }).notNull(),
  commissionRate: numeric("commission_rate", {
    precision: 5,
    scale: 4,
  }).notNull(),
  depositCents: integer("deposit_cents").notNull(),
  commissionCents: integer("commission_cents").notNull(),
  balanceCents: integer("balance_cents").notNull(),
  cashCollectedCents: integer("cash_collected_cents"),
  cashConfirmedAt: timestamp("cash_confirmed_at", {
    withTimezone: true,
    mode: "string",
  }),
  ticketSignature: text("ticket_signature"),
  payoutId: uuid("payout_id"),
  idempotencyKey: text("idempotency_key").notNull(),
  bookedAt: timestamp("booked_at", { withTimezone: true, mode: "string" }),
  boardedAt: timestamp("boarded_at", { withTimezone: true, mode: "string" }),
  completedAt: timestamp("completed_at", {
    withTimezone: true,
    mode: "string",
  }),
  cancelledAt: timestamp("cancelled_at", {
    withTimezone: true,
    mode: "string",
  }),
  cancelledBy: actorType("cancelled_by"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  largeItems: text("large_items"),
});

export const departureEvents = pgTable("departure_events", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  departureId: uuid("departure_id").notNull(),
  fromStatus: departureStatus("from_status"),
  toStatus: departureStatus("to_status").notNull(),
  actorType: actorType("actor_type").notNull(),
  actorId: uuid("actor_id"),
  details: jsonb("details"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const departureSeries = pgTable("departure_series", {
  id: uuid("id").primaryKey().defaultRandom().notNull(),
  ownerId: uuid("owner_id").notNull(),
  routeId: uuid("route_id").notNull(),
  vehicleId: uuid("vehicle_id").notNull(),
  driverId: uuid("driver_id"),
  daysOfWeek: smallint("days_of_week").array().notNull(),
  departsAtTime: time("departs_at_time").notNull(),
  startsOn: date("starts_on", { mode: "string" }).notNull(),
  endsOn: date("ends_on", { mode: "string" }).notNull(),
  seatPriceCents: integer("seat_price_cents").notNull(),
  doorToDoor: boolean("door_to_door").default(false).notNull(),
  pickupPointId: uuid("pickup_point_id").notNull(),
  dropoffPointId: uuid("dropoff_point_id").notNull(),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const departureStops = pgTable(
  "departure_stops",
  {
    departureId: uuid("departure_id").notNull(),
    routePointId: uuid("route_point_id").notNull(),
    plannedAt: timestamp("planned_at", {
      withTimezone: true,
      mode: "string",
    }).notNull(),
    reachedAt: timestamp("reached_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [primaryKey({ columns: [table.departureId, table.routePointId] })],
);

export const departures = pgTable("departures", {
  id: uuid("id").primaryKey().defaultRandom().notNull(),
  seriesId: uuid("series_id"),
  ownerId: uuid("owner_id").notNull(),
  routeId: uuid("route_id").notNull(),
  vehicleId: uuid("vehicle_id").notNull(),
  driverId: uuid("driver_id"),
  pickupPointId: uuid("pickup_point_id").notNull(),
  dropoffPointId: uuid("dropoff_point_id").notNull(),
  departsAt: timestamp("departs_at", {
    withTimezone: true,
    mode: "string",
  }).notNull(),
  arrivesAt: timestamp("arrives_at", {
    withTimezone: true,
    mode: "string",
  }).notNull(),
  seatPriceCents: integer("seat_price_cents").notNull(),
  doorToDoor: boolean("door_to_door").default(false).notNull(),
  seatCount: smallint("seat_count").notNull(),
  seatsLeft: smallint("seats_left").notNull(),
  status: departureStatus("status").default("scheduled").notNull(),
  salesStoppedAt: timestamp("sales_stopped_at", {
    withTimezone: true,
    mode: "string",
  }),
  delayMinutes: smallint("delay_minutes").default(0).notNull(),
  delayReason: text("delay_reason"),
  leftAt: timestamp("left_at", { withTimezone: true, mode: "string" }),
  arrivedAt: timestamp("arrived_at", { withTimezone: true, mode: "string" }),
  cancelledAt: timestamp("cancelled_at", {
    withTimezone: true,
    mode: "string",
  }),
  cancelledBy: actorType("cancelled_by"),
  cancelReason: text("cancel_reason"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const devices = pgTable("devices", {
  id: uuid("id").primaryKey().defaultRandom().notNull(),
  userId: uuid("user_id").notNull(),
  app: appKind("app").notNull(),
  platform: platform("platform").notNull(),
  pushToken: text("push_token").notNull(),
  appVersion: text("app_version").notNull(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const documents = pgTable("documents", {
  id: uuid("id").primaryKey().defaultRandom().notNull(),
  ownerId: uuid("owner_id").notNull(),
  driverId: uuid("driver_id"),
  vehicleId: uuid("vehicle_id"),
  docType: documentType("doc_type").notNull(),
  fileKey: text("file_key").notNull(),
  docNumber: text("doc_number"),
  expiresOn: date("expires_on", { mode: "string" }),
  reviewStatus: reviewStatus("review_status").default("pending").notNull(),
  rejectionReason: text("rejection_reason"),
  reviewedBy: uuid("reviewed_by"),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true, mode: "string" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const drivers = pgTable("drivers", {
  userId: uuid("user_id").primaryKey().notNull(),
  ownerId: uuid("owner_id").notNull(),
  approvalStatus: approvalStatus("approval_status")
    .default("pending")
    .notNull(),
  rejectionReason: text("rejection_reason"),
  approvedBy: uuid("approved_by"),
  approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
  ratingAvg: numeric("rating_avg", { precision: 3, scale: 2 }),
  ratingCount: integer("rating_count").default(0).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const landmarks = pgTable("landmarks", {
  id: uuid("id").primaryKey().defaultRandom().notNull(),
  name: text("name").notNull(),
  aliases: text("aliases").array().default([]).notNull(),
  category: text("category").notNull(),
  location: geographyPoint("location").notNull(),
  timesChosen: integer("times_chosen").default(0).notNull(),
  active: boolean("active").default(true).notNull(),
  updatedBy: uuid("updated_by"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  townId: uuid("town_id"),
});

export const owners = pgTable("owners", {
  userId: uuid("user_id").primaryKey().notNull(),
  kind: ownerKind("kind").default("person").notNull(),
  businessName: text("business_name"),
  approvalStatus: approvalStatus("approval_status")
    .default("pending")
    .notNull(),
  rejectionReason: text("rejection_reason"),
  approvedBy: uuid("approved_by"),
  approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
  bankName: text("bank_name"),
  bankAccountRef: text("bank_account_ref"),
  ratingAvg: numeric("rating_avg", { precision: 3, scale: 2 }),
  ratingCount: integer("rating_count").default(0).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const payments = pgTable("payments", {
  id: uuid("id").primaryKey().defaultRandom().notNull(),
  bookingId: uuid("booking_id").notNull(),
  amountCents: integer("amount_cents").notNull(),
  status: paymentStatus("status").default("pending").notNull(),
  provider: text("provider").notNull(),
  providerRef: text("provider_ref"),
  idempotencyKey: text("idempotency_key").notNull(),
  failureReason: text("failure_reason"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  settledAt: timestamp("settled_at", { withTimezone: true, mode: "string" }),
  cardLast4: text("card_last4"),
});

export const payouts = pgTable("payouts", {
  id: uuid("id").primaryKey().defaultRandom().notNull(),
  ownerId: uuid("owner_id").notNull(),
  periodStart: date("period_start", { mode: "string" }).notNull(),
  periodEnd: date("period_end", { mode: "string" }).notNull(),
  bookingCount: integer("booking_count").default(0).notNull(),
  depositsCents: integer("deposits_cents").notNull(),
  commissionCents: integer("commission_cents").notNull(),
  payoutCents: integer("payout_cents").notNull(),
  status: payoutStatus("status").default("pending").notNull(),
  bankRef: text("bank_ref"),
  paidBy: uuid("paid_by"),
  paidAt: timestamp("paid_at", { withTimezone: true, mode: "string" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const ratings = pgTable("ratings", {
  id: uuid("id").primaryKey().defaultRandom().notNull(),
  bookingId: uuid("booking_id").notNull(),
  rater: raterType("rater").notNull(),
  stars: smallint("stars").notNull(),
  comment: text("comment"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const refunds = pgTable("refunds", {
  id: uuid("id").primaryKey().defaultRandom().notNull(),
  paymentId: uuid("payment_id").notNull(),
  amountCents: integer("amount_cents").notNull(),
  reason: refundReason("reason").notNull(),
  status: refundStatus("status").default("pending").notNull(),
  providerRef: text("provider_ref"),
  requestedBy: uuid("requested_by"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  settledAt: timestamp("settled_at", { withTimezone: true, mode: "string" }),
});

export const riders = pgTable("riders", {
  userId: uuid("user_id").primaryKey().notNull(),
  ratingAvg: numeric("rating_avg", { precision: 3, scale: 2 }),
  ratingCount: integer("rating_count").default(0).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const routePoints = pgTable("route_points", {
  id: uuid("id").primaryKey().defaultRandom().notNull(),
  routeId: uuid("route_id").notNull(),
  kind: pointKind("kind").notNull(),
  name: text("name").notNull(),
  location: geographyPoint("location").notNull(),
  minutesFromStart: smallint("minutes_from_start"),
  sortOrder: smallint("sort_order").default(0).notNull(),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  waitMinutes: smallint("wait_minutes").default(0).notNull(),
});

export const routes = pgTable("routes", {
  id: uuid("id").primaryKey().defaultRandom().notNull(),
  fromTownId: uuid("from_town_id").notNull(),
  toTownId: uuid("to_town_id").notNull(),
  distanceM: integer("distance_m").notNull(),
  durationS: integer("duration_s").notNull(),
  path: geographyLineString("path"),
  active: boolean("active").default(true).notNull(),
  updatedBy: uuid("updated_by"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const savedPlaces = pgTable("saved_places", {
  id: uuid("id").primaryKey().defaultRandom().notNull(),
  riderId: uuid("rider_id").notNull(),
  label: placeLabel("label").notNull(),
  name: text("name").notNull(),
  location: geographyPoint("location").notNull(),
  address: text("address"),
  note: varchar("note", { length: 100 }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const seatAlerts = pgTable("seat_alerts", {
  id: uuid("id").primaryKey().defaultRandom().notNull(),
  riderId: uuid("rider_id").notNull(),
  departureId: uuid("departure_id").notNull(),
  notifiedAt: timestamp("notified_at", { withTimezone: true, mode: "string" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const seatLayouts = pgTable("seat_layouts", {
  id: uuid("id").primaryKey().defaultRandom().notNull(),
  code: text("code").notNull(),
  name: text("name").notNull(),
  kind: vehicleKind("kind").notNull(),
  seatCount: smallint("seat_count").notNull(),
  grid: jsonb("grid").notNull(),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const seats = pgTable(
  "seats",
  {
    departureId: uuid("departure_id").notNull(),
    seatNumber: smallint("seat_number").notNull(),
    state: seatState("state").default("free").notNull(),
    bookingId: uuid("booking_id"),
    heldUntil: timestamp("held_until", { withTimezone: true, mode: "string" }),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
  },
  (table) => [primaryKey({ columns: [table.departureId, table.seatNumber] })],
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey().notNull(),
  value: jsonb("value").notNull(),
  updatedBy: uuid("updated_by"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const sosAlerts = pgTable("sos_alerts", {
  id: uuid("id").primaryKey().defaultRandom().notNull(),
  departureId: uuid("departure_id"),
  bookingId: uuid("booking_id"),
  raisedByType: partyType("raised_by_type").notNull(),
  raisedById: uuid("raised_by_id").notNull(),
  location: geographyPoint("location").notNull(),
  status: alertStatus("status").default("open").notNull(),
  handledBy: uuid("handled_by"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  acknowledgedAt: timestamp("acknowledged_at", {
    withTimezone: true,
    mode: "string",
  }),
  resolvedAt: timestamp("resolved_at", { withTimezone: true, mode: "string" }),
});

export const staffUsers = pgTable("staff_users", {
  id: uuid("id").primaryKey().notNull(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  role: staffRole("role").notNull(),
  status: staffStatus("status").default("active").notNull(),
  lastLoginAt: timestamp("last_login_at", {
    withTimezone: true,
    mode: "string",
  }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const supportMessages = pgTable("support_messages", {
  id: uuid("id").primaryKey().defaultRandom().notNull(),
  ticketId: uuid("ticket_id").notNull(),
  authorType: authorType("author_type").notNull(),
  authorId: uuid("author_id").notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const supportTickets = pgTable("support_tickets", {
  id: uuid("id").primaryKey().defaultRandom().notNull(),
  bookingId: uuid("booking_id"),
  reporterId: uuid("reporter_id").notNull(),
  reporterType: partyType("reporter_type").notNull(),
  kind: ticketKind("kind").notNull(),
  description: text("description").notNull(),
  status: ticketStatus("status").default("open").notNull(),
  assignedTo: uuid("assigned_to"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
});

export const towns = pgTable("towns", {
  id: uuid("id").primaryKey().defaultRandom().notNull(),
  name: text("name").notNull(),
  region: text("region"),
  location: geographyPoint("location").notNull(),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const trailPoints = pgTable(
  "trail_points",
  {
    id: bigint("id", { mode: "number" }).generatedByDefaultAsIdentity(),
    departureId: uuid("departure_id"),
    driverId: uuid("driver_id"),
    recordedAt: timestamp("recorded_at", {
      withTimezone: true,
      mode: "string",
    }).notNull(),
    location: geographyPoint("location").notNull(),
    speedMps: real("speed_mps"),
    heading: smallint("heading"),
    accuracyM: real("accuracy_m"),
  },
  (table) => [primaryKey({ columns: [table.id, table.recordedAt] })],
);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().notNull(),
  phone: text("phone"),
  firstName: text("first_name").notNull(),
  lastName: text("last_name"),
  email: text("email"),
  photoKey: text("photo_key"),
  status: userStatus("status").default("active").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  deletedAt: timestamp("deleted_at", { withTimezone: true, mode: "string" }),
});

export const vehicles = pgTable("vehicles", {
  id: uuid("id").primaryKey().defaultRandom().notNull(),
  ownerId: uuid("owner_id").notNull(),
  seatLayoutId: uuid("seat_layout_id").notNull(),
  make: text("make").notNull(),
  model: text("model").notNull(),
  colour: text("colour").notNull(),
  year: smallint("year").notNull(),
  plate: text("plate").notNull(),
  offSaleSeats: smallint("off_sale_seats").array().default([]).notNull(),
  luggageNote: text("luggage_note"),
  status: vehicleStatus("status").default("pending").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});
