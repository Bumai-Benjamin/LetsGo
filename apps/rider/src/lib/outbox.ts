import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { ApiError, type ProfileChanges } from "./types";
import { newUuid } from "./ids";

/**
 * The outbox: changes the rider makes are saved on the phone first and sent to the
 * server when there is signal. Each kind of change has at most one entry; a newer edit
 * folds into the one still waiting so only the latest values are sent.
 */
export type OutboxKind = "updateProfile";

export interface OutboxJob {
  id: string;
  kind: OutboxKind;
  body: ProfileChanges;
  attempts: number;
  /** Goes up each time the body changes, so a send of an older body isn't mistaken for the newest. */
  version: number;
  /** "failed" waits for the rider to tap Retry. */
  state: "pending" | "failed";
  error?: string;
  /** Not sent before this time (ms), after a failed attempt. */
  nextAttemptAt: number;
  createdAt: number;
}

export const MAX_ATTEMPTS = 8;

/** Wait before the next attempt: 2 s, 4 s, 8 s … up to 5 minutes. */
export function backoff(attempts: number): number {
  return Math.min(2 ** attempts * 1000, 5 * 60_000);
}

export function addJob(
  jobs: OutboxJob[],
  kind: OutboxKind,
  body: ProfileChanges,
  now: number,
  id: string,
): OutboxJob[] {
  const existing = jobs.find((job) => job.kind === kind);
  if (!existing) {
    return [
      ...jobs,
      {
        id,
        kind,
        body,
        attempts: 0,
        version: 1,
        state: "pending",
        nextAttemptAt: 0,
        createdAt: now,
      },
    ];
  }
  return jobs.map((job) => {
    if (job !== existing) return job;
    const { error: _cleared, ...rest } = job;
    return {
      ...rest,
      body: { ...job.body, ...body },
      attempts: 0,
      version: job.version + 1,
      state: "pending",
      nextAttemptAt: 0,
    };
  });
}

export type Outcome =
  | { id: string; version: number; result: "sent" }
  | { id: string; version: number; result: "retry" | "failed"; error: string };

/** Sends every change that is due, one at a time, in the order they were made. */
export async function runJobs(
  jobs: OutboxJob[],
  send: (job: OutboxJob) => Promise<unknown>,
  now: number,
): Promise<Outcome[]> {
  const outcomes: Outcome[] = [];
  for (const job of jobs) {
    if (job.state !== "pending" || job.nextAttemptAt > now) continue;
    try {
      await send(job);
      outcomes.push({ id: job.id, version: job.version, result: "sent" });
    } catch (error) {
      const retryable = !(error instanceof ApiError) || error.retryable;
      const message =
        error instanceof Error && error.message
          ? error.message
          : "Couldn't reach LetsGo";
      outcomes.push({
        id: job.id,
        version: job.version,
        result: retryable ? "retry" : "failed",
        error: message,
      });
    }
  }
  return outcomes;
}

/** Writes the results of a run back onto the current list, which may have changed meanwhile. */
export function applyOutcomes(
  jobs: OutboxJob[],
  outcomes: Outcome[],
  now: number,
): OutboxJob[] {
  const byId = new Map(outcomes.map((outcome) => [outcome.id, outcome]));
  const next: OutboxJob[] = [];
  for (const job of jobs) {
    const outcome = byId.get(job.id);
    // No result for this job, or the rider changed it while the old values were in flight.
    if (!outcome || outcome.version !== job.version) {
      next.push(job);
      continue;
    }
    if (outcome.result === "sent") continue;
    const attempts = job.attempts + 1;
    const failed = outcome.result === "failed" || attempts >= MAX_ATTEMPTS;
    next.push({
      ...job,
      attempts,
      error: outcome.error,
      state: failed ? "failed" : "pending",
      nextAttemptAt: failed ? 0 : now + backoff(attempts),
    });
  }
  return next;
}

interface OutboxState {
  jobs: OutboxJob[];
  add: (kind: OutboxKind, body: ProfileChanges) => void;
  retry: (id: string) => void;
  clear: () => void;
}

/** Doubles as the Idempotency-Key for reports, so it's a UUID. */
const newId = newUuid;

export const useOutbox = create<OutboxState>()(
  persist(
    (set) => ({
      jobs: [],
      add: (kind, body) =>
        set((state) => ({
          jobs: addJob(state.jobs, kind, body, Date.now(), newId()),
        })),
      retry: (id) =>
        set((state) => ({
          jobs: state.jobs.map((job) =>
            job.id === id
              ? { ...job, state: "pending", attempts: 0, nextAttemptAt: 0 }
              : job,
          ),
        })),
      clear: () => set({ jobs: [] }),
    }),
    {
      name: "letsgo.outbox",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ jobs: state.jobs }),
    },
  ),
);

let inFlight: Promise<void> | null = null;

/**
 * Sends what's due. Calls made while a run is going share that run, so a change is never
 * sent twice at once.
 */
export function flushOutbox(
  send: (job: OutboxJob) => Promise<unknown>,
): Promise<void> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      const outcomes = await runJobs(
        useOutbox.getState().jobs,
        send,
        Date.now(),
      );
      if (outcomes.length > 0) {
        useOutbox.setState((state) => ({
          jobs: applyOutcomes(state.jobs, outcomes, Date.now()),
        }));
      }
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/** When the next waiting change is due, or null when nothing is waiting on a timer. */
export function nextDueAt(jobs: OutboxJob[]): number | null {
  const times = jobs
    .filter((job) => job.state === "pending")
    .map((job) => job.nextAttemptAt);
  return times.length > 0 ? Math.min(...times) : null;
}
