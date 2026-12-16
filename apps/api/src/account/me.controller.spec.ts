import { describe, expect, it } from "vitest";
import { toE164 } from "./me.controller.js";

describe("toE164", () => {
  it("adds the + that Supabase leaves off", () => {
    expect(toE164("264811234567")).toBe("+264811234567");
  });

  it("keeps a number that already has it", () => {
    expect(toE164("+264811234567")).toBe("+264811234567");
  });

  it("drops spaces and dashes", () => {
    expect(toE164("+264 81-123 4567")).toBe("+264811234567");
  });
});
