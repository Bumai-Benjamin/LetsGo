import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import type { Response } from "express";

/** The error body every endpoint returns, as defined by the Error schema in the API spec. */
export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
  /** SEAT_TAKEN: the seats someone else got first (SeatTakenError in the API spec). */
  seats?: number[];
}

const DEFAULT_CODES: Record<number, string> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  422: "UNPROCESSABLE",
  429: "TOO_MANY_REQUESTS",
};

/** Turns every thrown error into the spec's { code, message } shape. */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger("Errors");

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const { status, body } = this.toApiError(exception);
    if (status >= 500) {
      this.logger.error(
        exception instanceof Error
          ? (exception.stack ?? exception.message)
          : exception,
      );
    }
    response.status(status).json(body);
  }

  toApiError(exception: unknown): { status: number; body: ApiError } {
    if (!(exception instanceof HttpException)) {
      return {
        status: HttpStatus.INTERNAL_SERVER_ERROR,
        body: {
          code: "INTERNAL_ERROR",
          message: "Something went wrong on our side",
        },
      };
    }
    const status = exception.getStatus();
    const raw = exception.getResponse();
    const fromObject =
      typeof raw === "object" && raw !== null
        ? (raw as Record<string, unknown>)
        : {};
    const message = Array.isArray(fromObject.message)
      ? fromObject.message.join("; ")
      : typeof fromObject.message === "string"
        ? fromObject.message
        : typeof raw === "string"
          ? raw
          : exception.message;
    const body: ApiError = {
      code:
        typeof fromObject.code === "string"
          ? fromObject.code
          : (DEFAULT_CODES[status] ?? "ERROR"),
      message,
    };
    if (typeof fromObject.details === "object" && fromObject.details !== null) {
      body.details = fromObject.details as Record<string, unknown>;
    }
    if (
      Array.isArray(fromObject.seats) &&
      fromObject.seats.every((seat) => Number.isInteger(seat))
    ) {
      body.seats = fromObject.seats as number[];
    }
    return { status, body };
  }
}
