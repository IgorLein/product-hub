# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Purpose

ProductHub is an educational e-commerce pet project designed to explore
modern software architecture, distributed systems, and AI-assisted development.

The project prioritizes:

- Practical exploration of architectural patterns and trade-offs.
- Incremental development of a distributed system.
- Reliability, scalability, and maintainability.
- Hands-on experience with modern backend and infrastructure technologies.
- Agentic engineering and AI-assisted development.

Architectural complexity should be introduced incrementally and justified
by either functional requirements or explicit learning objectives.
Avoid overengineering.

## Repository layout

Monorepo with two independent Node/TypeScript microservices. There is no root `package.json` or workspace, so run every npm command inside a service directory.

- `catalog-service/`: categories, tags, products and product images. PostgreSQL via Sequelize. Port 3001.
- `user-activity-service/`: per-user favorites and recently-viewed records, plus derived features (recommendations, trending, also-viewed, similar users). MongoDB via Mongoose. Port 3002.

No tests, linter, Docker or CI are set up yet.

## Project Documentation

- [Architecture reference](docs/architecture.md): service boundaries, data models, API contracts, data flows, decisions and known limitations.

Read it before working on architectural changes, service boundaries, database ownership, or inter-service communication.

## Commands

```bash
# catalog-service
cd catalog-service
npm run dev     # tsx watch src/server.ts
npm run build   # tsc -p tsconfig.json -> dist/
npm start       # node dist/server.js
npm run seed    # WIPES all catalog tables, then imports seed-data/catalog.json

# user-activity-service
cd user-activity-service
npm run dev     # ts-node-dev --respawn --transpile-only src/server.ts
npm run build   # tsc -> dist/
npm start
```

`npx --no-install tsc --noEmit` in either service is the only static check available. ts-node-dev runs with `--transpile-only`, so type errors don't show up in dev.

Required env vars (loaded with dotenv from each service's `.env`; startup fails if one is missing):
- catalog: `DATABASE_URL`
- user-activity: `MONGO_URI`, `CATALOG_SERVICE_URL`
- both: optional `PORT`

## The two services use different module systems

- **catalog-service is ESM** (`"type": "module"`, NodeNext). Relative imports **must** end in `.js` (`import x from './foo.js'`).
- **user-activity-service is CommonJS** (Node16, no `"type"`). Relative imports have **no** extension.

Don't copy import lines between the services without adjusting them.

## Architecture

Both services follow the same layering: `routes/` → `controllers/` (parse and validate the request) → `services/` (business logic and DB access) → `models/`. Everything is mounted under `/api` in `app.ts`, and `/health` is a static response. Each service has a `notFoundHandler` and an `errorHandler` that uses `err.status || 500`. Express 5 forwards rejected promises from async handlers to the error handler, so handlers without try/catch still reach it.

Error body shapes differ: catalog returns `{ message }` and user-activity returns `{ error }`.

### catalog-service
- `models/index.ts#initModels()` wires all associations. It must run before any query (`server.ts` and `seed/seed.ts` call it). Model relations:
  - Category 1→N Product, through `categoryId` (required).
  - Product N↔M Tag, through `ProductTag` (`product_tags`).
- There are no migrations. The schema comes from `sequelize.sync()` at startup, so changing a model doesn't alter existing tables.
- `config/db.ts` always connects with SSL (`require: true`).
- Services return DTOs through `mappers/`. List endpoints return `{ items, pagination }`, built by `utils/pagination.ts` (default `limit` 10, maximum 50).
- `GET /api/products` filters (`utils/query.ts`) accept a comma-separated list or repeated params: `ids`, `excludeIds`, `categories` (keys), `tags` (keys). Category and tag filters are required includes, so they combine with AND, and a filtered product's `tags` array contains only the matching tags.
- Product creation is `multipart/form-data`: multer memory storage, field `image`, 2 MB limit (`middlewares/upload.ts`). `services/productFile.service.ts` writes the file to `public/products/<uuid><ext>`. `app.ts` serves that folder statically at `/products/*`. `imageUrl` is a host-relative path.
- Re-seeding recreates rows with new auto-increment IDs, which breaks product IDs already stored in user-activity's MongoDB.

### user-activity-service
- Models:
  - `Favorite`: one doc per user, `{ userId (unique), favorites: [Number] }`.
  - `RecentlyViewed`: one doc per (userId, productId), unique, and `viewedAt` is overwritten on each view. Keeping only the latest view, with no view history, is intentional.
- `userId` is a free-form string. There is no auth or user service.
- Analytics are Mongo aggregation pipelines with self-`$lookup`:
  - trending and also-viewed run over `RecentlyViewed`.
  - similar users runs over `Favorite`.
- **Service-to-service communication**: `clients/catalog.client.ts` is the only cross-service link. It makes plain `fetch` calls to catalog's `GET /api/products` (by `ids`, or by `categories`/`tags`/`excludeIds`), with no timeout or retry. Services first compute product IDs from Mongo, then enrich them with catalog data, dropping IDs the catalog no longer returns.
- `types/product.ts` is a hand-maintained copy of catalog's `ProductDto` / `PaginatedResponse`. Update it whenever the catalog product DTO changes.
- Catalog pagination applies to these calls: `fetchProductsByIds` sends no `limit`, so the catalog returns at most 10 products per call.
- Product IDs stored in Mongo aren't validated against the catalog, and deleting a product in the catalog isn't propagated to user-activity.

## Development Workflow

- Inspect the existing implementation before making changes.
- For non-trivial features or architectural changes, propose an implementation plan and wait for approval before modifying source code.
- Prefer small, focused changes.
- Do not perform unrelated refactoring.
- Clearly communicate assumptions, risks, and architectural trade-offs.

## Architectural Principles

- Each microservice owns its database and domain logic.
- Never access another microservice's database directly.
- Use explicit API contracts for inter-service communication.
- Keep controllers thin and business logic in the service layer.
- Prefer simple solutions over unnecessary architectural complexity.
- Do not introduce new infrastructure, dependencies, architectural patterns, or breaking API changes without approval.
- Preserve intentional domain decisions, including the fact that RecentlyViewed stores the latest view per user/product rather than a complete view history.

## Code Quality

- Follow existing project conventions.
- Prefer explicit TypeScript types and avoid unnecessary use of `any`.
- Validate external inputs and handle errors appropriately.
- Preserve backward compatibility unless explicitly instructed otherwise.
- Consider performance, failure scenarios, and edge cases.

## Safety Rules

- Do not read, expose, or modify secrets or `.env` files without explicit permission.
- Never run database seeds, destructive database operations, or migrations against remote databases without explicit approval.
- Do not commit, push, force-push, or perform destructive Git operations without explicit approval.
- Do not access external services or production resources without permission.

## Definition of Done

- Run the relevant TypeScript checks and builds when applicable.
- Run relevant tests when available.
- Review the resulting diff for unintended changes.
- Report modified files, verification results, known limitations, and remaining risks.
- Never claim that a check passed if it was not executed.

## Agent Delegation

- Delegate code review tasks to the `code-reviewer` subagent.
- Use the `code-reviewer` subagent after implementing
  non-trivial features or bug fixes.
- Do not perform comprehensive code reviews in the main
  agent context when the specialized reviewer is available.
- Evaluate the subagent's findings before presenting them
  to the user or implementing fixes.
- Do not automatically implement fixes suggested by a
  reviewer without user approval
