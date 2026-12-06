# Lab 9: NestJS Request Flow (Kaarigar Store API)

**Shahzeb Hussain** · Roll No. 241891 · Full Stack Web Development

This is the API for my Lab 3 **Kaarigar** handicraft store, rebuilt in **NestJS 11 + TypeScript**.
Every request goes through the full NestJS request lifecycle. Data is kept in memory.

```bash
npm install
npm start      # builds, then serves http://localhost:3009/api
npm test       # builds, then runs 10 end-to-end tests
```

`requests.http` has a ready request for every route (VS Code "REST Client" extension, or Postman).

## The request flow

```
Client
  │
  ├─ 1  Middleware     RequestContextMiddleware   gives the request an id, starts its context, logs it
  ├─ 2  Guard          RolesGuard + @Roles()      may this caller use this route?        → 401 / 403
  ├─ 3  Interceptor    ResponseInterceptor        (before) starts the timer
  ├─ 4  Pipes          AppValidationPipe + DTOs   checks / converts body and query      → 400
  │                    PositiveIntPipe, OrderIdPipe   check / convert route params
  ├─ 5  Controller → Service                      the actual work                       → 404 / 409
  ├─ 6  Interceptor    ResponseInterceptor        (after) wraps the result, sets headers
  ├─ 7  Exception filter AllExceptionsFilter      only when something threw
  └─ 8  Response
```

Every response carries an **`X-Request-Flow`** header that lists the stages which actually ran, so the order can be checked:

| Request | `X-Request-Flow` |
|---|---|
| Admin creates a valid product | `1-middleware > 2-guard > 3-interceptor > 4-pipe > 5-controller > 6-interceptor` |
| Customer tries to create a product | `1-middleware > 2-guard > 7-filter` (stopped by the guard, 403) |
| Admin sends an invalid product | `1-middleware > 2-guard > 3-interceptor > 4-pipe > 7-filter` (stopped by the pipe, 400) |

The terminal shows the same flow, one line per stage (set `FLOW_LOG=off` to hide it):

```
[4b2769fa] 1-middleware   POST /api/products
[4b2769fa] 2-guard        ProductsController.create allowed for admin "admin"
[4b2769fa] 3-interceptor  before ProductsController.create
[4b2769fa] 4-pipe         validating body as CreateProductDto
[4b2769fa] 5-controller   ProductsController.create("Kashmiri Pashmina Stole")
[4b2769fa] 6-interceptor  after ProductsController.create (19 ms) -> wrapping response
[4b2769fa] 8-response      201 in 41 ms

[332f0607] 1-middleware   POST /api/products
[332f0607] 2-guard        ProductsController.create blocked: no x-role header
[332f0607] 7-filter       401 Send the header "x-role" (admin)
[332f0607] 8-response      401 in 5 ms
```

## Each stage in this project

| Stage | File | What it does |
|---|---|---|
| Middleware | `common/middleware/request-context.middleware.ts` | Creates a request id (`X-Request-Id`) and starts an `AsyncLocalStorage` context. Pipes never receive the request object, so this context is how every later stage, pipes included, knows which request it belongs to. Applied to all routes in `AppModule.configure()`. |
| Guard | `common/guards/roles.guard.ts`, `common/decorators/roles.decorator.ts` | A global guard. It reads the `@Roles('admin')` / `@Roles('customer')` metadata with the `Reflector`. Routes without `@Roles` are public. The caller identifies with the headers `x-role` and `x-customer-id` (there is no login system in this lab). The result is passed to controllers through the custom `@User()` param decorator. |
| Interceptor | `common/interceptors/response.interceptor.ts` | Wraps the controller. After it runs, the interceptor turns every success into `{ success: true, data, meta: { requestId, durationMs, pagination? } }` and sets `X-Response-Time` and `X-Request-Flow`. |
| Pipes | `common/pipes/validation.pipe.ts`, `common/pipes/id.pipes.ts`, DTO classes | A global `ValidationPipe` with `transform`, `whitelist` and **`forbidNonWhitelisted`**: unknown fields such as a typo `prise` give a 400 instead of being silently dropped, and all problems come back together as `field: message`. Query DTOs use `@Type(() => Number)` to turn `?page=2` into a number. `PositiveIntPipe` validates `:id`. `OrderIdPipe` validates and upper-cases ids like `kg-1001` → `KG-1001`. |
| Exception filter | `common/filters/all-exceptions.filter.ts` | Every error, whether from the guard, a pipe, a service or a real bug, comes back as `{ success: false, statusCode, error, messages[], path, method, requestId, timestamp }`. Unknown errors become 500 without leaking internals. |

The guard, interceptor, pipe and filter are registered in `app.module.ts` as `APP_GUARD`, `APP_INTERCEPTOR`, `APP_PIPE` and `APP_FILTER`. That way Nest's dependency injection works for them; for example, the guard gets the `Reflector` injected.

## Routes (`/api` prefix)

| Route | Who |
|---|---|
| `GET /products` (q, category, minPrice, maxPrice, inStock, sort, page, limit), `GET /products/categories`, `GET /products/:id` | public |
| `POST /products`, `PATCH /products/:id`, `DELETE /products/:id` | admin |
| `GET /products/:id/reviews` | public |
| `POST /products/:id/reviews` (one per customer, marked `verifiedBuyer` if they ordered it) | customer |
| `GET /cart`, `POST /cart/items`, `PATCH /cart/items/:productId`, `DELETE /cart/items/:productId`, `DELETE /cart` | customer (each customer has their own cart) |
| `POST /orders` (checkout), `GET /orders`, `GET /orders/:id`, `POST /orders/:id/cancel` | customer (own orders), admin (all) |
| `PATCH /orders/:id/status` (`pending → confirmed → shipped → delivered`) | admin |

Store rules come from Lab 3: delivery is Rs 250, free from Rs 5,000; a cart holds at most 10 of one item; checkout reduces stock, and cancelling an order puts the stock back.

Headers to use:

```
x-role: admin
x-role: customer      +   x-customer-id: shahzeb
```
