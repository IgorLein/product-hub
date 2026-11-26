# ProductHub Architecture

This document describes the architecture as it is implemented today. Commands, workflow rules and safety rules are in the root [`CLAUDE.md`](../CLAUDE.md) and are not repeated here.

**Status labels**
- **Current**: present in the code today. Sections 1–9 describe only current behaviour.
- **Limitation**: a known gap in the current code (§9.2).
- **Future**: a possible improvement that is not implemented or approved (§10 only).

Statements not verifiable from the code are marked *(assumption)*. All paths are relative to the repo root.

---

## 1. System overview

ProductHub is a backend for a product catalog with user-activity features: favorites, recently viewed products, recommendations, trending products, "also viewed" products and similar users.

It has two independent Node.js/TypeScript microservices in one Git repository. The repository has no frontend, API gateway, authentication, or user/identity service. Clients call each service directly.

Status: early stage. There are no tests, linter, containerization or CI.

## 2. Architecture diagram

```mermaid
flowchart LR
    client["HTTP client<br/>(no frontend or gateway in repo)"]

    subgraph catalog["catalog-service :3001"]
        catApi["Express API<br/>/api/products, /api/categories, /api/tags"]
        static["Static images<br/>/products/*"]
        seed["seed script<br/>npm run seed"]
        pg[("PostgreSQL<br/>categories, products,<br/>tags, product_tags")]
        disk[("Local disk<br/>public/products")]
    end

    subgraph activity["user-activity-service :3002"]
        actApi["Express API<br/>/api/favorites, /api/recently-viewed,<br/>/api/recommendations, /api/trending,<br/>/api/also-viewed, /api/users"]
        client2["clients/catalog.client.ts"]
        mongo[("MongoDB<br/>favorites, recentlyvieweds")]
    end

    client -- "HTTP/JSON" --> catApi
    client -- "HTTP GET" --> static
    client -- "HTTP/JSON" --> actApi
    catApi -- "Sequelize" --> pg
    catApi -- "fs write/unlink" --> disk
    static -- "express.static" --> disk
    seed -- "Sequelize (wipe + import)" --> pg
    actApi -- "Mongoose" --> mongo
    actApi --> client2
    client2 -- "HTTP GET /api/products<br/>(sync, one-way)" --> catApi
```

The Mongo collection names (`favorites`, `recentlyvieweds`) are Mongoose defaults derived from the model names *(assumption: not set explicitly)*.

## 3. Service boundaries

| Service | Owns | Does not own | Depends on |
|---|---|---|---|
| `catalog-service` | Categories, tags, products, the product↔tag relation, product image files, catalog seeding | Anything user-related | PostgreSQL, local disk |
| `user-activity-service` | Favorites, recently viewed records, and everything derived from them (recommendations, trending, also-viewed, similar users) | Product data: it stores only product IDs and fetches details from the catalog | MongoDB, `catalog-service` HTTP API |

No user/identity service exists. `userId` is a free-form string taken from the request path or query, and nothing checks it.

## 4. Technology stack

| | catalog-service | user-activity-service |
|---|---|---|
| Language | TypeScript (`strict`) | TypeScript (`strict`) |
| Module system | **ESM**: `"type": "module"`, NodeNext; relative imports end in `.js` | **CommonJS**: Node16; relative imports have no extension |
| Target | ES2022 | ES2020 |
| HTTP framework | Express 5, cors, multer 2 | Express 5, cors |
| Data access | Sequelize 6 + `pg` (PostgreSQL) | Mongoose 9 (MongoDB) |
| Outbound HTTP | — | global `fetch` |
| Dev runner | `tsx watch` | `ts-node-dev --transpile-only` |
| Default port | 3001 | 3002 |
| Env vars (names only) | `DATABASE_URL`, `PORT` | `MONGO_URI`, `CATALOG_SERVICE_URL`, `PORT` |

Config lives in each service's `src/config/env.ts`, which throws at startup if a required variable is missing.

## 5. Data ownership and models

Each service has its own database, and neither service touches the other's. The only shared value is the product ID.

### 5.1 PostgreSQL (catalog-service)

Defined in `catalog-service/src/models/*.model.ts`. Associations are set up in `catalog-service/src/models/index.ts#initModels()`.

```mermaid
erDiagram
    categories ||--o{ products : "categoryId (NOT NULL)"
    products ||--o{ product_tags : "productId (ON DELETE CASCADE)"
    tags ||--o{ product_tags : "tagId (ON DELETE CASCADE)"

    categories {
        int id PK
        string key UK
        string name UK
        datetime createdAt
        datetime updatedAt
    }
    products {
        int id PK
        string name "indexed"
        text description
        decimal price "DECIMAL(10,2)"
        string imageFileName
        string imageUrl "host-relative, /products/<file>"
        int categoryId FK "indexed"
        datetime createdAt
        datetime updatedAt
    }
    product_tags {
        int id PK
        int productId FK "UNIQUE with tagId"
        int tagId FK
        datetime createdAt
        datetime updatedAt
    }
    tags {
        int id PK
        string key UK
        string name UK
        datetime createdAt
        datetime updatedAt
    }
```

- `sequelize.sync()` creates the schema at startup (`catalog-service/src/server.ts`). There are no migrations, so `sync()` doesn't alter existing tables when a model changes.
- `products.categoryId` has no explicit `ON DELETE` rule, so deleting a category that still has products behaves however Sequelize's default dictates *(assumption: not exercised)*.
- `categories.key` and `tags.key` are the stable identifiers used for filtering. Numeric IDs change whenever the catalog is re-seeded (§7.5).

### 5.2 MongoDB (user-activity-service)

| Model | File | Shape | Indexes |
|---|---|---|---|
| `Favorite` | `user-activity-service/src/models/favorite.model.ts` | One document per user: `{ userId: String, favorites: [Number], createdAt, updatedAt }` | `userId` unique. No index on `favorites` |
| `RecentlyViewed` | `user-activity-service/src/models/recentlyViewed.model.ts` | One document per (user, product): `{ userId: String, productId: Number, viewedAt: Date, createdAt, updatedAt }` | unique `(userId, productId)`; `(userId, viewedAt desc)`; `(viewedAt desc)`; `userId`; `productId` |

Recording a view upserts the `(userId, productId)` document and overwrites `viewedAt`, so only the latest view per user and product is kept. This is intentional (§9.1).

### 5.3 Cross-service reference

`productId` in MongoDB (in `Favorite.favorites[]` and `RecentlyViewed.productId`) is the integer `products.id` from PostgreSQL.

- Nothing checks the ID against the catalog when it's written.
- Deleting or re-seeding a product in the catalog isn't passed on to user-activity.
- Read paths that enrich data skip IDs the catalog doesn't return. `GET /api/favorites` returns the raw stored IDs.

## 6. API contracts

### 6.1 Conventions

| | catalog-service | user-activity-service |
|---|---|---|
| Base path | `/api` (+ `/health`, `/products/*` static) | `/api` (+ `/health`) |
| `/health` | `{status:'ok', service}`, with no dependency check | same |
| List envelope | `{ items, pagination: { totalItems, totalPages, page, limit, hasNextPage, hasPreviousPage } }` from `catalog-service/src/utils/pagination.ts`. `page` defaults to 1; `limit` defaults to 10, max 50 | Not used, except that recommendations return the catalog's envelope unchanged |
| Error body | `{ message }` | `{ error }` |
| Unknown route | 404 `{ message: 'Route not found' }` | 404 `{ error: 'Not Found' }` |
| Unhandled error | `err.status \|\| 500` | `err.status \|\| 500` |

There's no authentication, and CORS is open (`cors()` with defaults) in both services.

### 6.2 catalog-service endpoints

Routes are in `catalog-service/src/routes/`.

| Method | Path | Purpose / key inputs |
|---|---|---|
| GET | `/api/products` | Paginated list. Filters: `ids`, `excludeIds` (numbers), `categories`, `tags` (keys). Each filter accepts a comma-separated list or repeated params (`catalog-service/src/utils/query.ts`) |
| GET | `/api/products/:id` | One product with category and tags. 404 if missing |
| GET | `/api/products/:id/tags` | The product's tags. Returns `[]` if the product doesn't exist |
| POST | `/api/products` | `multipart/form-data`: `image` (required, ≤2 MB), `name`, `description`, `price`, `categoryId`, `tagIds` |
| POST | `/api/products/with-tags` | Same fields, but `tagKeys` instead of `tagIds`. Fails if any key is unknown |
| DELETE | `/api/products/:id` | Deletes the product and its tag links, then the image file. 204 |
| GET | `/api/categories` | Paginated list |
| GET | `/api/categories/:categoryKey/tags` | Distinct tags used by products in that category |
| POST | `/api/categories` | JSON `{ key, name }`. 201 |
| PUT | `/api/categories/:id` | JSON `{ key?, name? }`. 404 if missing |
| DELETE | `/api/categories/:id` | 204, even if the category doesn't exist |
| GET | `/api/tags` | Paginated list |
| POST / PUT / DELETE | `/api/tags[/:id]` | Same pattern as categories |

There's no endpoint to update a product, and none to fetch a single category or tag by ID.

Product DTO (`catalog-service/src/mappers/product.mapper.ts`):
`{ id, name, description, price, imageUrl, category: {id,key,name} | null, tags: [{id,key,name}] }`.
`imageFileName` and timestamps aren't exposed. `price` is declared as `number`, but PostgreSQL `DECIMAL` usually comes back from `pg` as a string *(assumption: not exercised)*.

### 6.3 user-activity-service endpoints

Routes are in `user-activity-service/src/routes/`.

| Method | Path | Purpose / key inputs | Response |
|---|---|---|---|
| POST | `/api/favorites/:userId` or `/api/favorites?userId=` | Body `{ productId }`. Adds the ID with `$addToSet`, creating the document if needed | 201 `{message}` |
| GET | `/api/favorites/:userId` or `?userId=` | The user's favorites | `{ favorites: number[] }` or `null` |
| DELETE | `/api/favorites/:userId` or `?userId=` | Body `{ productId }`. Removes it with `$pull` | 200 `{message}` |
| POST | `/api/recently-viewed/:userId` | Body `{ productId }`. Upserts the record and sets `viewedAt = now` | 201 `{message}` |
| GET | `/api/recently-viewed/:userId` | The latest 10 views | `[{ productId, viewedAt }]` |
| DELETE | `/api/recently-viewed/:userId` | Body `{ productId }` | 200 `{message}` |
| GET | `/api/recommendations/:userId` | Products related to the user's favorites and recent views (§7.3) | The catalog's paginated envelope |
| GET | `/api/trending?days=7&limit=10` | Products with the most distinct users whose latest view falls within the last `days` | `[ProductDto & { uniqueUsers }]` |
| GET | `/api/also-viewed/:productId?limit=10` | Products viewed by users who also viewed `productId` | `[ProductDto & { uniqueUsers }]` |
| GET | `/api/users/:userId/similar-users?limit=10` | Users ranked by number of shared favorites | `[{ userId, commonFavorites }]` |

`POST /api/recently-viewed` and `GET /api/recently-viewed` are also registered without `:userId`. Their controller only reads the path parameter, so these routes don't work (§9.2).

### 6.4 Internal contract: user-activity → catalog

`user-activity-service/src/clients/catalog.client.ts` is the only place one service calls another. It makes two calls, both to `GET {CATALOG_SERVICE_URL}/api/products`:

| Client function | Query | Used by |
|---|---|---|
| `fetchProductsByIds(ids)` | `?ids=1,2,3` (no `page`/`limit`) | trending, also-viewed, recommendations |
| `fetchFilteredProducts(categories, tags, excludeIds)` | `?categories=a,b&tags=x,y&excludeIds=1,2` (each only if non-empty) | recommendations |

- The response type is `PaginatedResponse<ProductDto>` from `user-activity-service/src/types/product.ts`. It's a hand-maintained copy of catalog's DTO and pagination types, with no shared package or schema.
- Any non-2xx response throws a plain `Error`, which the caller's error handling turns into a 500. There's no timeout, retry, cache, auth header or correlation ID.
- Catalog filter semantics this contract relies on (`catalog-service/src/services/product.service.ts`):
  - `ids` and `excludeIds` are combined.
  - `categories` and `tags` are required joins, so a product must match at least one category **and** at least one tag.
  - When `tags` is set, each returned product's `tags` array contains only the matching tags.

## 7. Main data flows

### 7.1 Recording activity (user-activity only)

```mermaid
sequenceDiagram
    participant C as Client
    participant UA as user-activity-service
    participant M as MongoDB
    C->>UA: POST /api/recently-viewed/:userId {productId}
    UA->>M: updateOne({userId, productId}, $set viewedAt=now, upsert)
    UA-->>C: 201
    C->>UA: POST /api/favorites/:userId {productId}
    UA->>M: findOneAndUpdate({userId}, $addToSet favorites, upsert)
    UA-->>C: 201
```

Neither write contacts the catalog, so the product ID isn't checked.

### 7.2 Trending and also-viewed (aggregate, then enrich)

```mermaid
sequenceDiagram
    participant C as Client
    participant UA as user-activity-service
    participant M as MongoDB
    participant CS as catalog-service
    C->>UA: GET /api/trending?days&limit  (or /api/also-viewed/:productId?limit)
    UA->>M: aggregate RecentlyViewed → [{productId, uniqueUsers}] sorted, $limit
    alt no results
        UA-->>C: []
    else
        UA->>CS: GET /api/products?ids=...
        CS-->>UA: {items (≤10 by default), pagination}
        UA->>UA: merge by id in aggregation order, drop ids not returned
        UA-->>C: [ProductDto + uniqueUsers]
    end
```

- **Trending** (`user-activity-service/src/services/trending.service.ts`): matches `viewedAt >= now - days`, then groups by `productId`.
- **Also-viewed** (`user-activity-service/src/services/alsoViewed.service.ts`): finds the users who viewed the product, `$lookup`s their other views, then groups by `productId`.
- **Similar users** (`user-activity-service/src/services/similarUsers.service.ts`): unwinds the user's favorites and `$lookup`s other users' `Favorite` documents that contain each ID. It works entirely in MongoDB and never calls the catalog.

### 7.3 Recommendations

```mermaid
sequenceDiagram
    participant C as Client
    participant UA as user-activity-service
    participant M as MongoDB
    participant CS as catalog-service
    C->>UA: GET /api/recommendations/:userId
    UA->>M: Favorite.findOne({userId})
    UA->>M: RecentlyViewed.find({userId}) latest 10
    UA->>UA: baseIds = unique(favorites ∪ recent productIds)
    UA->>CS: GET /api/products?ids=baseIds
    CS-->>UA: base products (first page)
    UA->>UA: collect category keys and tag keys
    UA->>CS: GET /api/products?categories&tags&excludeIds=baseIds
    CS-->>UA: {items, pagination}
    UA-->>C: catalog response unchanged
```

Source: `user-activity-service/src/services/recommendation.service.ts`. The two MongoDB reads run one after the other. There's no ranking or scoring beyond the catalog's `id ASC` ordering.

### 7.4 Product creation with image (catalog only)

1. `upload.single('image')` (multer, in-memory, 2 MB limit) parses the multipart request (`catalog-service/src/middlewares/upload.ts`).
2. The controller writes the file to `public/products/<uuid><ext>` **before** the database write (`catalog-service/src/services/productFile.service.ts`).
3. One transaction inserts the product and its tag links (`tagIds`, or `tagKeys` resolved through `Tag.findAll`), then reloads the product with its category and tags.
4. The response is the product DTO with `imageUrl = /products/<file>`. `app.ts` serves that path statically.

Deleting a product runs a transaction that removes its `product_tags` rows and the product, then unlinks the image file (a failed unlink is only logged).

### 7.5 Seeding

`npm run seed` runs `catalog-service/src/seed/seed.ts`:
1. It parses and validates `seed-data/catalog.json`: shape, category and tag key references, and that each image file exists in `public/products`.
2. It runs `sync()` and then one transaction that deletes **all** rows from `product_tags`, `products`, `categories` and `tags`.
3. It bulk-inserts categories, tags, products and links, matching them up by key.

Auto-increment sequences aren't reset, so product IDs change on every re-seed and the IDs already stored in MongoDB stop pointing at the right products.

## 8. Architectural patterns in use

| Pattern | Where |
|---|---|
| Database per service, with a different database type for each (PostgreSQL / MongoDB) | §5 |
| Layering: `routes → controllers → services → models` | Both services |
| DTO mappers (models are never returned directly) | `catalog-service/src/mappers/` |
| API composition: a local query, then enrichment from the other service | `user-activity-service/src/services/{trending,alsoViewed,recommendation}.service.ts` |
| A single remote-client module for outbound HTTP | `user-activity-service/src/clients/catalog.client.ts` |
| Central 404 and error middleware | `*/src/middlewares/{notFoundHandler,errorHandler}.ts` |
| Startup fails fast on missing env vars | `*/src/config/env.ts` |
| Transactional multi-table writes | `catalog-service/src/services/product.service.ts`, `seed/importers/catalog.importer.ts` |
| Collaborative filtering with MongoDB aggregation pipelines and self-`$lookup` | also-viewed, similar users |
| Offset pagination with a shared envelope | `catalog-service/src/utils/pagination.ts` |

## 9. Decisions and current limitations

### 9.1 Architectural decisions

**Stated as intentional**
- `RecentlyViewed` keeps only the latest view per user and product, with no view history (recorded in `CLAUDE.md`). As a result:
  - "trending" counts users whose *latest* view falls inside the window.
  - view counts and repeat visits aren't recorded.

**Evident from the code, with no recorded rationale**
- Separate service boundaries with private databases, one PostgreSQL and one MongoDB.
- Synchronous REST is the only way the services talk. There's no message broker or events.
- The integer `products.id` is the shared cross-service key.
- Product images are stored on the catalog's local disk and served by the catalog.
- The schema is managed with `sequelize.sync()` instead of migrations.
- The catalog's database connection always requires SSL and doesn't verify certificates (`catalog-service/src/config/db.ts`).

### 9.2 Current limitations

| Area | Limitation | Reference |
|---|---|---|
| Inter-service | `fetchProductsByIds` sends no `limit`, so only the first 10 products come back. Trending and also-viewed with `limit > 10` lose items silently, and recommendations use at most 10 base products | `user-activity-service/src/clients/catalog.client.ts:6`, `catalog-service/src/utils/pagination.ts:22` |
| Inter-service | No timeout, retry or fallback. A catalog outage causes a 500 on every enrichment endpoint | `user-activity-service/src/clients/catalog.client.ts` |
| Inter-service | DTO contract is copied by hand. Drift between the services isn't detected | `user-activity-service/src/types/product.ts` |
| Recommendations | With no activity, `ids` is empty and the catalog ignores the filter, so arbitrary products are returned | `user-activity-service/src/services/recommendation.service.ts:15` |
| Recommendations | Category AND tag matching. The result is page 1 of the catalog, and it can't be paged or limited | `catalog-service/src/services/product.service.ts:45-66` |
| Data integrity | Product IDs aren't checked on write. Deletes and re-seeds aren't passed on | §5.3, §7.5 |
| Data integrity | The image is written before validation and the transaction, so a failed create leaves an orphan file | `catalog-service/src/controllers/product.controller.ts:61` |
| Security | No authentication or authorization. Any caller can read or change any user's data and the catalog | all routes |
| Security | Uploads aren't checked for type, the extension comes from the client, and files are served publicly (stored XSS risk) | `catalog-service/src/services/productFile.service.ts:14` |
| Performance | `$lookup` on `Favorite.favorites` has no index, and the also-viewed self-join is unbounded | `user-activity-service/src/models/favorite.model.ts`, `user-activity-service/src/services/alsoViewed.service.ts` |
| Performance | Each user's favorites are one array that grows without limit | `user-activity-service/src/models/favorite.model.ts` |
| Scalability | Images on local disk prevent running more than one catalog instance | `catalog-service/src/services/productFile.service.ts` |
| API consistency | Different error body shapes. Unknown tag keys, a missing product on delete, unique violations, invalid `productId` and negative `limit` all return 500. Deleting a nonexistent category or tag returns 204 | §6.1, both `services/` dirs |
| API consistency | `POST`/`GET /api/recently-viewed` without `:userId` are registered but don't work | `user-activity-service/src/routes/recentlyViewed.routes.ts:6,8` |
| Operations | No tests, migrations, containers or CI. `/health` doesn't check dependencies | — |

## 10. Possible future improvements

> **Not implemented and not approved.** These are listed only for planning. Per `CLAUDE.md`, any of them that adds infrastructure, dependencies, new patterns or breaking API changes needs approval first.

| Addresses | Idea |
|---|---|
| 10-item truncation | Pass `limit` from the client and split large ID lists into batches, or add a catalog batch-lookup endpoint |
| Catalog outage | Add a fetch timeout (`AbortSignal.timeout`) and map upstream failures to 502/503 |
| Contract drift | Write an OpenAPI spec for the catalog, or share a contract types package |
| Cold start | Fall back explicitly to trending when the user has no activity |
| Security | Add authentication and per-user authorization, and allowlist upload MIME types and extensions |
| Data integrity | Publish product-deleted events, or check IDs on write. Keep IDs stable across re-seeds |
| Schema management | Replace `sync()` with versioned migrations |
| Scalability | Move images to object storage, and index `Favorite.favorites` |
| Consistency | Standardize error bodies and 4xx mapping across both services |

## 11. Keeping this document current

Reflects the source as of commit `50d0d16` (no source changes through `407ef63`). Update it when routes, models, the catalog client (`user-activity-service/src/clients/catalog.client.ts`), or the product DTO change.
