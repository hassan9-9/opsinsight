import { Test } from "@nestjs/testing";
import { describe, expect, it } from "vitest";

import { HealthController } from "./health.controller";
import { HealthService } from "./health.service";

/**
 * Proves that NestJS dependency injection works under Vitest + SWC (decorator metadata) and
 * that the controller maps readiness to the right HTTP status.
 */
describe("HealthController", () => {
  async function build(status: "ready" | "degraded") {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: HealthService,
          useValue: {
            liveness: () => ({
              status: "ok",
              service: "opsinsight-api",
              version: "test",
              uptimeSeconds: 1,
              timestamp: "t",
            }),
            readiness: async () => ({
              status,
              checks: {
                postgres: { status: status === "ready" ? "up" : "down" },
                redis: { status: "up" },
              },
              timestamp: "t",
            }),
          },
        },
      ],
    }).compile();
    return moduleRef.get(HealthController);
  }

  it("returns liveness", async () => {
    const controller = await build("ready");
    expect(controller.liveness().status).toBe("ok");
  });

  it("sets 200 when ready and 503 when degraded", async () => {
    const statuses: number[] = [];
    const res = { status: (code: number) => statuses.push(code) } as never;

    const ready = await build("ready");
    await ready.readiness(res);
    const degraded = await build("degraded");
    await degraded.readiness(res);

    expect(statuses).toEqual([200, 503]);
  });
});
