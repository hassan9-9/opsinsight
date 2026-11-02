import { BadRequestException, HttpStatus, NotFoundException } from "@nestjs/common";
import { describe, expect, it } from "vitest";

import { AppException } from "../errors/app.exception";
import { AllExceptionsFilter } from "./all-exceptions.filter";

const silentLogger = { error: () => undefined, warn: () => undefined } as never;

describe("AllExceptionsFilter.toEnvelope", () => {
  const filter = new AllExceptionsFilter(silentLogger);

  it("maps AppException to its code and status", () => {
    const { status, body } = filter.toEnvelope(AppException.notFound("Dataset", "abc"), "cid");
    expect(status).toBe(HttpStatus.NOT_FOUND);
    expect(body).toEqual({
      success: false,
      error: {
        code: "NOT_FOUND",
        message: "Dataset not found (abc)",
        details: undefined,
        correlationId: "cid",
      },
    });
  });

  it("maps built-in HttpException to HTTP_<status>", () => {
    const { status, body } = filter.toEnvelope(new NotFoundException("Missing"), "cid");
    expect(status).toBe(404);
    expect(body.error.code).toBe("HTTP_404");
    expect(body.error.message).toBe("Missing");
  });

  it("uses the message array from Nest validation-style responses", () => {
    const { body } = filter.toEnvelope(new BadRequestException(["a", "b"]), "cid");
    expect(body.error.message).toBe("a,b");
  });

  it("maps a multer size limit to 413", () => {
    const { status, body } = filter.toEnvelope({ code: "LIMIT_FILE_SIZE" }, "cid");
    expect(status).toBe(413);
    expect(body.error.code).toBe("PAYLOAD_TOO_LARGE");
    expect(body.error.message).toContain("upload size limit");
  });

  it("hides internals for unknown errors", () => {
    const { status, body } = filter.toEnvelope(new Error("db password is hunter2"), "cid");
    expect(status).toBe(500);
    expect(body.error.code).toBe("INTERNAL_ERROR");
    expect(JSON.stringify(body)).not.toContain("hunter2");
  });
});
