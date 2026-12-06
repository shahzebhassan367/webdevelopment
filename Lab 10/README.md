# Lab 10: Cloud PostgreSQL with TypeORM (Kaarigar Store API)

**Shahzeb Hussain** · Roll No. 241891 · Full Stack Web Development

This is my Lab 9 NestJS API, with the same request flow: middleware, guard, interceptor, pipes + DTOs and the exception filter.
The in-memory data is replaced by a **PostgreSQL** database, accessed through **TypeORM**.

## Setup

1. Create a free PostgreSQL database at **Neon** (neon.tech) or **Supabase** (supabase.com), then copy its connection string.
2. Copy `.env.example` to `.env` and paste the connection string:
   ```
   DATABASE_URL=postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require
   ```
3. Run:
   ```bash
   npm install
   npm start        # builds, connects, creates the tables, seeds the catalogue -> http://localhost:3010/api
   npm test         # 9 end-to-end tests on a real PostgreSQL (see "Tests")
   ```

On the first start, TypeORM creates the tables (`DB_SYNC=true`). If the database is empty, the Lab 3 catalogue (8 products and 4 reviews) is inserted.
A local PostgreSQL works too. SSL is switched on automatically for every host except `localhost`.
`GET /api` shows that the database is connected and which PostgreSQL version it runs.

## Tables (`src/database/entities.ts`)

```
products 1 ──< reviews          ON DELETE CASCADE, UNIQUE (productId, customerId), CHECK rating 1-5
products 1 ──< cart_items       primary key (customerId, productId), CHECK qty 1-10
orders   1 ──< order_items >── products   ON DELETE SET NULL (item keeps its own name + price)
```

| Entity | Table | Notes |
|---|---|---|
| `Product` | `products` | unique name, `CHECK price > 0`, `CHECK stock >= 0`, created/updated timestamps |
| `Review` | `reviews` | `@ManyToOne` product; the database itself allows only one review per customer per product |
| `CartItem` | `cart_items` | one cart **per customer** (`x-customer-id`), composite primary key, product loaded eagerly |
| `Order` / `OrderItem` | `orders`, `order_items` | `@OneToMany` with cascade insert; numbering starts at 1001 and is shown as `KG-1001` |

## What changed from Lab 9

| | Lab 9 | Lab 10 |
|---|---|---|
| Data | arrays in a `StoreService` | PostgreSQL tables through TypeORM repositories (`@InjectRepository`) |
| Services | synchronous | `async` / `await` |
| Product list | filter and sort in JavaScript | `QueryBuilder`: `ILIKE` search, `WHERE`, `ORDER BY`, `skip/take`, plus `getManyAndCount()` |
| Ratings | computed per product | **one** grouped query (`AVG`, `COUNT`, `GROUP BY`) for the whole page, so there is no N+1 problem |
| Cart add | `Map.set` | `upsert` (`INSERT ... ON CONFLICT DO UPDATE`) |
| Checkout | several steps | **one transaction** (`dataSource.transaction`). Stock is taken with `UPDATE ... SET stock = stock - qty WHERE stock >= qty`, so two buyers can't both get the last item. If any line fails, everything is **rolled back**. |
| Cancel | put stock back | a transaction that sets the status and `increment()`s the stock |
| Errors | — | the exception filter also turns PostgreSQL rule violations into clean answers: `23505` unique → 409, `23503` foreign key → 409, `23514` check → 400 |
| Config | — | `DATABASE_URL` from `.env`, read with Node's built-in `process.loadEnvFile` (no dotenv package). `TypeOrmModule.forRootAsync` reads it when the app starts. |

The request flow, routes, headers (`x-role`, `x-customer-id`) and the `X-Request-Flow` / `X-Response-Time` / `X-Request-Id` response headers are the same as in Lab 9. See `requests.http`.

## Tests

`npm test` needs **no database setup**. It starts **PGlite**, a real PostgreSQL compiled to WebAssembly, on a local port and connects to it through the normal `pg` driver. Your cloud database is never touched.
Before each test, every table is emptied (`TRUNCATE ... RESTART IDENTITY`) and the sample data is reloaded.

To run the same tests against another PostgreSQL server, use a throw-away database, because it gets wiped:

```bash
TEST_DATABASE_URL=postgresql://... npm test
```

The tests check, among other things:
- the seed data
- SQL filtering, search and paging
- that deleting a product also removes its reviews
- each customer's cart
- that checkout is a transaction, including a **rollback** when stock runs out mid-checkout
- the order status flow, and that cancelling restores stock
- the database's one-review-per-customer rule
