import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { ThrottlerModule } from "@nestjs/throttler";

import { AppConfigService } from "../../config/config.service";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        secret: config.get("JWT_SECRET"),
        signOptions: { expiresIn: accessTtlSeconds(config.get("JWT_ACCESS_TTL")) },
      }),
    }),
    ThrottlerModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        throttlers: [
          { name: "default", ttl: 60_000, limit: 10 },
          {
            name: "chat",
            ttl: 60_000,
            limit: config.get("CHAT_RATE_LIMIT_PER_MINUTE"),
          },
        ],
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService],
  exports: [AuthService, JwtModule],
})
export class AuthModule {}

/** JWT_ACCESS_TTL is validated as <digits><s|m|h|d>. jsonwebtoken wants seconds here. */
function accessTtlSeconds(ttl: string): number {
  const match = /^(\d+)([smhd])$/.exec(ttl);
  const amount = Number(match?.[1]);
  const unit = match?.[2];
  if (!Number.isFinite(amount) || !unit) return 15 * 60;
  if (unit === "s") return amount;
  if (unit === "m") return amount * 60;
  if (unit === "h") return amount * 60 * 60;
  return amount * 24 * 60 * 60;
}
