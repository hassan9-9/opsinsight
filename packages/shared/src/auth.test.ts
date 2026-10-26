import { describe, expect, it } from "vitest";

import { loginRequestSchema, userResponseSchema } from "./auth.js";

describe("auth schemas", () => {
  it("accepts a login body", () => {
    const parsed = loginRequestSchema.safeParse({
      email: "admin@opsinsight.local",
      password: "secret",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects a user response that includes passwordHash", () => {
    const parsed = userResponseSchema.safeParse({
      id: "00000000-0000-4000-8000-000000000001",
      email: "admin@opsinsight.local",
      role: "ADMIN",
      isActive: true,
      passwordHash: "nope",
    });
    expect(parsed.success).toBe(false);
  });
});
