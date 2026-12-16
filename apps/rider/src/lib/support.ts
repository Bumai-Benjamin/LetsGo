/** Reporting a problem or a lost item on a trip (FR-R-22). */

import type { Booking } from "./booking-types";

export type SupportTopic =
  "lost_item" | "driver" | "payment" | "route" | "unsafe" | "other";

/** The database keeps four kinds of ticket; the topic says more for staff. */
export type TicketKind = "complaint" | "lost_item" | "payment" | "other";

export interface SupportTicketInput {
  bookingId: string;
  topic: SupportTopic;
  description: string;
  /** E.164. Left out to use the number the rider signed in with. */
  contactPhone?: string;
}

export interface SupportTicket {
  id: string;
  bookingId: string;
  topic: SupportTopic;
  kind: TicketKind;
  description: string;
  contactPhone?: string;
  status: "open" | "in_progress" | "closed";
  createdAt: string;
  trip: { from: string; to: string; departsAt: string };
}

export const TOPICS: { topic: SupportTopic; choice: string; title: string }[] =
  [
    {
      topic: "lost_item",
      choice: "I left something in the car",
      title: "Lost item",
    },
    { topic: "driver", choice: "Driver behaviour", title: "Driver behaviour" },
    {
      topic: "payment",
      choice: "Deposit or payment",
      title: "Deposit or payment",
    },
    { topic: "route", choice: "Pickup or route", title: "Pickup or route" },
    { topic: "unsafe", choice: "I felt unsafe", title: "I felt unsafe" },
    { topic: "other", choice: "Something else", title: "Something else" },
  ];

export function topicTitle(topic: SupportTopic): string {
  return TOPICS.find((t) => t.topic === topic)?.title ?? "Report";
}

export function kindForTopic(topic: SupportTopic): TicketKind {
  switch (topic) {
    case "lost_item":
    case "payment":
    case "other":
      return topic;
    default:
      return "complaint";
  }
}

export const DESCRIPTION_MIN = 10;
export const DESCRIPTION_MAX = 2000;

/** What's wrong with the description, or null when it can be sent. */
export function descriptionProblem(text: string): string | null {
  const length = text.trim().length;
  if (length === 0) return "Tell us what happened";
  if (length < DESCRIPTION_MIN) return "Add a few more words so we can help";
  if (length > DESCRIPTION_MAX)
    return `Keep it under ${DESCRIPTION_MAX} characters`;
  return null;
}

/** "Lost item · Black backpack": the topic and the first words of what the rider wrote. */
export function reportTitle(topic: SupportTopic, description: string): string {
  const first =
    description
      .trim()
      .split(/[.,;:!?\n]/)[0]
      ?.trim() ?? "";
  let short = first;
  if (short.length > 28) {
    short = short.slice(0, 28);
    const space = short.lastIndexOf(" ");
    short = `${space > 10 ? short.slice(0, space) : short}…`;
  }
  return short ? `${topicTitle(topic)} · ${short}` : topicTitle(topic);
}

/** Trips a rider can report on: ones that have left, finished or were called off. */
export function reportableBookings(
  bookings: Booking[],
  now = Date.now(),
): Booking[] {
  return bookings
    .filter(
      (b) =>
        b.status === "completed" ||
        b.status === "no_show" ||
        b.status === "cancelled" ||
        b.status === "refunded" ||
        new Date(b.departure.departsAt).getTime() <= now,
    )
    .sort((a, b) => b.departure.departsAt.localeCompare(a.departure.departsAt));
}
