import { useEffect, useState } from "react";
import { create } from "zustand";
import { getBackend } from "./backend";
import { useOutbox } from "./outbox";
import { usePreferences } from "./preferences";
import { useLocalProfile } from "./profile";
import { queryClient } from "./query";
import { useSos } from "./sos";

type Status = "loading" | "signedOut" | "signedIn";

interface SessionState {
  status: Status;
  /** E.164 phone number of the signed-in rider. */
  phone: string | null;
}

export const useSession = create<SessionState>(() => ({
  status: "loading",
  phone: null,
}));

function endSessionHere(): void {
  useSession.setState({ status: "signedOut", phone: null });
  useLocalProfile.getState().clear();
  useOutbox.getState().clear();
  // Another rider may sign in on this phone; staff still see the alert on the dashboard.
  useSos.getState().clear();
  queryClient.clear();
}

let started = false;

type PersistedStore = {
  persist: {
    hasHydrated: () => boolean;
    onFinishHydration: (fn: () => void) => () => void;
  };
};

function hydrated(store: PersistedStore): Promise<void> {
  if (store.persist.hasHydrated()) return Promise.resolve();
  return new Promise((resolve) => {
    const unsubscribe = store.persist.onFinishHydration(() => {
      unsubscribe();
      resolve();
    });
  });
}

/**
 * Restores a saved login when the app opens. If the login survived but the name saved
 * on the phone didn't (the iPhone Keychain outlives a reinstall), the name is fetched
 * so a returning rider isn't asked for it again.
 */
export async function startSession(): Promise<void> {
  if (started) return;
  started = true;
  const backend = getBackend();
  backend.onSignedOut(endSessionHere);
  const phone = await backend.restoreSession().catch(() => null);
  if (phone === null) {
    useSession.setState({ status: "signedOut", phone: null });
    return;
  }
  await hydrated(useLocalProfile);
  if (!useLocalProfile.getState().firstName) {
    const profile = await backend.getMe().catch(() => null);
    if (profile) {
      useLocalProfile.getState().setFromServer(profile);
      queryClient.setQueryData(["me"], profile);
    }
  }
  useSession.setState({ status: "signedIn", phone });
}

/**
 * Checks the SMS code. A returning rider goes straight to Home; a new one is asked for
 * their name. Without signal to check for a profile, the app asks for the name, which
 * is harmless because saving it again changes nothing.
 */
export async function signIn(phone: string, code: string): Promise<void> {
  const backend = getBackend();
  await backend.verifyCode(phone, code);
  const profile = await backend.getMe().catch(() => null);
  if (profile) {
    useLocalProfile.getState().setFromServer(profile);
    queryClient.setQueryData(["me"], profile);
  }
  useSession.setState({ status: "signedIn", phone });
}

export async function signOut(): Promise<void> {
  await getBackend()
    .signOut()
    .catch(() => undefined);
  endSessionHere();
}

/** True once the settings saved on the phone have been read back. */
export function useStoresHydrated(): boolean {
  const stores = [useOutbox, useLocalProfile, usePreferences];
  const allDone = () => stores.every((store) => store.persist.hasHydrated());
  const [hydrated, setHydrated] = useState(allDone);
  useEffect(() => {
    if (hydrated) return;
    const unsubscribes = stores.map((store) =>
      store.persist.onFinishHydration(() => {
        if (allDone()) setHydrated(true);
      }),
    );
    if (allDone()) setHydrated(true);
    return () => unsubscribes.forEach((unsubscribe) => unsubscribe());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);
  return hydrated;
}

/** For tests: lets startSession run again. */
export function resetSessionForTests(): void {
  started = false;
  useSession.setState({ status: "loading", phone: null });
}
