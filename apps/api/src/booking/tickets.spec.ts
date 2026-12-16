import { generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { TicketSigner } from "./tickets.js";

describe("TicketSigner", () => {
  const departure = "4f7c1a52-0000-4000-8000-000000000001";

  it("signs a ticket the driver app can check, and spots a changed one", () => {
    const signer = new TicketSigner();
    const signature = signer.signature("LG-7KQ2", [7, 6], departure);
    const code = TicketSigner.code("LG-7KQ2", [6, 7], departure, signature);
    expect(code.startsWith(`LETSGO1|LG-7KQ2|6,7|${departure}|`)).toBe(true);
    expect(signer.check(code)).toBe(true);
    expect(signer.check(code.replace("6,7", "6,7,8"))).toBe(false);
    expect(new TicketSigner().check(code)).toBe(false);
  });

  it("uses the key it is given, and only an Ed25519 one", () => {
    const pem = generateKeyPairSync("ed25519")
      .privateKey.export({ type: "pkcs8", format: "pem" })
      .toString();
    const a = new TicketSigner(pem);
    const b = new TicketSigner(pem);
    expect(
      b.check(
        TicketSigner.code(
          "LG-AAAA",
          [1],
          departure,
          a.signature("LG-AAAA", [1], departure),
        ),
      ),
    ).toBe(true);
    const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 })
      .privateKey.export({ type: "pkcs8", format: "pem" })
      .toString();
    expect(() => new TicketSigner(rsa)).toThrow("Ed25519");
  });
});
