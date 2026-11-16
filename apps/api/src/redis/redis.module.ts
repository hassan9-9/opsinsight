import { Global, Inject, Injectable, Module, type OnModuleDestroy } from "@nestjs/common";
import { Redis } from "ioredis";

import { AppConfigService } from "../config/config.service";
import { DescribeDatasetCache } from "./describe-dataset.cache";
import { REDIS_CLIENT } from "./redis.constants";

const MAX_RETRY_DELAY_MS = 2_000;

@Injectable()
class RedisShutdown implements OnModuleDestroy {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async onModuleDestroy(): Promise<void> {
    try {
      if (this.redis.status !== "end" && this.redis.status !== "close") {
        await this.redis.quit();
      }
    } catch {
      this.redis.disconnect();
    }
  }
}

@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService): Redis =>
        new Redis(config.get("REDIS_URL"), {
          lazyConnect: true,
          maxRetriesPerRequest: 1,
          enableOfflineQueue: false,
          connectTimeout: 2_000,
          retryStrategy: (times) => {
            if (times > 10) return null;
            return Math.min(times * 100, MAX_RETRY_DELAY_MS);
          },
        }),
    },
    DescribeDatasetCache,
    RedisShutdown,
  ],
  exports: [REDIS_CLIENT, DescribeDatasetCache],
})
export class RedisModule {}
