import { describe, expect, it } from 'vitest';
import { combineMakesAndTypes, transformMakesXml, transformVehicleTypesXml } from '../src/domain/transformer.js';

describe('XML transformations', () => {
  it('transforms multiple makes and decodes XML entities', () => {
    const xml = '<Response><Results><AllVehicleMakes><Make_ID>1</Make_ID><Make_Name>A &amp; B</Make_Name></AllVehicleMakes><AllVehicleMakes><Make_ID>2</Make_ID><Make_Name>C</Make_Name></AllVehicleMakes></Results></Response>';
    expect(transformMakesXml(xml)).toEqual([
      { makeId: '1', makeName: 'A & B' },
      { makeId: '2', makeName: 'C' }
    ]);
  });

  it('handles a single vehicle type as well as an empty result', () => {
    const single = '<Response><Results><VehicleTypesForMakeIds><VehicleTypeId>2</VehicleTypeId><VehicleTypeName>Passenger Car</VehicleTypeName></VehicleTypesForMakeIds></Results></Response>';
    expect(transformVehicleTypesXml(single)).toEqual([{ typeId: '2', typeName: 'Passenger Car' }]);
    expect(transformVehicleTypesXml('<Response><Results/></Response>')).toEqual([]);
  });

  it('rejects malformed or incomplete XML rather than returning partial records', () => {
    expect(() => transformMakesXml('<Response><Results>')).toThrow(/Invalid XML/);
    expect(() => transformMakesXml('<Response><Results><AllVehicleMakes><Make_ID>1</Make_ID></AllVehicleMakes></Results></Response>')).toThrow(/Make_Name/);
  });

  it('combines vehicle types with makes and supplies an empty list when none exist', () => {
    expect(combineMakesAndTypes(
      [{ makeId: '1', makeName: 'A' }, { makeId: '2', makeName: 'B' }],
      new Map([['1', [{ typeId: '7', typeName: 'MPV' }]]])
    )).toEqual([
      { makeId: '1', makeName: 'A', vehicleTypes: [{ typeId: '7', typeName: 'MPV' }] },
      { makeId: '2', makeName: 'B', vehicleTypes: [] }
    ]);
  });
});
