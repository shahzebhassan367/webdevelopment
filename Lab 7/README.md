# Lab 7: REST APIs with Node.js and Express

**Shahzeb Hussain** · Roll No. 241891 · Full Stack Web Development

| Folder | What it is | Storage | Port |
|--------|------------|---------|------|
| `Task-1-Student-Management-API` | Student Management System: students, teachers, attendance, marks | In-memory | 5000 |
| `Task-2-Kaarigar-Store-API` | Backend for my Lab 3 **Kaarigar** handicraft store: auth, products, reviews, cart, orders | SQLite file (persistent) | 4000 |

Both use **Express 5** with ES modules. There is no other runtime dependency.
Task 2 uses Node's built-in `node:sqlite` driver, so it needs **Node.js 22.13 or newer**. Nothing native has to be compiled.

```bash
cd Task-1-Student-Management-API   # or Task-2-Kaarigar-Store-API
npm install
npm start      # run the API
npm test       # run the automated end-to-end tests (node:test + fetch)
```

`requests.http` in each folder has a ready request for every endpoint. Open it with the VS Code "REST Client" extension, or copy the requests into Postman.

---

## Task 1: Student Management System

**Modules and endpoints**

| Module | Endpoints |
|--------|-----------|
| Students | `GET/POST /api/students`, `GET/PUT/PATCH/DELETE /api/students/:id`, `GET /api/students/:id/attendance`, `/marks`, `/report-card` |
| Teachers | `GET/POST /api/teachers`, `GET/PUT/PATCH/DELETE /api/teachers/:id` |
| Attendance | `GET/POST /api/attendance`, `POST /api/attendance/bulk`, `GET/PUT/PATCH/DELETE /api/attendance/:id` |
| Marks | `GET/POST /api/marks`, `GET /api/marks/stats/:course`, `GET/PUT/PATCH/DELETE /api/marks/:id` |

**Design**

- `src/lib/collection.js`: an in-memory table built on a `Map`. Rows are copied on the way in and out, so stored data can't be changed by accident.
- `src/lib/validator.js`: a small schema validator. It returns errors **per field**, and unknown fields are rejected too.
- `PUT` replaces the whole record. `PATCH` changes only the fields that are sent.
- Every response has the same shape: `{ success, data, meta? }` or `{ success: false, error: { code, message, fields? } }`.
- The list endpoints support filtering, `?sort=name` / `?sort=-name`, and `?page=&limit=`.

**Business rules**

- Roll number (`241891`) and email must be unique. A clash returns **409**.
- A teacher can only mark attendance or enter marks for courses in their `courses` list.
- Attendance can be marked only once per student, course and date. It can't be marked for a future date.
- Bulk attendance is all-or-nothing: one bad row and nothing is saved.
- `obtained` must not be greater than `total`. Each mark is returned with its percentage and grade.
- Attendance % counts present and late as attended. Leave is excused. Below 75% the student is flagged as short.
- Deleting a student who has records returns 409 unless you add `?cascade=true`. A teacher who has history can't be deleted.

## Task 2: Kaarigar Store API

It uses the same products, delivery rule (Rs 250, free from Rs 5,000) and 10-per-item cart limit as my Lab 3 front end.

| Module | Endpoints |
|--------|-----------|
| Auth | `POST /api/auth/signup`, `/login`, `/logout`, `GET /api/auth/me` |
| Products | `GET /api/products`, `GET /api/products/categories`, `GET /api/products/:id`, admin `POST`, `PATCH /:id`, `DELETE /:id` |
| Reviews | `GET/POST /api/products/:id/reviews`, `PATCH/DELETE /api/reviews/:id` |
| Cart | `GET /api/cart`, `POST /api/cart/items`, `PATCH/DELETE /api/cart/items/:productId`, `DELETE /api/cart` |
| Orders | `POST /api/orders` (checkout), `GET /api/orders`, `GET /api/orders/:id`, `POST /api/orders/:id/cancel`, admin `PATCH /api/orders/:id/status` |

**Demo accounts** (created on first start): admin `admin@kaarigar.pk` / `Admin@123`, customer `shahzeb@kaarigar.pk` / `Shahzeb@123`.

**Design**

- **Persistence:** data is stored in `data/kaarigar.db` (SQLite) and survives a restart. `npm run reset-db` starts it fresh.
- **Passwords:** hashed with scrypt and a random salt. Plain passwords are never stored.
- **Tokens:** signed with HMAC-SHA256 and valid for 2 hours. The server keeps no session table.
  Logout increases `token_version`, which makes every older token invalid.
- **Roles:** customers shop. Only an admin can manage products and move orders along
  `pending → confirmed → shipped → delivered`.
- **Checkout** runs as a single transaction. It checks stock, reduces it, saves the order and its items, and empties the cart.
  If anything fails, all of it is rolled back. Cancelling an order puts the stock back.
- **Order history stays correct:** order items keep their own copy of the name and price, and deleting a product only hides it (soft delete).
- **Reviews:** one per user per product. A review is marked `verified` if the reviewer actually bought the product.
- A customer asking for someone else's order gets **404**, so order IDs can't be probed.
