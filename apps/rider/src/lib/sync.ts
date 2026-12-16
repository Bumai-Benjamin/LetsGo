import NetInfo from "@react-native-community/netinfo";
import { useEffect } from "react";
import { AppState } from "react-native";
import { getBackend } from "./backend";
import { flushOutbox, nextDueAt, useOutbox, type OutboxJob } from "./outbox";
import { queryClient } from "./query";
import { SUPPORT_TICKETS_KEY } from "./queries";

async function send(job: OutboxJob): Promise<void> {
  switch (job.kind) {
    case "updateProfile": {
      const profile = await getBackend().updateMe(job.body);
      queryClient.setQueryData(["me"], profile);
      return;
    }
    case "createSupportTicket": {
      await getBackend().createSupportTicket(job.body, job.id);
      void queryClient.invalidateQueries({ queryKey: SUPPORT_TICKETS_KEY });
      return;
    }
  }
}

/** Sends waiting changes now, if there are any. */
export const flushNow = (): Promise<void> => flushOutbox(send);

/**
 * Keeps the outbox moving: sends when the phone gets signal, when the app comes back to
 * the front, and when a retry wait runs out.
 */
export function useBackgroundSync(): void {
  const jobs = useOutbox((state) => state.jobs);

  useEffect(
    () =>
      NetInfo.addEventListener((state) => {
        if (state.isConnected) void flushNow();
      }),
    [],
  );

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void flushNow();
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    const due = nextDueAt(jobs);
    if (due === null) return;
    const timer = setTimeout(
      () => void flushNow(),
      Math.max(0, due - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [jobs]);
}
