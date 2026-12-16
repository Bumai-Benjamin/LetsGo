import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { describe, expect, it } from "vitest";
import { HttpExceptionFilter } from "./http-exception.filter.js";

const filter = new HttpExceptionFilter();

describe("HttpExceptionFilter", () => {
  it("keeps a specific error code", () => {
    const error = new NotFoundException({
      code: "PROFILE_NOT_FOUND",
      message: "Finish signing up",
    });
    expect(filter.toApiError(error)).toEqual({
      status: 404,
      body: { code: "PROFILE_NOT_FOUND", message: "Finish signing up" },
    });
  });

  it("gives a default code when none is set", () => {
    expect(
      filter.toApiError(new UnauthorizedException("Log in to continue")),
    ).toEqual({
      status: 401,
      body: { code: "UNAUTHORIZED", message: "Log in to continue" },
    });
  });

  it("joins validation messages", () => {
    const { body } = filter.toApiError(
      new BadRequestException(["phone is required", "name is too long"]),
    );
    expect(body).toEqual({
      code: "BAD_REQUEST",
      message: "phone is required; name is too long",
    });
  });

  it("hides the details of unexpected errors", () => {
    expect(
      filter.toApiError(new Error("connection refused at 10.0.0.5")),
    ).toEqual({
      status: 500,
      body: {
        code: "INTERNAL_ERROR",
        message: "Something went wrong on our side",
      },
    });
  });
});
