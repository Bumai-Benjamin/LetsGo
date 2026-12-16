import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { getBackend } from "./backend";
import { useOutbox } from "./outbox";
import { queryClient } from "./query";
import { flushNow } from "./sync";
import type { UserProfile } from "./types";

/**
 * The rider's name as last saved on this phone. It's what the app shows, so a change
 * appears straight away, before the server has it.
 */
interface LocalProfileState {
  firstName: string | null;
  lastName: string | null;
  setFromServer: (profile: UserProfile) => void;
  clear: () => void;
}

export const useLocalProfile = create<LocalProfileState>()(
  persist(
    (set) => ({
      firstName: null,
      lastName: null,
      setFromServer: (profile) =>
        set({
          firstName: profile.firstName,
          lastName: profile.lastName ?? null,
        }),
      clear: () => set({ firstName: null, lastName: null }),
    }),
    {
      name: "letsgo.profile",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        firstName: state.firstName,
        lastName: state.lastName,
      }),
    },
  ),
);

export const ME_KEY = ["me"] as const;

const hasPendingProfileChange = () =>
  useOutbox.getState().jobs.some((job) => job.kind === "updateProfile");

/** The profile from the server. A newer name saved on the phone is never overwritten. */
export function useMe() {
  return useQuery({
    queryKey: ME_KEY,
    queryFn: async () => {
      const profile = await getBackend().getMe();
      if (profile && !hasPendingProfileChange())
        useLocalProfile.getState().setFromServer(profile);
      return profile;
    },
  });
}

/** Saves the name on the phone now and sends it to the server when there's signal. */
export function saveName(firstName: string, lastName: string): void {
  const first = firstName.trim();
  const last = lastName.trim();
  useLocalProfile.setState({ firstName: first, lastName: last || null });
  queryClient.setQueryData<UserProfile | null>(ME_KEY, (current) => {
    if (!current) return current;
    const { lastName: _old, ...rest } = current;
    return { ...rest, firstName: first, ...(last ? { lastName: last } : {}) };
  });
  useOutbox
    .getState()
    .add("updateProfile", { firstName: first, lastName: last });
  void flushNow();
}

export type SyncStatus =
  | { state: "synced" }
  | { state: "saving" }
  | { state: "failed"; error: string; retry: () => void };

/** Whether the latest name change has reached the server. */
export function useProfileSync(): SyncStatus {
  const job = useOutbox((state) =>
    state.jobs.find((item) => item.kind === "updateProfile"),
  );
  if (!job) return { state: "synced" };
  if (job.state === "failed") {
    return {
      state: "failed",
      error: job.error ?? "Couldn't reach LetsGo",
      retry: () => {
        useOutbox.getState().retry(job.id);
        void flushNow();
      },
    };
  }
  return { state: "saving" };
}
