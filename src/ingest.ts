import { loadConfig } from './config.js';
import { ingest } from './ingestion.js';
import { logger } from './logger.js';
import { SqliteVehicleRepository } from './infrastructure/sqlite-repository.js';

let repository: SqliteVehicleRepository | undefined;

try {
  const config = loadConfig();
  logger.level = config.LOG_LEVEL;
  repository = new SqliteVehicleRepository(config.DATABASE_PATH);
  await ingest(repository);
} catch (error) {
  logger.error({ err: error }, 'Vehicle data ingestion failed');
  process.exitCode = 1;
} finally {
  repository?.close();
}
