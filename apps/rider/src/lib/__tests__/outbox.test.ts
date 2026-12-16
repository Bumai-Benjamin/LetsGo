import { ApiError } from "../types";
import {
  MAX_ATTEMPTS,
  addJob,
  applyOutcomes,
  backoff,
  runJobs,
  type OutboxJob,
} from "../outbox";

const NOW = 1_000_000;

function job(overrides: Partial<OutboxJob> = {}): OutboxJob {
  return {
    id: "j1",
    kind: "updateProfile",
    body: { firstName: "Ndapewa" },
    attempts: 0,
    version: 1,
    state: "pending",
    nextAttemptAt: 0,
    createdAt: NOW,
    ...overrides,
  } as OutboxJob;
}

describe("addJob", () => {
  it("queues a new change", () => {
    const jobs = addJob(
      [],
      "updateProfile",
      { firstName: "Ndapewa" },
      NOW,
      "j1",
    );
    expect(jobs).toEqual([job()]);
  });

  it("folds a newer change into the one still waiting, so only the latest is sent", () => {
    const jobs = addJob(
      [job({ attempts: 3, state: "failed", error: "No signal" })],
      "updateProfile",
      { lastName: "Shikongo" },
      NOW,
      "j2",
    );
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      id: "j1",
      body: { firstName: "Ndapewa", lastName: "Shikongo" },
      attempts: 0,
      version: 2,
      state: "pending",
      nextAttemptAt: 0,
    });
    expect(jobs[0]?.error).toBeUndefined();
  });
});

describe("backoff", () => {
  it("waits longer after each failure, up to five minutes", () => {
    expect(backoff(1)).toBe(2_000);
    expect(backoff(2)).toBe(4_000);
    expect(backoff(20)).toBe(300_000);
  });
});

describe("runJobs", () => {
  it("sends due changes and drops them once the server has them", async () => {
    const send = jest.fn().mockResolvedValue(undefined);
    const outcomes = await runJobs([job()], send, NOW);
    expect(send).toHaveBeenCalledWith(job());
    expect(applyOutcomes([job()], outcomes, NOW)).toEqual([]);
  });

  it("leaves changes that aren't due yet", async () => {
    const send = jest.fn();
    const later = job({ nextAttemptAt: NOW + 5_000 });
    expect(await runJobs([later], send, NOW)).toEqual([]);
    expect(send).not.toHaveBeenCalled();
  });

  it("tries again later when there's no signal", async () => {
    const send = jest
      .fn()
      .mockRejectedValue(new ApiError(0, "NETWORK", "No connection"));
    const outcomes = await runJobs([job()], send, NOW);
    expect(applyOutcomes([job()], outcomes, NOW)).toEqual([
      job({ attempts: 1, nextAttemptAt: NOW + 2_000, error: "No connection" }),
    ]);
  });

  it("stops and marks the change failed when the server turns it down", async () => {
    const send = jest
      .fn()
      .mockRejectedValue(
        new ApiError(400, "INVALID_INPUT", "Enter a first name"),
      );
    const outcomes = await runJobs([job()], send, NOW);
    expect(applyOutcomes([job()], outcomes, NOW)).toEqual([
      job({ attempts: 1, state: "failed", error: "Enter a first name" }),
    ]);
  });

  it("gives up after the last attempt so the rider can retry by hand", async () => {
    const send = jest
      .fn()
      .mockRejectedValue(new ApiError(503, "UNAVAILABLE", "Try again soon"));
    const tired = job({ attempts: MAX_ATTEMPTS - 1 });
    const outcomes = await runJobs([tired], send, NOW);
    expect(applyOutcomes([tired], outcomes, NOW)[0]).toMatchObject({
      state: "failed",
      attempts: MAX_ATTEMPTS,
    });
  });

  it("keeps a change that was edited while the older version was being sent", async () => {
    const send = jest.fn().mockResolvedValue(undefined);
    const outcomes = await runJobs([job()], send, NOW);
    const edited = job({
      version: 2,
      body: { firstName: "Ndapewa", lastName: "S" },
    });
    expect(applyOutcomes([edited], outcomes, NOW)).toEqual([edited]);
  });

  it("treats an unexpected error like a lost connection", async () => {
    const send = jest
      .fn()
      .mockRejectedValue(new TypeError("Network request failed"));
    const outcomes = await runJobs([job()], send, NOW);
    expect(applyOutcomes([job()], outcomes, NOW)[0]).toMatchObject({
      state: "pending",
      attempts: 1,
    });
  });
});
