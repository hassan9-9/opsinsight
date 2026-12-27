import "dotenv/config";
import { defineConfig } from "prisma/config";

/**
 * The Prisma CLI (migrate, studio) uses this URL. It must be a direct connection:
 * on Neon, the pooled DATABASE_URL cannot run migrations. Locally the two URLs match.
 * `prisma generate` does not connect, so a placeholder is enough when no env file is present (CI).
 */
const migrationUrl =
  process.env.DIRECT_URL ??
  process.env.DATABASE_URL ??
  "postgresql://opsinsight:opsinsight@localhost:5432/opsinsight";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: migrationUrl,
  },
});
