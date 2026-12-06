import { describe, expect, it } from 'vitest';
import { createYoga } from 'graphql-yoga';
import { SqliteVehicleRepository } from '../src/infrastructure/sqlite-repository.js';
import { schema, type GraphQLContext } from '../src/graphql/schema.js';

describe('SQLite vehicle repository', () => {
  it('persists and retrieves makes with their vehicle types', () => {
    const repository = new SqliteVehicleRepository(':memory:');
    try {
      repository.replaceAll([
        { makeId: '2', makeName: 'Beta', vehicleTypes: [] },
        { makeId: '1', makeName: 'Alpha', vehicleTypes: [{ typeId: '7', typeName: 'MPV' }] }
      ]);

      expect(repository.countMakes()).toBe(2);
      expect(repository.getMakes(1, 0)).toEqual([
        { makeId: '1', makeName: 'Alpha', vehicleTypes: [{ typeId: '7', typeName: 'MPV' }] }
      ]);
      expect(repository.getMake('missing')).toBeNull();
    } finally {
      repository.close();
    }
  });

  it('keeps the previous snapshot when replacement fails', () => {
    const repository = new SqliteVehicleRepository(':memory:');
    try {
      repository.replaceAll([{ makeId: '1', makeName: 'Alpha', vehicleTypes: [] }]);
      expect(() => repository.replaceAll([
        { makeId: '2', makeName: 'Beta', vehicleTypes: [] },
        { makeId: '2', makeName: 'Duplicate', vehicleTypes: [] }
      ])).toThrow();
      expect(repository.getMake('1')).toEqual({ makeId: '1', makeName: 'Alpha', vehicleTypes: [] });
    } finally {
      repository.close();
    }
  });

  it('serves persisted data through the GraphQL schema', async () => {
    const repository = new SqliteVehicleRepository(':memory:');
    try {
      repository.replaceAll([
        { makeId: '440', makeName: 'Acura', vehicleTypes: [{ typeId: '2', typeName: 'Passenger Car' }] }
      ]);
      const yoga = createYoga<{}, GraphQLContext>({
        schema,
        context: () => ({ repository })
      });
      const response = await yoga.fetch('http://localhost/graphql', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          query: '{ make(makeId: "440") { makeId makeName vehicleTypes { typeId typeName } } makeCount }'
        })
      });
      expect(response.status).toBe(200);
      const result = await response.json() as { data: unknown };
      expect(result.data).toEqual({
        make: {
          makeId: '440',
          makeName: 'Acura',
          vehicleTypes: [{ typeId: '2', typeName: 'Passenger Car' }]
        },
        makeCount: 1
      });
    } finally {
      repository.close();
    }
  });
});
