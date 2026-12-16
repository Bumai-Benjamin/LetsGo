import { useMutation, useQuery } from "@tanstack/react-query";
import { getBackend } from "./backend";
import type { Booking } from "./booking-types";
import { queryClient } from "./query";

export function useSavedPlaces() {
  return useQuery({
    queryKey: ["places", "saved"],
    queryFn: () => getBackend().listSavedPlaces(),
  });
}

export function useTowns() {
  return useQuery({
    queryKey: ["towns"],
    queryFn: () => getBackend().listTowns(),
    staleTime: 24 * 60 * 60_000,
  });
}

export function useBookingSettings() {
  return useQuery({
    queryKey: ["settings", "booking"],
    queryFn: () => getBackend().getBookingSettings(),
    staleTime: 60 * 60_000,
  });
}

/** Departures between two towns on a day. Seats change fast, so it refreshes every 15 s. */
export function useDepartures(
  fromId: string | undefined,
  toId: string | undefined,
  date: string,
) {
  return useQuery({
    queryKey: ["departures", fromId, toId, date],
    queryFn: () => getBackend().searchDepartures(fromId!, toId!, date),
    enabled: Boolean(fromId && toId),
    staleTime: 0,
    refetchInterval: 15_000,
  });
}

export function useDeparture(id: string | undefined) {
  return useQuery({
    queryKey: ["departure", id],
    queryFn: () => getBackend().getDeparture(id!),
    enabled: Boolean(id),
    staleTime: 0,
    refetchInterval: 10_000,
  });
}

export const BOOKINGS_KEY = ["bookings"] as const;

export function useBookings() {
  return useQuery({
    queryKey: BOOKINGS_KEY,
    queryFn: () => getBackend().listBookings(),
  });
}

export function useBooking(id: string | undefined) {
  return useQuery({
    queryKey: ["booking", id],
    queryFn: () => getBackend().getBooking(id!),
    enabled: Boolean(id),
    initialData: () =>
      queryClient
        .getQueryData<Booking[]>(BOOKINGS_KEY)
        ?.find((booking) => booking.id === id),
    // Bookings change when the owner reports a delay or cancels.
    refetchInterval: 30_000,
  });
}

/** Stores a booking the server sent back and refreshes the lists that show it. */
export function rememberBooking(booking: Booking) {
  queryClient.setQueryData(["booking", booking.id], booking);
  void queryClient.invalidateQueries({ queryKey: BOOKINGS_KEY });
  void queryClient.invalidateQueries({ queryKey: ["departures"] });
  void queryClient.invalidateQueries({
    queryKey: ["departure", booking.departure.id],
  });
}

export function useCancelBooking() {
  return useMutation({
    mutationFn: (id: string) => getBackend().cancelBooking(id),
    onSuccess: rememberBooking,
  });
}

/**
 * The vehicle's position and arrival estimate, every 5 seconds while the screen is open
 * (FR-R-12). The live connection will push these later; polling keeps the same shape.
 */
export function useTracking(bookingId: string | undefined) {
  return useQuery({
    queryKey: ["tracking", bookingId],
    queryFn: () => getBackend().getTracking(bookingId!),
    enabled: Boolean(bookingId),
    refetchInterval: 5_000,
    // Without signal, keep showing the last position instead of an error.
    retry: false,
  });
}

export const SUPPORT_TICKETS_KEY = ["support-tickets"] as const;

/** The rider's reports from the server; ones still on the phone come from the outbox. */
export function useSupportTickets() {
  return useQuery({
    queryKey: SUPPORT_TICKETS_KEY,
    queryFn: () => getBackend().listSupportTickets(),
  });
}
