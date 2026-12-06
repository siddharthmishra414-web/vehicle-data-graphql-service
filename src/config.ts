import 'dotenv/config';
import { z } from 'zod';

const configSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATABASE_PATH: z.string().min(1).default('./data/vehicles.sqlite'),
  VPIC_ALL_MAKES_URL: z.string().url().default('https://vpic.nhtsa.dot.gov/api/vehicles/getallmakes?format=XML'),
  VPIC_VEHICLE_TYPES_URL: z.string().min(1).default('https://vpic.nhtsa.dot.gov/api/vehicles/GetVehicleTypesForMakeId/{makeId}?format=xml'),
  INGEST_CONCURRENCY: z.coerce.number().int().min(1).max(64).default(8),
  HTTP_TIMEOUT_MS: z.coerce.number().int().min(100).default(15000),
  HTTP_RETRIES: z.coerce.number().int().min(0).max(10).default(2)
});

export type AppConfig = z.infer<typeof configSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = configSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid configuration: ${parsed.error.message}`);
  }
  return parsed.data;
}
