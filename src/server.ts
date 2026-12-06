import { createServer } from 'node:http';
import { createYoga } from 'graphql-yoga';
import { loadConfig } from './config.js';
import { logger } from './logger.js';
import { SqliteVehicleRepository } from './infrastructure/sqlite-repository.js';
import type { GraphQLContext } from './graphql/schema.js';
import { schema } from './graphql/schema.js';

let repository: SqliteVehicleRepository | undefined;
let server: ReturnType<typeof createServer> | undefined;

try {
  const config = loadConfig();
  logger.level = config.LOG_LEVEL;
  const vehicleRepository = new SqliteVehicleRepository(config.DATABASE_PATH);
  repository = vehicleRepository;
  const yoga = createYoga<{}, GraphQLContext>({
    schema,
    graphqlEndpoint: '/graphql',
    context: () => ({ repository: vehicleRepository })
  });
  server = createServer(yoga);
  server.on('error', (error) => {
    logger.fatal({ err: error }, 'HTTP server failed');
    repository?.close();
    process.exitCode = 1;
  });
  server.listen(config.PORT, () => {
    logger.info({ port: config.PORT, environment: config.NODE_ENV }, 'GraphQL server started');
  });
} catch (error) {
  logger.fatal({ err: error }, 'GraphQL server startup failed');
  repository?.close();
  process.exitCode = 1;
}

function shutdown(signal: string): void {
  logger.info({ signal }, 'Shutting down');
  server?.close((error) => {
    repository?.close();
    if (error) {
      logger.error({ err: error }, 'HTTP server shutdown failed');
      process.exitCode = 1;
    }
  });
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
