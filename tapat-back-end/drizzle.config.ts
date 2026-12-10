import "dotenv/config";
import { defineConfig } from "drizzle-kit";

// Only used to generate migrations. Applying them is done by src/migrate.ts, which handles SSL.
export default defineConfig({
  out: "./drizzle",
  schema: "./src/db/schema.ts",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL! },
});
