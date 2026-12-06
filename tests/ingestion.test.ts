import { describe, expect, it, vi } from 'vitest';
import { ingest } from '../src/ingestion.js';
import type { AppConfig } from '../src/config.js';
import type { VehicleRepository } from '../src/infrastructure/sqlite-repository.js';
import type { VpicClient } from '../src/infrastructure/vpic-client.js';

const config = { INGEST_CONCURRENCY: 2 } as AppConfig;

describe('ingest', () => {
  it('fetches, transforms, combines, then persists the complete dataset', async () => {
    const client = {
      fetchAllMakes: vi.fn().mockResolvedValue(
        '<Response><Results><AllVehicleMakes><Make_ID>1</Make_ID><Make_Name>A</Make_Name></AllVehicleMakes></Results></Response>'
      ),
      fetchVehicleTypes: vi.fn().mockResolvedValue(
        '<Response><Results><VehicleTypesForMakeIds><VehicleTypeId>2</VehicleTypeId><VehicleTypeName>Car</VehicleTypeName></VehicleTypesForMakeIds></Results></Response>'
      )
    };
    const repository = { replaceAll: vi.fn() };
    await ingest(repository as unknown as VehicleRepository, client as unknown as VpicClient, config);
    expect(repository.replaceAll).toHaveBeenCalledWith([
      { makeId: '1', makeName: 'A', vehicleTypes: [{ typeId: '2', typeName: 'Car' }] }
    ]);
  });

  it('does not replace existing stored data if a vehicle types request fails', async () => {
    const client = {
      fetchAllMakes: vi.fn().mockResolvedValue(
        '<Response><Results><AllVehicleMakes><Make_ID>1</Make_ID><Make_Name>A</Make_Name></AllVehicleMakes></Results></Response>'
      ),
      fetchVehicleTypes: vi.fn().mockRejectedValue(new Error('network error'))
    };
    const repository = { replaceAll: vi.fn() };
    await expect(ingest(repository as unknown as VehicleRepository, client as unknown as VpicClient, config)).rejects.toThrow('network error');
    expect(repository.replaceAll).not.toHaveBeenCalled();
  });
});
