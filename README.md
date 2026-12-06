# Vehicle Data GraphQL Service

TypeScript service that downloads NHTSA vPIC XML data, transforms makes and vehicle types into JSON, stores the result in SQLite, and serves it from a single GraphQL endpoint.

## Requirements

- Node.js 20+ and npm, or Docker with Compose.

## Run locally

```sh
npm ci
cp .env.example .env
npm run build
npm run ingest
npm start
```

The service listens at `http://localhost:4000/graphql`. Run ingestion again whenever a refresh is needed. The update is committed to SQLite as one transaction, so a failed retrieval or transform leaves the previously stored snapshot intact.

To run with Docker:

```sh
docker compose up --build -d
docker compose exec vehicle-api node dist/ingest.js
```

The SQLite database is held in the persistent `vehicle-data` Compose volume. The ingestion command can also be run in a one-off container with `docker compose run --rm vehicle-api node dist/ingest.js`.

## Configuration

Copy `.env.example` to `.env`. Environment variables are validated at startup.

| Variable | Default | Description |
| --- | --- | --- |
| `NODE_ENV` | `development` | Environment: `development`, `test`, or `production`. |
| `PORT` | `4000` | HTTP port. |
| `LOG_LEVEL` | `info` | Pino log level. |
| `DATABASE_PATH` | `./data/vehicles.sqlite` | SQLite database file path (`:memory:` is supported for tests). |
| `VPIC_ALL_MAKES_URL` | NHTSA all makes XML URL | Source XML endpoint for makes. |
| `VPIC_VEHICLE_TYPES_URL` | NHTSA vehicle type URL template | Endpoint template containing `{makeId}`. |
| `INGEST_CONCURRENCY` | `8` | Maximum simultaneous per-make requests (1–64). |
| `HTTP_TIMEOUT_MS` | `15000` | Timeout for each upstream request. |
| `HTTP_RETRIES` | `2` | Retries after a failed upstream request (0–10). |

## Build and tests

```sh
npm run build
npm test
```

The transformer and ingestion tests use XML fixtures and mocked API calls; tests do not depend on the public NHTSA service.

## Data model

`makes` stores unique `make_id` and `make_name` values. `vehicle_types` stores type IDs and names, keyed to `makes` with a cascading foreign key. SQLite WAL mode is enabled. Reads query the normalized tables; ingestion atomically replaces the whole snapshot.

The unified JSON shape matches the provided example:

```json
[
  {
    "makeId": "440",
    "makeName": "Acura",
    "vehicleTypes": [
      { "typeId": "2", "typeName": "Passenger Car" }
    ]
  }
]
```

## GraphQL API

There is one GraphQL endpoint: `POST /graphql` (interactive GraphiQL is available in development).

```graphql
query {
  makeCount
  makes(limit: 20, offset: 0) {
    makeId
    makeName
    vehicleTypes {
      typeId
      typeName
    }
  }
}
```

`makes(limit: Int = 100, offset: Int = 0): [Make!]!` returns makes ordered by name; limit is clamped to 1–500 and offset cannot be negative. `make(makeId: ID!): Make` retrieves one make or null. `makeCount: Int!` returns the number of stored makes. GraphQL schema descriptions are included in the schema for introspection.

## Ingestion, errors, and logs

1. Fetch all makes XML.
2. Validate and parse XML; normalize singleton and repeated XML elements into arrays.
3. Fetch vehicle types per make with bounded concurrency, request timeouts, and retries.
4. Combine results into `{ makeId, makeName, vehicleTypes: [{ typeId, typeName }] }`.
5. Replace the SQLite snapshot in one transaction.

Any failed HTTP request, malformed XML, invalid required field, or persistence exception fails ingestion. No incomplete snapshot is written. Request failures and lifecycle/ingestion outcomes are logged as structured JSON through Pino; GraphQL/HTTP exceptions are handled by GraphQL Yoga. Configuration validation errors are explicit and stop process startup.

The GraphQL service does not initiate a network refresh on startup; ingestion is run separately so API availability and refresh cadence are independently managed. For production, schedule `npm run ingest` (or its container equivalent) and monitor nonzero exits.
