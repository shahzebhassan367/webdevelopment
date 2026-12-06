# Lab 5 – Hands on Practice on Advanced JavaScript (CampusFlow)

**Shahzeb Hussain** · Roll No. 241891

CLO-1 · GA-4 · Pure Node.js (ES modules), no external packages, no DOM.

Requires Node.js 18+. Run any task from this folder:

| Task | Topic | Command |
|------|-------|---------|
| 1 | Admission decision & data sanitization | `node task1-admission/admission.js` |
| 2 | Academic performance analytics (array methods) | `node task2-performance/performance.js` |
| 3 | Safe student profile update (destructuring, spread, `?.`, `??`) | `node task3-profile-update/profileUpdate.js` |
| 4 | User hierarchy, polymorphism, `this`, `call()`, `bind()` | `node task4-user-hierarchy/users.js` |
| 5 | Modular transcript processing & fault-tolerant JSON | `node task5-transcript-modules/main.js` |
| 6 | Legacy registration with error-first callbacks | `node task6-callbacks/registration.js` |
| 7 | Promise-based registration engine & combinators | `node task7-promises/registration.js` |
| 8 | Concurrent API aggregator with async/await & timeout | `node task8-async-await/dashboard.js` |

(or `npm run task1` … `npm run task8`)

## Design decisions

- **Task 1 – SELECTED vs WAITING:** eligible = merit ≥ 70, entry test ≥ 60, intermediate ≥ 60.
  SELECTED = eligible **and** merit ≥ 80 **and** fee paid. WAITING = eligible but merit 70–79.99 or fee not paid.
  REJECTED = not eligible. INVALID DATA = any missing / non-numeric / out-of-range value, age outside 17–30,
  unsupported program, or a feePaid value that is not true/false. Merit is never calculated for invalid data.
- **Task 2:** `sort()` mutates, so the ranked list sorts a `slice()` copy. Department stats are built with
  `reduce()` so new departments (e.g. DS) work automatically.
- **Task 3:** `??` instead of `||` so `0`, `false` and `''` are kept. New `address` and `contact` objects are
  created, so all three references (object, address, contact) differ from the original.
- **Task 5:** `Student.js` (default export), `gradeUtils.js` (named exports), `transcriptService.js`, `main.js`.
  Errors: `SyntaxError` (malformed JSON), `TypeError` (missing id / code), `RangeError` (marks out of range),
  `Error` (duplicate id). `main.js` uses try / catch / finally, default + named imports and aliases.
- **Task 7:** `Promise.allSettled` for Email/SMS/Audit (need every status). `Promise.any` for the two
  course servers (first *successful* result; `Promise.race` would let a fast failure win).
- **Task 8:** the three API calls start together with `Promise.all` (~300 ms vs ~900 ms sequential).
  `fetchWithTimeout` uses `AbortController` + `setTimeout`, and clears the timer in `finally`.
  Errors are classified as HttpError, NetworkError, InvalidJSONError or TimeoutError.

No closures are used as a state-retention technique (no functions returning inner functions).
