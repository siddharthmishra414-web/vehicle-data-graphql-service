import { XMLParser, XMLValidator } from 'fast-xml-parser';
import type { VehicleMake, VehicleType } from './vehicle.js';

const parser = new XMLParser({
  ignoreAttributes: false,
  parseTagValue: false,
  trimValues: true
});

export class TransformationError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'TransformationError';
  }
}

function parseXml(xml: string): Record<string, unknown> {
  const validation = XMLValidator.validate(xml);
  if (validation !== true) {
    throw new TransformationError(`Invalid XML: ${validation.err.msg}`);
  }
  try {
    return parser.parse(xml) as Record<string, unknown>;
  } catch (error) {
    throw new TransformationError('Unable to parse XML response', { cause: error });
  }
}

function resultItems<T>(value: unknown): T[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value as T[] : [value as T];
}

function requiredString(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== 'string' || value.length === 0) {
    throw new TransformationError(`Missing or invalid XML field: ${key}`);
  }
  return value;
}

export function transformMakesXml(xml: string): Array<Pick<VehicleMake, 'makeId' | 'makeName'>> {
  const root = parseXml(xml).Response as Record<string, unknown> | undefined;
  const results = root?.Results as Record<string, unknown> | undefined;
  const rows = resultItems<Record<string, unknown>>(results?.AllVehicleMakes);
  return rows.map((row) => ({
    makeId: requiredString(row, 'Make_ID'),
    makeName: requiredString(row, 'Make_Name')
  }));
}

export function transformVehicleTypesXml(xml: string): VehicleType[] {
  const root = parseXml(xml).Response as Record<string, unknown> | undefined;
  const results = root?.Results as Record<string, unknown> | undefined;
  const rows = resultItems<Record<string, unknown>>(results?.VehicleTypesForMakeIds);
  return rows.map((row) => ({
    typeId: requiredString(row, 'VehicleTypeId'),
    typeName: requiredString(row, 'VehicleTypeName')
  }));
}

export function combineMakesAndTypes(
  makes: Array<Pick<VehicleMake, 'makeId' | 'makeName'>>,
  typesByMakeId: Map<string, VehicleType[]>
): VehicleMake[] {
  return makes.map(({ makeId, makeName }) => ({
    makeId,
    makeName,
    vehicleTypes: typesByMakeId.get(makeId) ?? []
  }));
}
