import {
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign,
  verify,
  type KeyObject,
} from "node:crypto";

/**
 * QR tickets (FR-R-38, FR-P-21): the reference, seats and departure, signed with the
 * backend's Ed25519 key so the driver app can check a ticket without signal, using the
 * public key it was given.
 *
 *   LETSGO1|LG-7KQ2|6,7|<departure id>|<signature, base64url>
 */
export class TicketSigner {
  private readonly privateKey: KeyObject;
  readonly publicKey: KeyObject;

  constructor(privateKeyPem?: string) {
    this.privateKey = privateKeyPem
      ? createPrivateKey(privateKeyPem)
      : generateKeyPairSync("ed25519").privateKey;
    if (this.privateKey.asymmetricKeyType !== "ed25519") {
      throw new Error("TICKET_SIGNING_KEY must be an Ed25519 private key");
    }
    this.publicKey = createPublicKey(this.privateKey);
  }

  static payload(
    reference: string,
    seats: number[],
    departureId: string,
  ): string {
    return `LETSGO1|${reference}|${[...seats].sort((a, b) => a - b).join(",")}|${departureId}`;
  }

  signature(reference: string, seats: number[], departureId: string): string {
    const data = Buffer.from(
      TicketSigner.payload(reference, seats, departureId),
    );
    return sign(null, data, this.privateKey).toString("base64url");
  }

  /** What the QR code holds. */
  static code(
    reference: string,
    seats: number[],
    departureId: string,
    signature: string,
  ): string {
    return `${TicketSigner.payload(reference, seats, departureId)}|${signature}`;
  }

  /** What the driver app does offline, here for tests. */
  check(code: string): boolean {
    const cut = code.lastIndexOf("|");
    if (cut < 0) return false;
    const data = Buffer.from(code.slice(0, cut));
    try {
      return verify(
        null,
        data,
        this.publicKey,
        Buffer.from(code.slice(cut + 1), "base64url"),
      );
    } catch {
      return false;
    }
  }
}

export const TICKET_SIGNER = Symbol("TICKET_SIGNER");
