import type { Booking } from "../booking-types";
import { addJob, type OutboxJob } from "../outbox";
import {
  descriptionProblem,
  kindForTopic,
  reportableBookings,
  reportTitle,
} from "../support";

describe("reports", () => {
  it("files each topic under one of the database's ticket kinds", () => {
    expect(kindForTopic("lost_item")).toBe("lost_item");
    expect(kindForTopic("payment")).toBe("payment");
    expect(kindForTopic("other")).toBe("other");
    expect(kindForTopic("driver")).toBe("complaint");
    expect(kindForTopic("route")).toBe("complaint");
    expect(kindForTopic("unsafe")).toBe("complaint");
  });

  it("asks for enough words to act on", () => {
    expect(descriptionProblem("  ")).toBe("Tell us what happened");
    expect(descriptionProblem("bag")).toBe(
      "Add a few more words so we can help",
    );
    expect(descriptionProblem("Black backpack on the back seat")).toBeNull();
    expect(descriptionProblem("x".repeat(2001))).toBe(
      "Keep it under 2000 characters",
    );
  });

  it("names a report by its topic and first words", () => {
    expect(
      reportTitle("lost_item", "Black backpack. It has a laptop inside."),
    ).toBe("Lost item · Black backpack");
    expect(
      reportTitle(
        "driver",
        "He drove far too fast after Okahandja and would not slow down",
      ),
    ).toBe("Driver behaviour · He drove far too fast after…");
    expect(reportTitle("other", "")).toBe("Something else");
  });

  it("offers trips that have left or ended, newest first", () => {
    const trip = (id: string, status: string, departsAt: string) =>
      ({ id, status, departure: { departsAt } }) as unknown as Booking;
    const now = new Date("2026-12-09T12:00:00Z").getTime();
    const list = reportableBookings(
      [
        trip("future", "booked", "2026-12-12T05:00:00Z"),
        trip("left", "booked", "2026-12-09T05:00:00Z"),
        trip("done", "completed", "2026-12-01T05:00:00Z"),
        trip("called-off", "refunded", "2026-12-20T05:00:00Z"),
      ],
      now,
    );
    expect(list.map((b) => b.id)).toEqual(["called-off", "left", "done"]);
  });

  it("keeps every report as its own outbox entry, unlike name edits", () => {
    let jobs: OutboxJob[] = [];
    const report = {
      bookingId: "b1",
      topic: "other" as const,
      description: "Something odd happened",
    };
    jobs = addJob(jobs, "createSupportTicket", report, 1, "r1");
    jobs = addJob(
      jobs,
      "createSupportTicket",
      { ...report, description: "And another thing" },
      2,
      "r2",
    );
    jobs = addJob(jobs, "updateProfile", { firstName: "Ndapewa" }, 3, "p1");
    jobs = addJob(jobs, "updateProfile", { lastName: "Shikongo" }, 4, "p2");
    expect(jobs.map((j) => j.id)).toEqual(["r1", "r2", "p1"]);
    expect(jobs[2]?.body).toEqual({
      firstName: "Ndapewa",
      lastName: "Shikongo",
    });
  });
});
