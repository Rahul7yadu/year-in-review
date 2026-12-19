import { setDefaultAutoSelectFamilyAttemptTimeout } from "node:net";
import { defineConfig } from "drizzle-kit";

// Node gives each resolved IP 250ms to connect before trying the next one.
// Neon in us-east-2 can take longer than that, which fails every address with ETIMEDOUT.
setDefaultAutoSelectFamilyAttemptTimeout(2000);

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
});
