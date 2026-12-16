import { create } from "zustand";
import type {
  DepartureDetail,
  PassengerInput,
  SeatHold,
  StopChoice,
  Town,
} from "./booking-types";
import { dayKey } from "./dates";

/**
 * The booking the rider is putting together, step by step: route and date, departure,
 * seats (held on the server), pickup and drop-off, bags and parcels, passengers.
 * Kept in memory only; a held seat is let go after 10 minutes anyway.
 */
export interface BookingDraft {
  from: Town | null;
  to: Town | null;
  date: string;
  departure: DepartureDetail | null;
  seats: number[];
  hold: SeatHold | null;
  pickup: StopChoice;
  dropoff: StopChoice;
  /** null until the rider picks a number, even 0 (FR-R-33). */
  bags: number | null;
  parcels: number | null;
  largeItems: string;
  /** Other passengers by seat; the rider sits in the first seat. */
  others: Record<number, { name: string; phone: string }>;
  /** Changes the request key, so a new attempt is a new request. */
  attempt: number;

  setRoute: (from: Town | null, to: Town | null) => void;
  swap: () => void;
  setDate: (date: string) => void;
  chooseDeparture: (departure: DepartureDetail) => void;
  toggleSeat: (seat: number) => void;
  setSeats: (seats: number[]) => void;
  setHold: (hold: SeatHold | null) => void;
  setPickup: (choice: StopChoice) => void;
  setDropoff: (choice: StopChoice) => void;
  setLuggage: (change: {
    bags?: number;
    parcels?: number;
    largeItems?: string;
  }) => void;
  setOther: (seat: number, change: { name?: string; phone?: string }) => void;
  /** Clears everything after the route and date, ready to book again. */
  reset: () => void;
}

const afterRoute = {
  departure: null,
  seats: [],
  hold: null,
  pickup: { type: "point" } as StopChoice,
  dropoff: { type: "point" } as StopChoice,
  bags: null,
  parcels: null,
  largeItems: "",
  others: {},
};

export const useBookingDraft = create<BookingDraft>()((set) => ({
  from: null,
  to: null,
  date: dayKey(),
  ...afterRoute,
  attempt: 0,

  setRoute: (from, to) => set({ from, to, ...afterRoute }),
  swap: () => set((s) => ({ from: s.to, to: s.from, ...afterRoute })),
  setDate: (date) => set({ date, ...afterRoute }),
  chooseDeparture: (departure) =>
    set((s) =>
      s.departure?.id === departure.id
        ? { departure }
        : { ...afterRoute, departure, attempt: s.attempt + 1 },
    ),
  toggleSeat: (seat) =>
    set((s) => ({
      seats: s.seats.includes(seat)
        ? s.seats.filter((n) => n !== seat)
        : [...s.seats, seat].sort((a, b) => a - b),
    })),
  setSeats: (seats) => set({ seats: [...seats].sort((a, b) => a - b) }),
  setHold: (hold) => set((s) => ({ hold, attempt: s.attempt + 1 })),
  setPickup: (pickup) => set({ pickup }),
  setDropoff: (dropoff) => set({ dropoff }),
  setLuggage: (change) => set(change),
  setOther: (seat, change) =>
    set((s) => ({
      others: {
        ...s.others,
        [seat]: { name: "", phone: "", ...s.others[seat], ...change },
      },
    })),
  reset: () => set((s) => ({ ...afterRoute, attempt: s.attempt + 1 })),
}));

/** The passengers to send: the rider in the first seat, then everyone else. */
export function draftPassengers(
  draft: Pick<BookingDraft, "seats" | "others">,
  rider: { name: string; phone: string },
): PassengerInput[] {
  return draft.seats.map((seat, index) =>
    index === 0
      ? { seat, name: rider.name, isRider: true }
      : {
          seat,
          name: draft.others[seat]?.name.trim() ?? "",
          phone: draft.others[seat]?.phone ?? "",
          isRider: false,
        },
  );
}
