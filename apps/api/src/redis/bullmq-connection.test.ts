import { describe, expect, it } from "vitest";

import { bullmqConnectionFromUrl } from "./bullmq-connection";

describe("bullmqConnectionFromUrl", () => {
  it("parses a plain redis URL without TLS", () => {
    const connection = bullmqConnectionFromUrl("redis://localhost:6379/2");
    expect(connection).toMatchObject({
      host: "localhost",
      port: 6379,
      db: 2,
      maxRetriesPerRequest: null,
    });
    expect(connection).not.toHaveProperty("tls");
  });

  it("enables TLS for rediss URLs (ElastiCache)", () => {
    const connection = bullmqConnectionFromUrl("rediss://master.example.cache.amazonaws.com:6379");
    expect(connection).toMatchObject({
      host: "master.example.cache.amazonaws.com",
      port: 6379,
      tls: {},
      maxRetriesPerRequest: null,
    });
  });
});
