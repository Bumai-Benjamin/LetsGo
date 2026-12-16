import { randomUUID } from "node:crypto";

/** One card charge for a booking's deposit. */
export interface ChargeRequest {
  bookingId: string;
  reference: string;
  amountCents: number;
  /** The provider makes one charge however many times this is sent. */
  idempotencyKey: string;
}

export type ChargeResult =
  | { status: "succeeded"; providerRef: string; cardLast4: string }
  | { status: "failed"; reason: string };

export interface RefundRequest {
  providerRef: string;
  amountCents: number;
  idempotencyKey: string;
}

/**
 * Where card deposits go (FR-P-12). Card details go from the app straight to the
 * provider and never through the API. The provider isn't chosen yet (SRS OI), so only
 * the test gateway exists; a real one implements the same two calls.
 */
export interface PaymentGateway {
  readonly name: string;
  charge(request: ChargeRequest): Promise<ChargeResult>;
  refund(request: RefundRequest): Promise<{ providerRef: string }>;
}

export const PAYMENT_GATEWAY = Symbol("PAYMENT_GATEWAY");

/** Approves every payment at once and moves no money. For staging and tests only. */
export class TestPaymentGateway implements PaymentGateway {
  readonly name = "test";
  private readonly charges = new Map<string, ChargeResult>();

  async charge(request: ChargeRequest): Promise<ChargeResult> {
    const earlier = this.charges.get(request.idempotencyKey);
    if (earlier) return earlier;
    const result: ChargeResult =
      request.amountCents > 0
        ? {
            status: "succeeded",
            providerRef: `test_${randomUUID()}`,
            cardLast4: "4242",
          }
        : { status: "failed", reason: "Nothing to charge" };
    this.charges.set(request.idempotencyKey, result);
    return result;
  }

  async refund(_request: RefundRequest): Promise<{ providerRef: string }> {
    return { providerRef: `test_refund_${randomUUID()}` };
  }
}
