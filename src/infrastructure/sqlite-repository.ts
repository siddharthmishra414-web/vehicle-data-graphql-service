import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import Database from 'better-sqlite3';
import type { VehicleMake } from '../domain/vehicle.js';

export interface VehicleRepository {
  replaceAll(makes: VehicleMake[]): void;
  getMakes(limit: number, offset: number): VehicleMake[];
  getMake(makeId: string): VehicleMake | null;
  countMakes(): number;
  close(): void;
}

export class SqliteVehicleRepository implements VehicleRepository {
  private readonly db: Database.Database;

  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(resolve(path)), { recursive: true });
    this.db = new Database(path);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS makes (
        make_id TEXT PRIMARY KEY,
        make_name TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS vehicle_types (
        make_id TEXT NOT NULL REFERENCES makes(make_id) ON DELETE CASCADE,
        type_id TEXT NOT NULL,
        type_name TEXT NOT NULL,
        PRIMARY KEY (make_id, type_id, type_name)
      );
      CREATE INDEX IF NOT EXISTS idx_makes_name ON makes(make_name);
    `);
  }

  replaceAll(makes: VehicleMake[]): void {
    const replace = this.db.transaction((records: VehicleMake[]) => {
      this.db.exec('DELETE FROM makes');
      const insertMake = this.db.prepare('INSERT INTO makes (make_id, make_name) VALUES (?, ?)');
      const insertType = this.db.prepare(
        'INSERT OR IGNORE INTO vehicle_types (make_id, type_id, type_name) VALUES (?, ?, ?)'
      );
      for (const make of records) {
        insertMake.run(make.makeId, make.makeName);
        for (const type of make.vehicleTypes) {
          insertType.run(make.makeId, type.typeId, type.typeName);
        }
      }
    });
    replace(makes);
  }

  getMakes(limit: number, offset: number): VehicleMake[] {
    const rows = this.db.prepare(
      'SELECT make_id AS makeId, make_name AS makeName FROM makes ORDER BY make_name, make_id LIMIT ? OFFSET ?'
    ).all(limit, offset) as Array<{ makeId: string; makeName: string }>;
    if (rows.length === 0) return [];
    const placeholders = rows.map(() => '?').join(', ');
    const types = this.db.prepare(
      `SELECT make_id AS makeId, type_id AS typeId, type_name AS typeName FROM vehicle_types WHERE make_id IN (${placeholders}) ORDER BY type_id, type_name`
    ).all(...rows.map((make) => make.makeId)) as Array<{
      makeId: string;
      typeId: string;
      typeName: string;
    }>;
    const typesByMakeId = new Map<string, VehicleMake['vehicleTypes']>();
    for (const type of types) {
      const { makeId, ...vehicleType } = type;
      const makeTypes = typesByMakeId.get(makeId) ?? [];
      makeTypes.push(vehicleType);
      typesByMakeId.set(makeId, makeTypes);
    }
    return rows.map((make) => ({ ...make, vehicleTypes: typesByMakeId.get(make.makeId) ?? [] }));
  }

  getMake(makeId: string): VehicleMake | null {
    const row = this.db.prepare(
      'SELECT make_id AS makeId, make_name AS makeName FROM makes WHERE make_id = ?'
    ).get(makeId) as Pick<VehicleMake, 'makeId' | 'makeName'> | undefined;
    if (!row) return null;
    const vehicleTypes = this.db.prepare(
      'SELECT type_id AS typeId, type_name AS typeName FROM vehicle_types WHERE make_id = ? ORDER BY type_id, type_name'
    ).all(makeId) as VehicleMake['vehicleTypes'];
    return { ...row, vehicleTypes };
  }

  countMakes(): number {
    return (this.db.prepare('SELECT COUNT(*) AS count FROM makes').get() as { count: number }).count;
  }

  close(): void {
    this.db.close();
  }
}
