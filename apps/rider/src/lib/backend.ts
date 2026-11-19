import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, type AuthError } from "@supabase/supabase-js";
import { AppState } from "react-native";
import { config } from "./config";
import { popularPlaces } from "./places";
import { secureStorage } from "./secure-storage";
import {
  ApiError,
  type Place,
  type ProfileChanges,
  type SavedPlace,
  type UserProfile,
} from "./types";

export interface Trip {
  id: string;
  from: string;
  to: string;
  /** ISO time the trip started. */
  at: string;
  fare: string;
}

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
  listPopularPlaces(): Promise<Place[]>;
  listTrips(): Promise<Trip[]>;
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
    method: "GET" | "PATCH",
    path: string,
    body?: unknown,
  ): Promise<T> {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token)
      throw new ApiError(401, "SIGNED_OUT", "Sign in again to continue.");

    const headers: Record<string, string> = {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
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
      };
      throw new ApiError(
        response.status,
        payload.code ?? `HTTP_${response.status}`,
        payload.message ?? "Something went wrong on our side. Try again soon.",
      );
    }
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
    // Saved places (LG-27) and trip history come with their API endpoints.
    listSavedPlaces: async () => [],
    listPopularPlaces: async () => popularPlaces,
    listTrips: async () => [],
  };
}

/** The code that works for every number in preview mode. */
export const PREVIEW_CODE = "123456";

interface PreviewState {
  phone: string | null;
  profile: UserProfile | null;
}

/**
 * A pretend backend kept on the phone, for design reviews and development without a
 * Supabase project. Answers come back after a short pause so loading states show.
 */
export function createPreviewBackend(
  pause = process.env.NODE_ENV === "test" ? 0 : 700,
): Backend {
  const KEY = "letsgo.preview";
  let state: PreviewState = { phone: null, profile: null };
  const listeners = new Set<() => void>();
  const wait = () =>
    pause > 0
      ? new Promise<void>((resolve) => setTimeout(resolve, pause))
      : Promise.resolve();
  const save = () => AsyncStorage.setItem(KEY, JSON.stringify(state));

  return {
    async restoreSession() {
      const raw = await AsyncStorage.getItem(KEY);
      if (raw) state = JSON.parse(raw) as PreviewState;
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
      state = {
        phone,
        profile: state.profile?.phone === phone ? state.profile : null,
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
    async listPopularPlaces() {
      await wait();
      return popularPlaces;
    },
    async listTrips() {
      await wait();
      return [];
    },
  };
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
