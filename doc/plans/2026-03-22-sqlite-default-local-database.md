# SQLite Default Local Database Plan

Status: Proposed
Date: 2026-03-22
Audience: Product, engineering, CLI/runtime maintainers

## 1. Purpose

Define a practical path for adding SQLite as the default local database option for Paperclip, while preserving PostgreSQL as the production database and avoiding a high-risk rewrite of the current V1 contract.

This document is a plan, not a committed implementation change.

## 2. Problem

Today, local zero-config startup depends on embedded PostgreSQL when `DATABASE_URL` is unset.

That gives us PostgreSQL compatibility, but it also introduces avoidable local-runtime failure modes:

- platform-specific startup failures
- permission/elevation issues on Windows
- larger binary/runtime footprint than a file-based local database
- more moving parts for the first-run experience

For the default solo local path, these costs are high relative to the needs of V1.

## 3. Goal

Make Paperclip start locally with a simpler default database path:

- default local mode uses SQLite with no external service
- production and hosted deployments continue to use PostgreSQL
- the CLI and server make the database choice explicit and predictable
- existing Postgres-backed users have a clear migration and compatibility story

## 4. Non-Goals

This plan does not propose:

- replacing PostgreSQL as the primary production database
- supporting every advanced Postgres feature on SQLite on day one
- maintaining a permanently identical capability matrix across both engines
- rewriting the entire data layer before shipping incremental value

## 5. Recommendation

Adopt a dual-database strategy:

1. SQLite becomes the default local database for `local_trusted` and first-run developer workflows.
2. PostgreSQL remains the canonical production and hosted database.
3. Authenticated/public deployments continue to require PostgreSQL in the initial rollout.
4. The runtime chooses the database engine explicitly through config, not by inference alone.

Recommended default behavior:

- `pnpm dev`
  - local config absent: start with SQLite
- `pnpm paperclipai run`
  - first-run default: SQLite
- `DATABASE_URL` set
  - always use PostgreSQL
- authenticated/public mode
  - PostgreSQL only, at least in the first SQLite rollout

## 6. Why SQLite Is A Good Default

SQLite is a better default for the first five minutes of local usage:

- no background database process
- no port management
- no administrator/root restrictions
- simple persistence model
- easier backup, reset, and worktree isolation

This aligns with repo goals around local-first setup and low-friction onboarding.

## 7. Why PostgreSQL Still Stays

PostgreSQL still fits the multi-user and hosted path better:

- stronger concurrency model
- existing schema and migration flow already target it
- fewer surprises for hosted/authenticated deployments
- better fit for future cloud and operational scaling

So the right move is not "SQLite everywhere". The right move is "SQLite by default locally, PostgreSQL where its strengths matter."

## 8. Proposed Runtime Model

Introduce an explicit database engine setting in config:

```json
{
  "database": {
    "engine": "sqlite",
    "mode": "local",
    "sqliteFile": "~/.paperclip/instances/default/db/paperclip.sqlite"
  }
}
```

Illustrative expanded model:

- `database.engine = sqlite | postgres`
- `database.mode = local | external`
- `database.connectionString` for Postgres
- `database.sqliteFile` for SQLite

Behavior:

- if `DATABASE_URL` is set, engine becomes `postgres`
- if config explicitly selects `postgres`, use PostgreSQL
- otherwise default to `sqlite` for local installs

## 9. Recommended Rollout Phases

## Phase 1: Add SQLite as an optional engine

Deliverables:

- add SQLite DB client/runtime path
- add config support for `database.engine`
- add a local SQLite file path convention under instance storage
- add CLI/configure support to switch engines
- keep embedded PostgreSQL working for compatibility

Success criteria:

- a developer can explicitly opt into SQLite locally
- existing PostgreSQL users are unaffected

## Phase 2: Make SQLite the default for new local installs

Deliverables:

- `pnpm dev` and `paperclipai run` default to SQLite when no DB is configured
- onboarding copy updated to explain local SQLite vs external PostgreSQL
- docs updated for backup/reset/inspection flows

Success criteria:

- new local startup no longer depends on embedded PostgreSQL
- Windows/admin-shell friction no longer blocks the default path

## Phase 3: Add migration/import tooling from local Postgres to SQLite

Deliverables:

- export/import or logical copy tool
- `paperclipai db:migrate-local-engine` or similar guided command
- compatibility warnings for unsupported constructs

Success criteria:

- existing local users can switch without manual SQL surgery

## Phase 4: Decide authenticated/private support on SQLite

This should be a separate decision after observing real usage.

Possible policy:

- `local_trusted`: SQLite allowed and default
- `authenticated/private`: optional, behind explicit acknowledgement
- `authenticated/public`: PostgreSQL required

## 10. Data Layer Strategy

The highest-risk part of this plan is not the runtime switch. It is dialect compatibility.

Current code assumes PostgreSQL in several areas:

- Drizzle Postgres client
- PostgreSQL-specific schema/migration behavior
- SQL assumptions around enums, JSONB, timestamps, and text search semantics

Recommended strategy:

1. Add a database adapter boundary in `packages/db`.
2. Separate engine-agnostic application contracts from engine-specific schema/client code.
3. Avoid trying to share one raw migration history across PostgreSQL and SQLite.
4. Maintain separate migration tracks per engine if needed.

This is less elegant than one unified path, but much safer.

## 11. Schema Compatibility Expectations

Expected friction points moving from PostgreSQL to SQLite:

- enums
- JSONB behavior
- strict timestamp semantics
- `RETURNING` and conflict-resolution differences
- foreign-key enforcement behavior
- concurrent write behavior
- index strategy differences

Recommended policy:

- keep the domain model aligned
- allow engine-specific physical schema details
- document any behavior that remains PostgreSQL-only

## 12. Migration Strategy

Do not try to make current PostgreSQL SQL migrations run unchanged on SQLite.

Recommended approach:

- keep PostgreSQL migrations as-is
- create a SQLite schema/migration path alongside them
- use Drizzle in a way that permits separate engine outputs
- add one engine-aware migration status command

That gives us operational clarity:

- SQLite local instances use SQLite migrations
- PostgreSQL deployments use PostgreSQL migrations

## 13. Operational UX

The UX contract should become:

### Local default

```sh
pnpm dev
```

Starts with SQLite at:

- `~/.paperclip/instances/default/db/paperclip.sqlite`

Reset:

```sh
rm ~/.paperclip/instances/default/db/paperclip.sqlite
```

### Production / external database

```sh
DATABASE_URL=postgres://... pnpm dev
```

Starts with PostgreSQL and uses the existing connection-driven flow.

## 14. Risks

## Product risk

Supporting two engines can increase cognitive load and documentation complexity.

Mitigation:

- SQLite default only for local path
- PostgreSQL remains the documented production path

## Engineering risk

Dialect divergence can create subtle bugs.

Mitigation:

- define a strict support matrix
- add engine-specific tests
- keep authenticated/public on PostgreSQL first

## Maintenance risk

Two migration systems cost more than one.

Mitigation:

- keep SQLite scope intentionally narrow at first
- do not promise full parity before the architecture supports it

## 15. Decision Summary

Recommended decision:

1. Approve SQLite as the default local database direction.
2. Implement it as an additive engine, not a replacement for PostgreSQL.
3. Keep PostgreSQL as the required engine for hosted/public deployments in the first rollout.
4. Gate any broader SQLite support on observed local usage and test coverage.

## 16. Concrete Next Steps

1. Audit `packages/db`, `server`, and `cli` for PostgreSQL-only assumptions.
2. Write a database-engine support matrix doc for `local_trusted`, `authenticated/private`, and `authenticated/public`.
3. Design the config shape for `database.engine`.
4. Prototype SQLite schema boot + migration status in `packages/db`.
5. Add a developer-only proof-of-concept path before changing the default.

## 17. Relationship To Existing Docs

If this plan is accepted, follow-up updates should touch:

- `doc/DATABASE.md`
- `doc/DEVELOPING.md`
- `doc/SPEC-implementation.md`
- CLI/onboarding docs

Until then, the current documented default remains embedded PostgreSQL.
