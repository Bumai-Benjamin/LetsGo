import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, type AuthError } from "@supabase/supabase-js";
import { AppState } from "react-native";
import { config } from "./config";
import type {
  Booking,
  BookingRequest,
  BookingSettings,
  DepartureDetail,
  DepartureSearch,
  SeatHold,
  GeoPoint,
  SosAlert,
  SosRequest,
  Town,
  Tracking,
} from "./booking-types";
import { addMinutes } from "./dates";
import { priceBooking } from "./pricing";
import {
  nearbyCounts,
  sampleDeparture,
  sampleDepartures,
  sampleSettings,
  sampleTowns,
  sampleDriverPhone,
  samplePositions,
} from "./sample-trips";
import {
  PICKUP_LEAD_MINUTES,
  positionOnTimetable,
  type TimedStop,
} from "./tracking";
import { secureStorage } from "./secure-storage";
import {
  kindForTopic,
  type SupportTicket,
  type SupportTicketInput,
} from "./support";
import {
  ApiError,
  type ProfileChanges,
  type SavedPlace,
  type UserProfile,
} from "./types";

/** Everything the rider app asks of the outside world. */
export interface Backend {
  /** The phone number of the saved session (E.164), or null when signed out. */
  restoreSession(): Promise<string | null>;
  sendCode(phone: string): Promise<void>;
  verifyCode(phone: string, code: string): Promise<void>;
  signOut(): Promise<void>;
  /** Called when the session ends on its own (expired, revoked). */
  onSignedOut(listener: () => void): () => void;
  /** The rider's profile, or null if they haven't finished signing up. */
  getMe(): Promise<UserProfile | null>;
  updateMe(changes: ProfileChanges): Promise<UserProfile>;
  listSavedPlaces(): Promise<SavedPlace[]>;

  // Seat booking between towns
  listTowns(): Promise<Town[]>;
  getBookingSettings(): Promise<BookingSettings>;
  /** Departures between two towns on a day (date as 2026-12-04). */
  searchDepartures(
    fromId: string,
    toId: string,
    date: string,
  ): Promise<DepartureSearch>;
  getDeparture(id: string): Promise<DepartureDetail>;
  /** Holds seats while the rider pays (FR-R-35). Fails with SEAT_TAKEN if any is gone. */
  holdSeats(
    departureId: string,
    seats: number[],
    requestKey: string,
  ): Promise<SeatHold>;
  releaseHold(holdId: string): Promise<void>;
  /** Tells the rider when a seat opens on a full departure (FR-R-27). */
  alertWhenSeatOpens(departureId: string): Promise<void>;
  /** Pays the deposit and books the held seats. */
  book(request: BookingRequest, requestKey: string): Promise<Booking>;
  listBookings(): Promise<Booking[]>;
  getBooking(id: string): Promise<Booking>;
  /** Cancels the rider's booking. The deposit isn't refunded (FR-R-39). */
  cancelBooking(id: string): Promise<Booking>;
  /** Where the vehicle is and when it should arrive (FR-R-12). Polled every 5 seconds. */
  getTracking(bookingId: string): Promise<Tracking>;
  /** Raises an SOS alert with the safety team. The same key never makes a second alert. */
  sendSos(request: SosRequest, requestKey: string): Promise<SosAlert>;
  /** The phone's latest position while the alert is on. */
  updateSosLocation(alertId: string, location: GeoPoint): Promise<void>;
  /** The rider is safe: ends the alert. */
  endSos(alertId: string): Promise<SosAlert>;
  /** The rider's reports, newest first (FR-R-22). */
  listSupportTickets(): Promise<SupportTicket[]>;
  /** Files a report on a trip. The same key never files it twice. */
  createSupportTicket(
    input: SupportTicketInput,
    requestKey: string,
  ): Promise<SupportTicket>;
}

const NO_CONNECTION = "No connection. Check your signal and try again.";

function authError(error: AuthError): ApiError {
  const status = error.status ?? 0;
  switch (error.code) {
    case "over_sms_send_rate_limit":
    case "over_request_rate_limit":
      return new ApiError(
        429,
        error.code,
        "Too many codes sent. Wait a minute, then try again.",
      );
    case "otp_expired":
      return new ApiError(
        400,
        error.code,
        "That code is wrong or has expired.",
      );
    case "sms_send_failed":
      return new ApiError(
        502,
        error.code,
        "We couldn't send the SMS. Check the number and try again.",
      );
    default:
      if (status === 0) return new ApiError(0, "NETWORK", NO_CONNECTION);
      return new ApiError(status, error.code ?? "AUTH_ERROR", error.message);
  }
}

function createLiveBackend(): Backend {
  const supabase = createClient(config.supabaseUrl, config.supabaseKey, {
    auth: {
      storage: secureStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });

  // Refresh the login only while the app is open (Supabase's advice for mobile).
  AppState.addEventListener("change", (state) => {
    if (state === "active") void supabase.auth.startAutoRefresh();
    else void supabase.auth.stopAutoRefresh();
  });

  async function request<T>(
    method: "GET" | "PATCH" | "POST" | "DELETE",
    path: string,
    body?: unknown,
    requestKey?: string,
  ): Promise<T> {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token)
      throw new ApiError(401, "SIGNED_OUT", "Sign in again to continue.");

    const headers: Record<string, string> = {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
      ...(requestKey ? { "Idempotency-Key": requestKey } : {}),
    };
    const init: RequestInit =
      body === undefined
        ? { method, headers }
        : {
            method,
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify(body),
          };

    let response: Response;
    try {
      response = await fetch(`${config.apiUrl}${path}`, init);
    } catch {
      throw new ApiError(0, "NETWORK", NO_CONNECTION);
    }
    if (!response.ok) {
      const payload = (await response.json().catch(() => ({}))) as {
        code?: string;
        message?: string;
        seats?: number[];
      };
      const error = new ApiError(
        response.status,
        payload.code ?? `HTTP_${response.status}`,
        payload.message ?? "Something went wrong on our side. Try again soon.",
      );
      // SEAT_TAKEN names the seats someone else got first (SeatTakenError in the API spec).
      throw Array.isArray(payload.seats)
        ? Object.assign(error, { seats: payload.seats })
        : error;
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }

  return {
    async restoreSession() {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return null;
      const phone = data.session.user.phone ?? "";
      return phone ? `+${phone.replace(/^\+/, "")}` : "";
    },
    async sendCode(phone) {
      const { error } = await supabase.auth.signInWithOtp({ phone });
      if (error) throw authError(error);
    },
    async verifyCode(phone, code) {
      const { error } = await supabase.auth.verifyOtp({
        phone,
        token: code,
        type: "sms",
      });
      if (error) throw authError(error);
    },
    async signOut() {
      // "local" ends this phone's session even without signal.
      await supabase.auth.signOut({ scope: "local" });
    },
    onSignedOut(listener) {
      const { data } = supabase.auth.onAuthStateChange((event) => {
        if (event === "SIGNED_OUT") listener();
      });
      return () => data.subscription.unsubscribe();
    },
    async getMe() {
      try {
        return await request<UserProfile>("GET", "/v1/me");
      } catch (error) {
        if (error instanceof ApiError && error.code === "PROFILE_NOT_FOUND")
          return null;
        throw error;
      }
    },
    updateMe: (changes) => request<UserProfile>("PATCH", "/v1/me", changes),
    // Saved places (LG-27) come with their API endpoint.
    listSavedPlaces: async () => [],
    listTowns: () => request<Town[]>("GET", "/v1/towns"),
    getBookingSettings: () =>
      request<BookingSettings>("GET", "/v1/settings/booking"),
    searchDepartures: (fromId, toId, date) =>
      request<DepartureSearch>(
        "GET",
        `/v1/departures?from=${encodeURIComponent(fromId)}&to=${encodeURIComponent(toId)}&date=${date}`,
      ),
    getDeparture: (id) =>
      request<DepartureDetail>(
        "GET",
        `/v1/departures/${encodeURIComponent(id)}`,
      ),
    holdSeats: (departureId, seats, requestKey) =>
      request<SeatHold>(
        "POST",
        "/v1/holds",
        { departureId, seats },
        requestKey,
      ),
    releaseHold: (holdId) =>
      request<void>("DELETE", `/v1/holds/${encodeURIComponent(holdId)}`),
    alertWhenSeatOpens: (departureId) =>
      request<void>("POST", "/v1/seat-alerts", { departureId }),
    book: (bookingRequest, requestKey) =>
      request<Booking>("POST", "/v1/bookings", bookingRequest, requestKey),
    listBookings: () => request<Booking[]>("GET", "/v1/bookings"),
    getBooking: (id) =>
      request<Booking>("GET", `/v1/bookings/${encodeURIComponent(id)}`),
    cancelBooking: (id) =>
      request<Booking>("POST", `/v1/bookings/${encodeURIComponent(id)}/cancel`),
    getTracking: (bookingId) =>
      request<Tracking>(
        "GET",
        `/v1/bookings/${encodeURIComponent(bookingId)}/tracking`,
      ),
    sendSos: (sos, requestKey) =>
      request<SosAlert>("POST", "/v1/sos", sos, requestKey),
    updateSosLocation: (alertId, location) =>
      request<void>(
        "POST",
        `/v1/sos/${encodeURIComponent(alertId)}/locations`,
        location,
      ),
    endSos: (alertId) =>
      request<SosAlert>("POST", `/v1/sos/${encodeURIComponent(alertId)}/end`),
    listSupportTickets: () =>
      request<SupportTicket[]>("GET", "/v1/support/tickets"),
    createSupportTicket: (input, requestKey) =>
      request<SupportTicket>("POST", "/v1/support/tickets", input, requestKey),
  };
}

/** The code that works for every number in preview mode. */
export const PREVIEW_CODE = "123456";

interface PreviewState {
  phone: string | null;
  profile: UserProfile | null;
  holds: SeatHold[];
  bookings: Booking[];
  tickets: (SupportTicket & { key: string })[];
}

/** Preview-only levers, so tests and reviews can show a delay or an owner's cancellation. */
export interface PreviewBackend extends Backend {
  /** Changes a booking as if the owner, driver or LetsGo had acted on it. */
  adjustBooking(
    id: string,
    change: {
      status?: Booking["status"];
      delayMinutes?: number;
      departsAt?: string;
    },
  ): Promise<void>;
  /** Marks seats as taken by another rider. */
  takeSeats(departureId: string, seats: number[]): void;
  /** Stops location updates from the vehicle as if it lost signal this many minutes ago. */
  loseSignal(bookingId: string, minutesAgo: number): void;
  /** The SOS alerts the safety team would see, with every position the phone sent. */
  sosAlerts(): PreviewSos[];
}

export interface PreviewSos extends SosAlert {
  key: string;
  bookingId: string | null;
  locations: GeoPoint[];
}

/** A departure moved to a new time, with its stops and arrival moved the same amount. */
function shiftDeparture(
  departure: DepartureDetail,
  departsAt: string,
): Pick<DepartureDetail, "departsAt" | "arrivesAt" | "stops"> {
  const minutes = Math.round(
    (new Date(departsAt).getTime() - new Date(departure.departsAt).getTime()) /
      60_000,
  );
  return {
    departsAt,
    arrivesAt: addMinutes(departure.arrivesAt, minutes),
    stops: departure.stops.map((stop) => ({
      ...stop,
      at: addMinutes(stop.at, minutes),
    })),
  };
}

/**
 * Preview mode's stand-in for the driver's phone: puts the vehicle where the timetable says
 * it should be. With signalLostAt, the vehicle is frozen where it was at that moment.
 */
export function trackBooking(
  booking: Booking,
  now: Date,
  signalLostAt?: number,
): Tracking {
  const d = booking.departure;
  if (!["booked", "boarded", "completed"].includes(booking.status)) {
    throw new ApiError(
      409,
      "NOT_TRACKABLE",
      "This booking has no trip to follow.",
    );
  }
  const shift = (iso: string) => addMinutes(iso, d.delayMinutes);
  const position = (name: string) =>
    samplePositions[name] ?? samplePositions.Windhoek!;
  const timed: TimedStop[] = [
    {
      name: d.from.name,
      position: position(d.from.name),
      at: shift(d.departsAt),
      waitMinutes: 0,
    },
    ...d.stops.map((stop) => ({
      name: stop.name,
      position: position(stop.name),
      at: shift(stop.at),
      waitMinutes: stop.waitMinutes,
    })),
    {
      name: d.to.name,
      position: position(d.to.name),
      at: shift(d.arrivesAt),
      waitMinutes: 0,
    },
  ];
  const departsAt = new Date(shift(d.departsAt)).getTime();
  const arrivesAt = shift(d.arrivesAt);
  const startsAt =
    booking.pickup.type === "door"
      ? addMinutes(shift(d.departsAt), -PICKUP_LEAD_MINUTES)
      : shift(d.departsAt);
  const heard =
    signalLostAt !== undefined
      ? new Date(Math.min(signalLostAt, now.getTime()))
      : now;
  const time = now.getTime();
  const state: Tracking["state"] =
    booking.status === "completed" || time >= new Date(arrivesAt).getTime()
      ? "arrived"
      : time < new Date(startsAt).getTime()
        ? "not_started"
        : time < departsAt
          ? "collecting"
          : "on_the_way";
  const vehicle =
    state === "not_started"
      ? null
      : { ...positionOnTimetable(timed, heard), at: heard.toISOString() };
  return {
    bookingId: booking.id,
    state,
    startsAt,
    arrivesAt,
    vehicle,
    stops: timed.map((stop, i) => ({
      ...stop,
      passed:
        state === "arrived" ||
        (i === 0
          ? time >= departsAt
          : i < timed.length - 1 &&
            time >= new Date(stop.at).getTime() + stop.waitMinutes * 60_000),
    })),
  };
}

const REFERENCE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function newReference(): string {
  let ref = "LG-";
  for (let i = 0; i < 4; i += 1)
    ref +=
      REFERENCE_LETTERS[Math.floor(Math.random() * REFERENCE_LETTERS.length)];
  return ref;
}

/**
 * A pretend backend kept on the phone, for design reviews and development without a
 * Supabase project. Answers come back after a short pause so loading states show.
 */
export function createPreviewBackend(
  pause = process.env.NODE_ENV === "test" ? 0 : 700,
): PreviewBackend {
  const KEY = "letsgo.preview";
  let state: PreviewState = {
    phone: null,
    profile: null,
    holds: [],
    bookings: [],
    tickets: [],
  };
  /** Seats other riders took during this session. */
  const takenByOthers = new Map<string, number[]>();
  const signalLost = new Map<string, number>();
  const sos: PreviewSos[] = [];
  const sosOrThrow = (id: string) => {
    const alert = sos.find((a) => a.id === id);
    if (!alert) throw new ApiError(404, "NOT_FOUND", "No such alert.");
    return alert;
  };
  const publicSos = ({ id, status, createdAt }: PreviewSos): SosAlert => ({
    id,
    status,
    createdAt,
  });
  const listeners = new Set<() => void>();
  const wait = () =>
    pause > 0
      ? new Promise<void>((resolve) => setTimeout(resolve, pause))
      : Promise.resolve();
  const save = () => AsyncStorage.setItem(KEY, JSON.stringify(state));

  return {
    async restoreSession() {
      const raw = await AsyncStorage.getItem(KEY);
      if (raw)
        state = {
          holds: [],
          bookings: [],
          tickets: [],
          ...(JSON.parse(raw) as Partial<PreviewState>),
        } as PreviewState;
      return state.phone;
    },
    async sendCode() {
      await wait();
    },
    async verifyCode(phone, code) {
      await wait();
      if (code !== PREVIEW_CODE) {
        throw new ApiError(
          400,
          "otp_expired",
          "That code is wrong. In preview mode, use 123456.",
        );
      }
      const sameRider = state.profile?.phone === phone;
      state = {
        phone,
        profile: sameRider ? state.profile : null,
        holds: sameRider ? state.holds : [],
        bookings: sameRider ? state.bookings : [],
        tickets: sameRider ? state.tickets : [],
      };
      await save();
    },
    async signOut() {
      state = { ...state, phone: null };
      await save();
      for (const listener of listeners) listener();
    },
    onSignedOut(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async getMe() {
      await wait();
      return state.profile;
    },
    async updateMe(changes) {
      await wait();
      if (!state.phone)
        throw new ApiError(401, "SIGNED_OUT", "Sign in again to continue.");
      const current = state.profile;
      const firstName = changes.firstName ?? current?.firstName;
      if (!firstName) {
        throw new ApiError(
          400,
          "FIRST_NAME_REQUIRED",
          "Enter your first name to finish signing up",
        );
      }
      const lastName = changes.lastName ?? current?.lastName;
      const email = changes.email ?? current?.email;
      state.profile = {
        id: current?.id ?? "preview-rider",
        phone: state.phone,
        firstName,
        ...(lastName ? { lastName } : {}),
        ...(email ? { email } : {}),
        status: "active",
        isRider: true,
        isDriver: false,
      };
      await save();
      return state.profile;
    },
    async listSavedPlaces() {
      await wait();
      return [];
    },
    async listTowns() {
      await wait();
      return sampleTowns;
    },
    async getBookingSettings() {
      await wait();
      return sampleSettings;
    },
    async searchDepartures(fromId, toId, date) {
      await wait();
      const cutoff = Date.now() + 30 * 60_000;
      return {
        date,
        departures: sampleDepartures(fromId, toId, date)
          .filter((d) => new Date(d.departsAt).getTime() > cutoff)
          .map(withLiveSeats),
        nearby: nearbyCounts(fromId, toId, date),
      };
    },
    async getDeparture(id) {
      await wait();
      return departureOrThrow(id);
    },
    async holdSeats(departureId, seats, requestKey) {
      await wait();
      const existing = state.holds.find((h) => h.id === requestKey);
      if (existing) return existing;
      const departure = departureOrThrow(departureId);
      const gone = seats.filter((seat) => departure.takenSeats.includes(seat));
      if (gone.length > 0) {
        throw Object.assign(
          new ApiError(
            409,
            "SEAT_TAKEN",
            `${gone.length === 1 ? "Seat" : "Seats"} ${gone.join(" and ")} ${gone.length === 1 ? "was" : "were"} just taken.`,
          ),
          { seats: gone },
        );
      }
      const hold: SeatHold = {
        id: requestKey,
        departureId,
        seats: [...seats].sort((a, b) => a - b),
        heldUntil: new Date(
          Date.now() + sampleSettings.holdMinutes * 60_000,
        ).toISOString(),
      };
      state.holds = [
        ...state.holds.filter((h) => h.departureId !== departureId),
        hold,
      ];
      await save();
      return hold;
    },
    async releaseHold(holdId) {
      state.holds = state.holds.filter((h) => h.id !== holdId);
      await save();
    },
    async alertWhenSeatOpens() {
      await wait();
    },
    async book(bookingRequest, requestKey) {
      await wait();
      const done = state.bookings.find((b) => b.id === requestKey);
      if (done) return done;
      const hold = state.holds.find((h) => h.id === bookingRequest.holdId);
      if (!hold || new Date(hold.heldUntil).getTime() < Date.now()) {
        throw new ApiError(
          409,
          "HOLD_EXPIRED",
          `Your seats were let go after ${sampleSettings.holdMinutes} minutes. Pick them again.`,
        );
      }
      const departure = departureOrThrow(hold.departureId);
      const price = priceBooking(sampleSettings, {
        seatPriceCents: departure.seatPriceCents,
        seats: hold.seats.length,
        pickup: bookingRequest.pickup.type,
        dropoff: bookingRequest.dropoff.type,
        bags: bookingRequest.bags,
        parcels: bookingRequest.parcels,
      });
      const reference = newReference();
      const booking: Booking = {
        id: requestKey,
        reference,
        status: "booked",
        departure,
        seats: hold.seats,
        passengers: bookingRequest.passengers,
        pickup: bookingRequest.pickup,
        dropoff: bookingRequest.dropoff,
        bags: bookingRequest.bags,
        parcels: bookingRequest.parcels,
        ...(bookingRequest.largeItems
          ? { largeItems: bookingRequest.largeItems }
          : {}),
        price,
        cardLast4: "4242",
        bookedAt: new Date().toISOString(),
        ticketCode: `LETSGO1|${reference}|${hold.seats.join(",")}|${departure.id}`,
        driverPhone: sampleDriverPhone(departure.driver.name),
      };
      state.holds = state.holds.filter((h) => h.id !== hold.id);
      state.bookings = [...state.bookings, booking];
      await save();
      return booking;
    },
    async listBookings() {
      await wait();
      return [...state.bookings].sort((a, b) =>
        a.departure.departsAt.localeCompare(b.departure.departsAt),
      );
    },
    async getBooking(id) {
      await wait();
      return bookingOrThrow(id);
    },
    async cancelBooking(id) {
      await wait();
      const booking = bookingOrThrow(id);
      if (booking.status !== "booked") {
        throw new ApiError(
          409,
          "NOT_CANCELLABLE",
          "This booking can't be cancelled any more.",
        );
      }
      const { driverPhone: _, ...rest } = booking;
      const cancelled: Booking = { ...rest, status: "cancelled" };
      state.bookings = state.bookings.map((b) => (b.id === id ? cancelled : b));
      await save();
      return cancelled;
    },
    async adjustBooking(id, change) {
      const booking = bookingOrThrow(id);
      const departure = {
        ...booking.departure,
        ...(change.delayMinutes !== undefined
          ? { delayMinutes: change.delayMinutes }
          : {}),
        ...(change.departsAt
          ? shiftDeparture(booking.departure, change.departsAt)
          : {}),
      };
      const status = change.status ?? booking.status;
      const { driverPhone, ...rest } = booking;
      const updated: Booking = {
        ...rest,
        departure,
        status,
        // Like the API: the driver's number only while the booking is live.
        ...(status === "booked" || status === "boarded"
          ? {
              driverPhone:
                driverPhone ?? sampleDriverPhone(departure.driver.name),
            }
          : {}),
      };
      state.bookings = state.bookings.map((b) => (b.id === id ? updated : b));
      await save();
    },
    async getTracking(bookingId) {
      await wait();
      return trackBooking(
        bookingOrThrow(bookingId),
        new Date(),
        signalLost.get(bookingId),
      );
    },
    async sendSos(request, requestKey) {
      await wait();
      const existing = sos.find((a) => a.key === requestKey);
      if (existing) return publicSos(existing);
      const alert: PreviewSos = {
        id: `sos-${sos.length + 1}`,
        key: requestKey,
        bookingId: request.bookingId,
        status: "open",
        createdAt: new Date().toISOString(),
        locations: request.location ? [request.location] : [],
      };
      sos.push(alert);
      return publicSos(alert);
    },
    async updateSosLocation(alertId, location) {
      await wait();
      sosOrThrow(alertId).locations.push(location);
    },
    async endSos(alertId) {
      await wait();
      const alert = sosOrThrow(alertId);
      alert.status = "resolved";
      return publicSos(alert);
    },
    async listSupportTickets() {
      await wait();
      return state.tickets
        .map(({ key: _key, ...ticket }) => ticket)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async createSupportTicket(input, requestKey) {
      await wait();
      const existing = state.tickets.find((t) => t.key === requestKey);
      if (existing) {
        const { key: _key, ...ticket } = existing;
        return ticket;
      }
      const booking = bookingOrThrow(input.bookingId);
      const ticket: SupportTicket = {
        id: `ticket-${state.tickets.length + 1}`,
        bookingId: input.bookingId,
        topic: input.topic,
        kind: kindForTopic(input.topic),
        description: input.description.trim(),
        ...(input.contactPhone ? { contactPhone: input.contactPhone } : {}),
        status: "open",
        createdAt: new Date().toISOString(),
        trip: {
          from: booking.departure.from.name,
          to: booking.departure.to.name,
          departsAt: booking.departure.departsAt,
        },
      };
      state.tickets = [...state.tickets, { ...ticket, key: requestKey }];
      await save();
      return ticket;
    },
    sosAlerts: () => sos.map((a) => ({ ...a, locations: [...a.locations] })),
    loseSignal(bookingId, minutesAgo) {
      signalLost.set(bookingId, Date.now() - minutesAgo * 60_000);
    },
    takeSeats(departureId, seats) {
      takenByOthers.set(departureId, [
        ...(takenByOthers.get(departureId) ?? []),
        ...seats,
      ]);
    },
  };

  /** A departure with seats taken by this rider's holds and bookings, and other riders. */
  function withLiveSeats<T extends DepartureDetail>(departure: T): T {
    const mine = [
      ...state.holds
        .filter((h) => h.departureId === departure.id)
        .flatMap((h) => h.seats),
      ...state.bookings
        .filter((b) => b.departure.id === departure.id && b.status === "booked")
        .flatMap((b) => b.seats),
    ];
    const taken = [
      ...new Set([
        ...departure.takenSeats,
        ...(takenByOthers.get(departure.id) ?? []),
        ...mine,
      ]),
    ];
    return {
      ...departure,
      takenSeats: taken,
      seatsLeft: departure.seatCount - taken.length,
    };
  }

  function departureOrThrow(id: string): DepartureDetail {
    const departure = sampleDeparture(id);
    if (!departure)
      throw new ApiError(
        404,
        "DEPARTURE_NOT_FOUND",
        "This trip isn't available any more.",
      );
    return withLiveSeats(departure);
  }

  function bookingOrThrow(id: string): Booking {
    const booking = state.bookings.find((b) => b.id === id);
    if (!booking)
      throw new ApiError(
        404,
        "BOOKING_NOT_FOUND",
        "We couldn't find that booking.",
      );
    return booking;
  }
}

let instance: Backend | null = null;

export function getBackend(): Backend {
  instance ??= config.preview ? createPreviewBackend() : createLiveBackend();
  return instance;
}

/** Tests swap in their own backend. */
export function setBackend(backend: Backend): void {
  instance = backend;
}
