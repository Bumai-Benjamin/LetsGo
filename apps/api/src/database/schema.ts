// Drizzle definitions of the LetsGo tables, used by the API to build queries.
//
// The SQL files in supabase/migrations are the source of truth for the database.
// This file lists only tables and columns (constraints and indexes live in SQL), and
// test/database.int.spec.ts fails if it drifts from the migrated database. When a
// migration changes a table, update the matching definition here.
import {
  pgTable,
  uuid,
  smallint,
  text,
  timestamp,
  integer,
  date,
  numeric,
  boolean,
  bigint,
  jsonb,
  varchar,
  inet,
  pgEnum,
  real,
} from "drizzle-orm/pg-core";
import {
  geographyLineString,
  geographyPoint,
  geometryMultiPolygon,
} from "./postgis.js";

export const actorType = pgEnum("actor_type", [
  "rider",
  "driver",
  "staff",
  "system",
]);
export const alertStatus = pgEnum("alert_status", [
  "open",
  "acknowledged",
  "resolved",
]);
export const appKind = pgEnum("app_kind", ["rider", "driver"]);
export const authorType = pgEnum("author_type", ["rider", "driver", "staff"]);
export const bookingType = pgEnum("booking_type", ["instant", "scheduled"]);
export const documentType = pgEnum("document_type", [
  "driving_licence",
  "transport_permit",
  "vehicle_registration",
  "roadworthy",
  "insurance",
  "profile_photo",
]);
export const driverApproval = pgEnum("driver_approval", [
  "pending",
  "approved",
  "rejected",
  "suspended",
]);
export const offerOutcome = pgEnum("offer_outcome", [
  "pending",
  "accepted",
  "declined",
  "timed_out",
  "withdrawn",
]);
export const partyType = pgEnum("party_type", ["rider", "driver"]);
export const paymentKind = pgEnum("payment_kind", ["cash", "card", "contract"]);
export const paymentStatus = pgEnum("payment_status", [
  "pending",
  "succeeded",
  "failed",
  "refunded",
  "partly_refunded",
]);
export const placeLabel = pgEnum("place_label", [
  "home",
  "work",
  "school",
  "other",
]);
export const platform = pgEnum("platform", ["android", "ios"]);
export const raterType = pgEnum("rater_type", ["rider", "driver"]);
export const reviewStatus = pgEnum("review_status", [
  "pending",
  "approved",
  "rejected",
]);
export const staffRole = pgEnum("staff_role", [
  "admin",
  "operations",
  "finance",
]);
export const staffStatus = pgEnum("staff_status", ["active", "disabled"]);
export const subscriptionState = pgEnum("subscription_state", [
  "due",
  "paid",
  "overdue",
  "waived",
]);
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
export const tripStatus = pgEnum("trip_status", [
  "scheduled",
  "requested",
  "offered",
  "accepted",
  "arriving",
  "arrived",
  "in_progress",
  "completed",
  "cancelled",
  "no_driver_found",
]);
export const userStatus = pgEnum("user_status", [
  "active",
  "suspended",
  "deleted",
]);
export const vehicleStatus = pgEnum("vehicle_status", [
  "pending",
  "approved",
  "inactive",
]);

export const ratings = pgTable("ratings", {
  id: uuid().defaultRandom().primaryKey().notNull(),
  tripId: uuid("trip_id").notNull(),
  rater: raterType().notNull(),
  stars: smallint().notNull(),
  comment: text(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const payments = pgTable("payments", {
  id: uuid().defaultRandom().primaryKey().notNull(),
  tripId: uuid("trip_id"),
  method: paymentKind().notNull(),
  amountCents: integer("amount_cents").notNull(),
  status: paymentStatus().default("pending").notNull(),
  providerRef: text("provider_ref"),
  idempotencyKey: text("idempotency_key").notNull(),
  failureReason: text("failure_reason"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  settledAt: timestamp("settled_at", { withTimezone: true, mode: "string" }),
});

export const driverSubscriptions = pgTable("driver_subscriptions", {
  id: uuid().defaultRandom().primaryKey().notNull(),
  driverId: uuid("driver_id").notNull(),
  weekStart: date("week_start").notNull(),
  feeCents: integer("fee_cents").notNull(),
  paidFromCardCents: integer("paid_from_card_cents").default(0).notNull(),
  paidByEftCents: integer("paid_by_eft_cents").default(0).notNull(),
  status: subscriptionState().default("due").notNull(),
  paidAt: timestamp("paid_at", { withTimezone: true, mode: "string" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const staffUsers = pgTable("staff_users", {
  id: uuid().primaryKey().notNull(),
  email: text().notNull(),
  name: text().notNull(),
  role: staffRole().notNull(),
  status: staffStatus().default("active").notNull(),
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

export const riders = pgTable("riders", {
  userId: uuid("user_id").primaryKey().notNull(),
  ratingAvg: numeric("rating_avg", { precision: 3, scale: 2 }),
  ratingCount: integer("rating_count").default(0).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const devices = pgTable("devices", {
  id: uuid().defaultRandom().primaryKey().notNull(),
  userId: uuid("user_id").notNull(),
  app: appKind().notNull(),
  platform: platform().notNull(),
  pushToken: text("push_token").notNull(),
  appVersion: text("app_version").notNull(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const rideTypes = pgTable("ride_types", {
  id: uuid().defaultRandom().primaryKey().notNull(),
  code: text().notNull(),
  name: text().notNull(),
  seats: smallint().notNull(),
  baseFareCents: integer("base_fare_cents").notNull(),
  perKmCents: integer("per_km_cents").notNull(),
  perMinuteCents: integer("per_minute_cents").notNull(),
  minimumFareCents: integer("minimum_fare_cents").notNull(),
  active: boolean().default(true).notNull(),
  updatedBy: uuid("updated_by"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const vehicles = pgTable("vehicles", {
  id: uuid().defaultRandom().primaryKey().notNull(),
  driverId: uuid("driver_id").notNull(),
  rideTypeId: uuid("ride_type_id").notNull(),
  make: text().notNull(),
  model: text().notNull(),
  colour: text().notNull(),
  year: smallint().notNull(),
  plate: text().notNull(),
  seats: smallint().notNull(),
  status: vehicleStatus().default("pending").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const driverDocuments = pgTable("driver_documents", {
  id: uuid().defaultRandom().primaryKey().notNull(),
  driverId: uuid("driver_id").notNull(),
  vehicleId: uuid("vehicle_id"),
  docType: documentType("doc_type").notNull(),
  fileKey: text("file_key").notNull(),
  docNumber: text("doc_number"),
  expiresOn: date("expires_on"),
  reviewStatus: reviewStatus("review_status").default("pending").notNull(),
  rejectionReason: text("rejection_reason"),
  reviewedBy: uuid("reviewed_by"),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true, mode: "string" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const tripEvents = pgTable("trip_events", {
  id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  tripId: uuid("trip_id").notNull(),
  fromStatus: tripStatus("from_status"),
  toStatus: tripStatus("to_status").notNull(),
  actorType: actorType("actor_type").notNull(),
  actorId: uuid("actor_id"),
  location: geographyPoint("location"),
  details: jsonb(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const tripOffers = pgTable("trip_offers", {
  id: uuid().defaultRandom().primaryKey().notNull(),
  tripId: uuid("trip_id").notNull(),
  driverId: uuid("driver_id").notNull(),
  pickupEtaS: integer("pickup_eta_s").notNull(),
  pickupDistanceM: integer("pickup_distance_m").notNull(),
  offeredAt: timestamp("offered_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  expiresAt: timestamp("expires_at", {
    withTimezone: true,
    mode: "string",
  }).notNull(),
  respondedAt: timestamp("responded_at", {
    withTimezone: true,
    mode: "string",
  }),
  outcome: offerOutcome().default("pending").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const sosAlerts = pgTable("sos_alerts", {
  id: uuid().defaultRandom().primaryKey().notNull(),
  tripId: uuid("trip_id"),
  raisedByType: partyType("raised_by_type").notNull(),
  raisedById: uuid("raised_by_id").notNull(),
  location: geographyPoint("location").notNull(),
  status: alertStatus().default("open").notNull(),
  handledBy: uuid("handled_by"),
  notes: text(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  acknowledgedAt: timestamp("acknowledged_at", {
    withTimezone: true,
    mode: "string",
  }),
  resolvedAt: timestamp("resolved_at", { withTimezone: true, mode: "string" }),
});

export const savedPlaces = pgTable("saved_places", {
  id: uuid().defaultRandom().primaryKey().notNull(),
  riderId: uuid("rider_id").notNull(),
  label: placeLabel().notNull(),
  name: text().notNull(),
  location: geographyPoint("location").notNull(),
  address: text(),
  note: varchar({ length: 100 }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const landmarks = pgTable("landmarks", {
  id: uuid().defaultRandom().primaryKey().notNull(),
  name: text().notNull(),
  aliases: text().array().default([""]).notNull(),
  category: text().notNull(),
  location: geographyPoint("location").notNull(),
  timesChosen: integer("times_chosen").default(0).notNull(),
  active: boolean().default(true).notNull(),
  updatedBy: uuid("updated_by"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const trips = pgTable("trips", {
  id: uuid().defaultRandom().primaryKey().notNull(),
  riderId: uuid("rider_id").notNull(),
  driverId: uuid("driver_id"),
  vehicleId: uuid("vehicle_id"),
  rideTypeId: uuid("ride_type_id").notNull(),
  bookingType: bookingType("booking_type").default("instant").notNull(),
  status: tripStatus().default("requested").notNull(),
  scheduledFor: timestamp("scheduled_for", {
    withTimezone: true,
    mode: "string",
  }),
  pickup: geographyPoint("pickup").notNull(),
  pickupLabel: text("pickup_label").notNull(),
  pickupNote: varchar("pickup_note", { length: 100 }),
  dropoff: geographyPoint("dropoff").notNull(),
  dropoffLabel: text("dropoff_label").notNull(),
  plannedRoute: geographyLineString("planned_route"),
  quotedDistanceM: integer("quoted_distance_m").notNull(),
  quotedDurationS: integer("quoted_duration_s").notNull(),
  fareCents: integer("fare_cents").notNull(),
  paymentMethod: paymentKind("payment_method").default("cash").notNull(),
  actualRoute: geographyLineString("actual_route"),
  actualDistanceM: integer("actual_distance_m"),
  cancelledBy: actorType("cancelled_by"),
  cancelReason: text("cancel_reason"),
  idempotencyKey: text("idempotency_key").notNull(),
  requestedAt: timestamp("requested_at", {
    withTimezone: true,
    mode: "string",
  }),
  acceptedAt: timestamp("accepted_at", { withTimezone: true, mode: "string" }),
  arrivedAt: timestamp("arrived_at", { withTimezone: true, mode: "string" }),
  startedAt: timestamp("started_at", { withTimezone: true, mode: "string" }),
  completedAt: timestamp("completed_at", {
    withTimezone: true,
    mode: "string",
  }),
  cancelledAt: timestamp("cancelled_at", {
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

export const supportTickets = pgTable("support_tickets", {
  id: uuid().defaultRandom().primaryKey().notNull(),
  tripId: uuid("trip_id"),
  reporterId: uuid("reporter_id").notNull(),
  reporterType: partyType("reporter_type").notNull(),
  kind: ticketKind().notNull(),
  description: text().notNull(),
  status: ticketStatus().default("open").notNull(),
  assignedTo: uuid("assigned_to"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  closedAt: timestamp("closed_at", { withTimezone: true, mode: "string" }),
});

export const supportMessages = pgTable("support_messages", {
  id: uuid().defaultRandom().primaryKey().notNull(),
  ticketId: uuid("ticket_id").notNull(),
  authorType: authorType("author_type").notNull(),
  authorId: uuid("author_id").notNull(),
  body: text().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const users = pgTable("users", {
  id: uuid().primaryKey().notNull(),
  phone: text(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name"),
  email: text(),
  photoKey: text("photo_key"),
  status: userStatus().default("active").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  deletedAt: timestamp("deleted_at", { withTimezone: true, mode: "string" }),
});

export const drivers = pgTable("drivers", {
  userId: uuid("user_id").primaryKey().notNull(),
  approvalStatus: driverApproval("approval_status")
    .default("pending")
    .notNull(),
  rejectionReason: text("rejection_reason"),
  approvedBy: uuid("approved_by"),
  approvedAt: timestamp("approved_at", { withTimezone: true, mode: "string" }),
  currentVehicleId: uuid("current_vehicle_id"),
  ratingAvg: numeric("rating_avg", { precision: 3, scale: 2 }),
  ratingCount: integer("rating_count").default(0).notNull(),
  subscriptionStatus: subscriptionState("subscription_status")
    .default("due")
    .notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const auditLog = pgTable("audit_log", {
  id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  staffUserId: uuid("staff_user_id").notNull(),
  action: text().notNull(),
  entityType: text("entity_type").notNull(),
  entityId: uuid("entity_id"),
  before: jsonb(),
  after: jsonb(),
  ipAddress: inet("ip_address"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const settings = pgTable("settings", {
  key: text().primaryKey().notNull(),
  value: jsonb().notNull(),
  updatedBy: uuid("updated_by"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

export const zones = pgTable("zones", {
  id: uuid().defaultRandom().primaryKey().notNull(),
  name: text().notNull(),
  area: geometryMultiPolygon("area").notNull(),
  active: boolean().default(true).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .defaultNow()
    .notNull(),
});

// GPS trail points, partitioned by month in the database (see the launch migration).
export const trailPoints = pgTable("trail_points", {
  id: bigint({ mode: "number" }).generatedByDefaultAsIdentity().notNull(),
  tripId: uuid("trip_id"),
  driverId: uuid("driver_id"),
  recordedAt: timestamp("recorded_at", {
    withTimezone: true,
    mode: "string",
  }).notNull(),
  location: geographyPoint("location").notNull(),
  speedMps: real("speed_mps"),
  heading: smallint(),
  accuracyM: real("accuracy_m"),
});
