import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { getBackend } from "./backend";
import type { GeoPoint } from "./booking-types";
import { newUuid } from "./ids";
import { currentLocation } from "./location";
import { ApiError } from "./types";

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
  /** The phone's last position sent, once there's been a fix. */
  location: GeoPoint | null;
  /** sending: not confirmed yet; sent: the safety team has it; ending: the rider tapped I'm safe. */
  phase: "sending" | "sent" | "ending";
  serverId?: string;
  attempts: number;
}

interface SosStore {
  alert: SosAlertState | null;
  raise(bookingId: string | null): void;
  end(): void;
  /** Changed their mind while the end hadn't gone through: the alert carries on. */
  resume(): void;
  update(key: string, change: Partial<SosAlertState>): void;
  clear(key?: string): void;
}

/**
 * The rider's SOS alert, saved on the phone the moment they press Send alert so it keeps
 * sending through lost signal and app restarts (SDD 8.6).
 */
export const useSos = create<SosStore>()(
  persist(
    (set, get) => ({
      alert: null,
      raise(bookingId) {
        if (get().alert) return;
        set({
          alert: {
            key: newUuid(),
            bookingId,
            raisedAt: Date.now(),
            location: null,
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
      resume() {
        const alert = get().alert;
        if (!alert || alert.phase !== "ending") return;
        set({
          alert: {
            ...alert,
            phase: alert.serverId ? "sent" : "sending",
            attempts: 0,
          },
        });
      },
      update(key, change) {
        const alert = get().alert;
        // A step that finished late must not touch a newer alert.
        if (alert?.key === key) set({ alert: { ...alert, ...change } });
      },
      clear(key) {
        if (key === undefined || get().alert?.key === key) set({ alert: null });
      },
    }),
    {
      name: "letsgo-sos",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ alert: state.alert }),
    },
  ),
);

/** The server no longer has this alert open: staff resolved it, or it never existed. */
const goneOnServer = (error: unknown) =>
  error instanceof ApiError &&
  (error.status === 404 || error.status === 409 || error.status === 410);

const request = (alert: SosAlertState) => ({
  bookingId: alert.bookingId,
  location: alert.location,
  raisedAt: new Date(alert.raisedAt).toISOString(),
});

/** One step of the SOS sender: what to do now for the alert as it stands. */
export async function stepSos(): Promise<
  "wait-retry" | "wait-location" | "idle"
> {
  const { alert } = useSos.getState();
  if (!alert) return "idle";
  const { update, clear } = useSos.getState();
  const key = alert.key;
  const backend = getBackend();

  if (alert.phase === "sending") {
    try {
      // Goes at once, without waiting for GPS; the position follows in the next step.
      const sent = await backend.sendSos(request(alert), key);
      if (useSos.getState().alert?.phase === "ending") {
        // The rider tapped I'm safe meanwhile: keep the id so the end reaches the server.
        update(key, { serverId: sent.id });
        return "wait-retry";
      }
      update(key, { phase: "sent", serverId: sent.id, attempts: 0 });
      return "wait-location";
    } catch {
      update(key, { attempts: alert.attempts + 1 });
      return "wait-retry";
    }
  }

  if (alert.phase === "ending") {
    try {
      // The same key finds the alert if an earlier send reached the server unconfirmed.
      const serverId =
        alert.serverId ?? (await backend.sendSos(request(alert), key)).id;
      await backend.endSos(serverId);
      clear(key);
      return "idle";
    } catch (error) {
      if (goneOnServer(error)) {
        clear(key);
        return "idle";
      }
      update(key, { attempts: alert.attempts + 1 });
      return "wait-retry";
    }
  }

  // Sent: keep the safety team's map current.
  const location = await currentLocation(4_000);
  if (!location || !alert.serverId) return "wait-location";
  try {
    await backend.updateSosLocation(alert.serverId, location);
    update(key, { location });
  } catch (error) {
    if (goneOnServer(error)) {
      clear(key);
      return "idle";
    }
  }
  return "wait-location";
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
