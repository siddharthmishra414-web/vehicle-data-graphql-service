import { createSchema } from 'graphql-yoga';
import type { VehicleMake } from '../domain/vehicle.js';
import type { VehicleRepository } from '../infrastructure/sqlite-repository.js';

export interface GraphQLContext {
  repository: VehicleRepository;
}

export const schema = createSchema({
  typeDefs: /* GraphQL */ `
    """A vehicle manufacturer and the vehicle categories associated with it."""
    type Make {
      """NHTSA-assigned make identifier."""
      makeId: ID!
      """Manufacturer name."""
      makeName: String!
      """Vehicle categories reported by NHTSA."""
      vehicleTypes: [VehicleType!]!
    }

    """A vehicle category for a manufacturer."""
    type VehicleType {
      """NHTSA-assigned category identifier."""
      typeId: ID!
      """Human-readable category name."""
      typeName: String!
    }

    type Query {
      """List stored makes in name order. Defaults to the first 100 records."""
      makes(limit: Int = 100, offset: Int = 0): [Make!]!
      """Return one make by its NHTSA identifier, or null if not found."""
      make(makeId: ID!): Make
      """Number of makes currently stored."""
      makeCount: Int!
    }
  `,
  resolvers: {
    Query: {
      makes: (_parent: unknown, args: { limit?: number; offset?: number }, context: GraphQLContext) => {
        const limit = Math.min(Math.max(args.limit ?? 100, 1), 500);
        const offset = Math.max(args.offset ?? 0, 0);
        return context.repository.getMakes(limit, offset);
      },
      make: (_parent: unknown, args: { makeId: string }, context: GraphQLContext): VehicleMake | null =>
        context.repository.getMake(args.makeId),
      makeCount: (_parent: unknown, _args: unknown, context: GraphQLContext) => context.repository.countMakes()
    }
  }
});
