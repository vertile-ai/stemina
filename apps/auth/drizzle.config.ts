import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

// Keep explicit environment variables intact. Product migration and deploy jobs pass
// one DATABASE_URL per product process, while local development can still use .env.
if (!process.env.DATABASE_URL && existsSync('.env')) process.loadEnvFile('.env');

export default defineConfig({
  dialect: 'postgresql',
  schema: './lib/schema.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.DATABASE_URL! },
});
