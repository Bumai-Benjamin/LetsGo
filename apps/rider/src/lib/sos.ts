import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { getBackend } from "./backend";
import type { GeoPoint } from "./booking-types";
import { currentLocation } from "./location";

/** The Namibian Police emergency line. */
export const POLICE = "10111";

/** How often a failed send is tried again. SOS never gives up. */
export const SOS_RETRY_MS = 5_000;
/** How often the phone's position goes to the safety team while the alert is on. */
export const SOS_LOCATION_MS = 10_000;

export interface SosAlertState {
  /** Idempotency key: the server makes one alert however many times this is sent. */
  key: string;
  bookingId: string | null;
  raisedAt: number;
  location: GeoPoint | null;
  /** sending: not confirmed yet; sent: the safety team has it; ending: the rider tapped I'm safe. */
  phase: "sending" | "sent" | "ending";
  serverId?: string;
  attempts: number;
}

interface SosStore {
  alert: SosAlertState | null;
  raise(bookingId: string | null, location: GeoPoint | null): void;
  end(): void;
  update(change: Partial<SosAlertState>): void;
  clear(): void;
}

const newKey = () =>
  `sos-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/**
 * The rider's SOS alert, saved on the phone the moment they press Send alert so it keeps
 * sending through lost signal and app restarts (SDD 8.6).
 */
export const useSos = create<SosStore>()(
  persist(
    (set, get) => ({
      alert: null,
      raise(bookingId, location) {
        if (get().alert) return;
        set({
          alert: {
            key: newKey(),
            bookingId,
            raisedAt: Date.now(),
            location,
            phase: "sending",
            attempts: 0,
          },
        });
      },
      end() {
        const alert = get().alert;
        if (!alert) return;
        // Even an alert not confirmed yet may have reached the server, so it is ended there too.
        set({ alert: { ...alert, phase: "ending", attempts: 0 } });
      },
      update(change) {
        const alert = get().alert;
        if (alert) set({ alert: { ...alert, ...change } });
      },
      clear: () => set({ alert: null }),
    }),
    {
      name: "letsgo-sos",
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);

/** One step of the SOS sender: what to do now for the alert as it stands. */
export async function stepSos(): Promise<
  "wait-retry" | "wait-location" | "idle"
> {
  const { alert, update, clear } = useSos.getState();
  if (!alert) return "idle";
  const backend = getBackend();
  try {
    if (alert.phase === "sending") {
      const location = alert.location ?? (await currentLocation(2_000));
      const sent = await backend.sendSos(
        {
          bookingId: alert.bookingId,
          location,
          raisedAt: new Date(alert.raisedAt).toISOString(),
        },
        alert.key,
      );
      // The rider may have tapped I'm safe while this was in flight.
      if (useSos.getState().alert?.phase === "ending") {
        update({ serverId: sent.id });
        return "wait-retry";
      }
      update({ phase: "sent", serverId: sent.id, location, attempts: 0 });
      return "wait-location";
    }
    if (alert.phase === "ending") {
      // The same key finds the alert if an earlier send reached the server unconfirmed.
      const serverId =
        alert.serverId ??
        (
          await backend.sendSos(
            {
              bookingId: alert.bookingId,
              location: alert.location,
              raisedAt: new Date(alert.raisedAt).toISOString(),
            },
            alert.key,
          )
        ).id;
      await backend.endSos(serverId);
      clear();
      return "idle";
    }
    const location = await currentLocation(2_000);
    if (location && alert.serverId) {
      await backend.updateSosLocation(alert.serverId, location);
      update({ location });
    }
    return "wait-location";
  } catch {
    if (alert.phase === "sent") return "wait-location";
    update({ attempts: alert.attempts + 1 });
    return "wait-retry";
  }
}

/** Keeps an SOS alert going until the safety team has it and the rider says they're safe. */
export function useSosSender(): void {
  const phase = useSos((state) => state.alert?.phase);
  const key = useSos((state) => state.alert?.key);
  useEffect(() => {
    if (!phase) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = async () => {
      const next = await stepSos();
      if (stopped || next === "idle") return;
      // A phase change starts a fresh loop from the effect.
      if (useSos.getState().alert?.phase !== phase) return;
      timer = setTimeout(
        () => void run(),
        next === "wait-retry" ? SOS_RETRY_MS : SOS_LOCATION_MS,
      );
    };
    void run();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [phase, key]);
}
