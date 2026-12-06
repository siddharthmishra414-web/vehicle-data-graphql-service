import { loadConfig, type AppConfig } from './config.js';
import {
  combineMakesAndTypes,
  TransformationError,
  transformMakesXml,
  transformVehicleTypesXml
} from './domain/transformer.js';
import type { VehicleMake, VehicleType } from './domain/vehicle.js';
import { logger } from './logger.js';
import type { VehicleRepository } from './infrastructure/sqlite-repository.js';
import { VpicClient } from './infrastructure/vpic-client.js';

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  map: (item: T) => Promise<R>
): Promise<R[]> {
  const output = new Array<R>(items.length);
  let nextIndex = 0;
  async function worker(): Promise<void> {
    while (true) {
      const index = nextIndex++;
      if (index >= items.length) return;
      output[index] = await map(items[index]!);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
  return output;
}

export async function ingest(
  repository: VehicleRepository,
  client: VpicClient = new VpicClient(),
  config: AppConfig = loadConfig()
): Promise<VehicleMake[]> {
  let makes: ReturnType<typeof transformMakesXml>;
  try {
    makes = transformMakesXml(await client.fetchAllMakes());
  } catch (error) {
    if (error instanceof TransformationError) {
      logger.error({ err: error }, 'Failed to transform all-makes XML');
    }
    throw error;
  }
  logger.info({ count: makes.length }, 'Retrieved vehicle makes');

  const typeEntries = await mapWithConcurrency(makes, config.INGEST_CONCURRENCY, async (make) => {
    const xml = await client.fetchVehicleTypes(make.makeId);
    try {
      return [make.makeId, transformVehicleTypesXml(xml)] as const;
    } catch (error) {
      if (error instanceof TransformationError) {
        logger.error({ err: error, makeId: make.makeId }, 'Failed to transform vehicle-types XML');
      }
      throw error;
    }
  });
  const typesByMakeId = new Map<string, VehicleType[]>(typeEntries);
  const combined = combineMakesAndTypes(makes, typesByMakeId);
  repository.replaceAll(combined);
  logger.info({ makeCount: combined.length }, 'Vehicle data ingestion completed');
  return combined;
}
