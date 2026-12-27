import { describe, expect, it } from "vitest";

import { refuseDeactivate } from "./deactivate";

const base = {
  actorId: "admin-1",
  targetId: "user-2",
  targetRole: "VIEWER" as const,
  targetIsActive: true,
  activeAdminCount: 2,
};

describe("refuseDeactivate", () => {
  it("allows deactivating another user when an admin remains", () => {
    expect(refuseDeactivate(base)).toBeNull();
    expect(refuseDeactivate({ ...base, targetRole: "ADMIN", activeAdminCount: 2 })).toBeNull();
  });

  it("refuses deactivating yourself", () => {
    expect(refuseDeactivate({ ...base, targetId: "admin-1" })).toBe("SELF");
  });

  it("refuses deactivating the last active admin", () => {
    expect(
      refuseDeactivate({
        ...base,
        targetRole: "ADMIN",
        activeAdminCount: 1,
      }),
    ).toBe("LAST_ADMIN");
  });

  it("does not treat the last admin rule as applying to viewers", () => {
    expect(refuseDeactivate({ ...base, targetRole: "VIEWER", activeAdminCount: 1 })).toBeNull();
  });

  it("refuses a user who is already inactive", () => {
    expect(refuseDeactivate({ ...base, targetIsActive: false })).toBe("ALREADY_INACTIVE");
  });
});
