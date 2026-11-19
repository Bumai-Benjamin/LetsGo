/** The User object from GET /v1/me. */
export interface UserProfile {
  id: string;
  phone: string;
  firstName: string;
  lastName?: string;
  email?: string;
  status: "active" | "suspended" | "deleted";
  isRider: boolean;
  isDriver: boolean;
}

/** Body of PATCH /v1/me. An empty string clears lastName or email. */
export interface ProfileChanges {
  firstName?: string;
  lastName?: string;
  email?: string;
}

export interface Place {
  id: string;
  name: string;
  /** Short address or area, when known. */
  detail?: string;
}

export interface SavedPlace extends Place {
  kind: "home" | "work" | "other";
}

/** An error from the API, or code NETWORK when the request never got an answer. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** True when trying again later might work (no signal, timeout, server trouble). */
  get retryable(): boolean {
    return (
      this.status === 0 ||
      this.status === 408 ||
      this.status === 429 ||
      this.status >= 500
    );
  }
}
