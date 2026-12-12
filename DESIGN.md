# Budget Tracker — Architecture, Schema & API Contract (v1)

This document is the source of truth across sessions for schemas, API contracts, folder structure, and v1 scope decisions.

---

## 1. Confirmed V1 Decisions & Rules

1. **Email Verification Flow:** Brevo HTTPS API (`POST https://api.brevo.com/v3/smtp/email`) sends a 6-digit OTP in the email. After registering, the user pastes/enters the OTP on `VerifyEmailPage`, which calls `GET /api/auth/verify-email?email=...&token=...` and shows success or failure.
2. **Auto-create Self `Person` on Verify:** On successful email verification, the backend creates `Person { name: username, ownerId, isSelf: true, groupId: "default" }` if missing. `GET /api/auth/me` returns `selfPersonId`.
3. **Budget Period Rule:** `month` (`YYYY-MM`) labels the period **starting** in that month. For example, with `budgetResetDay = 15`, `2026-12` spans **Dec 15, 2026 – Jan 14, 2027**. Both `client/src/utils/dates.ts` and `server/src/services/budgetCalc.js` MUST use this exact rule.
4. **Rollover Out of Scope (v1):** The Home screen month-end review card is **informational only** (`"You spent X of Y. Top category: Z. Owed to you: ₹W across N people."`). There is no rollover button or budget mutation.
5. **Recent List Rule (Home):** `GET /api/expenses?includeGroupMyShare=true` returns personal expenses plus group expenses where the logged-in user has a share in `owedBy`. For those group expenses, the returned item uses **my share** as `amount` and includes a group indicator (`isGroup: true` / `groupId`) so the UI shows a small `"group"` badge and the recent list always agrees with the monthly budget total.
6. **Settlement Sign Handling:** `server/src/services/balance.js` handles `type: "settlement"` explicitly—a settlement **reduces** the payer's (`paidBy`) debt and **reduces** the payee's (`owedBy[0].personId`) credit. Do not rely on a naive `paid - owed` loop for settlements; include a clear comment explaining the sign convention.
7. **Settlements in v1 (Create + Delete only):** `POST /api/settlements` and `DELETE /api/settlements/:id` only. `PATCH /api/settlements/:id` is dropped—edit-and-recreate is the supported path.
8. **Deleting a Referenced `Person`:** Return `409 Conflict` with `"This person is used in N transactions. Edit or delete those first."`. Never cascade-delete transactions.
9. **Categories:** Derived from past transactions for v1—merge default chips (`food`, `transport`, `clothing`, `bills`, `entertainment`, `other`) with distinct `category` values from the user's transactions. No separate `Category` collection.
10. **CSV Export:** Client-side only in `client/src/utils/csv.ts`, built from already-fetched data. No server-side CSV export endpoint in v1.

---

## 2. Hard & Storage-Lean Rules

- Store all money as **integer minor units** (paise/cents, `>= 0`), never floats. Convert only for display.
- One shared `Transaction` model for personal expenses, group expenses, and settlements.
- Group expense: `paidBy` is separate from participants; only ticked participants appear in `owedBy: [{ personId, amount }]`. Payer may or may not be ticked. Never compute `total ÷ N` at render time.
- Only **my share** (the entry for `selfPersonId` in `owedBy`) counts toward my personal monthly budget—never the full group expense.
- Debt simplification: simple greedy match (largest creditor ↔ largest debtor).
- Edit and delete exist for every record type (note: settlements use delete-and-recreate).
- Never embed growing arrays in `User`.
- Omit empty or `null` fields completely (`undefined` before save).
- Store `userId` / `personId` references only—never duplicate full user/person objects inside transactions.
- `owedBy` contains only `{ personId, amount }` (no `_id`, names, emails, or avatars).
- Index only queried fields (`email`, `userId`/`ownerId`, `date`, `groupId`, `month`). Never index `note` or `category` by default.

---

## 3. Mongoose Schemas

### `User` (`users`)
| Field | Type | Constraints / Storage Rules |
|---|---|---|
| `username` | `String` | Required, trimmed |
| `email` | `String` | Required, lowercase, trimmed, `unique: true` |
| `passwordHash` | `String` | Required (`bcrypt`) |
| `emailVerified` | `Boolean` | Default `false` |
| `verificationToken` | `String` | Optional; `$unset` when verified |
| `verificationExpiresAt` | `Date` | Optional; `$unset` when verified |
| `budgetResetDay` | `Number` | Optional (1–28); omitted if default (`1`) |
| `currencySymbol` | `String` | Optional; omitted if default (`"₹"`) |
| `createdAt` | `Date` | `timestamps: { createdAt: true, updatedAt: false }` |

### `Group` (`groups`)
| Field | Type | Constraints / Storage Rules |
|---|---|---|
| `name` | `String` | Required, trimmed |
| `ownerId` | `ObjectId` | Ref `User`, required |
| `members` | `[ObjectId]` | Ref `User`, members who can collaborate in this group |
| `createdAt` | `Date` | `timestamps: { createdAt: true, updatedAt: false }` |

- Index: `{ members: 1 }`

### `Person` (`people`)
| Field | Type | Constraints / Storage Rules |
|---|---|---|
| `name` | `String` | Required, trimmed |
| `ownerId` | `ObjectId` | Ref `User`, required |
| `userId` | `ObjectId` | Optional ref `User`; set for registered members, omitted for non-registered people |
| `groupId` | `ObjectId` | Ref `Group`, required |
| `isSelf` | `Boolean` | Optional; `true` only on the creator's own `Person` doc, omitted otherwise |

- Indexes: `{ groupId: 1 }`, `{ userId: 1 }`

### `Budget` (`budgets`)
| Field | Type | Constraints / Storage Rules |
|---|---|---|
| `userId` | `ObjectId` | Ref `User`, required |
| `month` | `String` | Required (`"YYYY-MM"`) |
| `totalAmount` | `Number` | Required integer >= 0 (paise/cents) |

- Index: `{ userId: 1, month: 1 }` (`unique: true`)

### `Transaction` (`transactions`)
| Field | Type | Constraints / Storage Rules |
|---|---|---|
| `userId` | `ObjectId` | Ref `User`, required |
| `type` | `String` | Enum `["expense", "settlement"]`, required |
| `amount` | `Number` | Required integer > 0 (paise/cents) |
| `category` | `String` | Required for `"expense"` (trimmed, lowercase); omitted for `"settlement"` |
| `paidBy` | `ObjectId` | Ref `Person`; omitted for personal expenses; required for group expenses & settlements |
| `owedBy` | `[{ personId, amount }]` | `{ _id: false }`; omitted for personal expenses; required for group expenses (sum === `amount`) & settlements (`[{ personId: payeeId, amount }]`) |
| `groupId` | `ObjectId` | Ref `Group`; omitted for personal expenses; set for group expenses & settlements |
| `date` | `Date` | Required |
| `note` | `String` | Optional, trimmed; omitted if empty |

- Indexes:
  - `{ userId: 1, date: -1 }`
  - `{ groupId: 1, date: -1 }`

### Real-Time Sync & Migration
- **Socket.io:** JWT-authenticated handshake (`socket.handshake.auth.token`). Clients emit `join-group` (`groupId`) after membership check; server emits `group-updated` to room `groupId` whenever people, group expenses, settlements, or membership change.
- **Migration:** `server/src/migrations/migrateDefaultGroups.js` idempotently creates a default `Group` per verified user and migrates legacy `groupId: "default"` `Person` and `Transaction` documents to the new `Group._id`.

---

## 4. API Endpoint Contracts

All routes except `POST /api/auth/register`, `GET /api/auth/verify-email`, and `POST /api/auth/login` require `Authorization: Bearer <jwt>` and return `401` on missing/invalid tokens.

### Auth & Settings (Step 1)
- **`POST /api/auth/register`**
  - Body: `{ username, email, password }`
  - Returns `201`: `{ message: "Verification email sent. Please check your inbox." }`
  - Errors: `400` validation, `409` email already registered (if unverified, can refresh token & resend or reject clearly—wait: if existing unverified account, re-sending or `409`; let's return `409` if verified, and refresh token + resend verification email if unverified).
- **`GET /api/auth/verify-email?email=...&token=...`**
  - Validates `email` + 6-digit `token` (OTP) + `verificationExpiresAt > now`.
  - Sets `emailVerified = true`, `$unset`s `verificationToken` & `verificationExpiresAt`.
  - Creates `Person { name: user.username, ownerId: user._id, isSelf: true, groupId: "default" }` if not already present.
  - Returns `200`: `{ message: "Email verified successfully. You can now log in." }`
- **`POST /api/auth/login`**
  - Body: `{ email, password }`
  - Rejects `403` if `!user.emailVerified`; `401` on invalid email/password.
  - Returns `200`: `{ token, user: { id, username, email, budgetResetDay, currencySymbol, selfPersonId } }`
- **`GET /api/auth/me`**
  - Returns `200`: `{ id, username, email, budgetResetDay, currencySymbol, selfPersonId }`
- **`PATCH /api/auth/settings`** *(Step 2)*
  - Body: `{ budgetResetDay?, currencySymbol? }`
  - Returns `200`: `{ budgetResetDay, currencySymbol }`

### Personal Expenses (Step 2)
- **`GET /api/expenses`**
  - Query: `?month=YYYY-MM&limit=20&includeGroupMyShare=true`
  - When `includeGroupMyShare=true`, includes group expenses where `selfPersonId` appears in `owedBy`, replacing `amount` with **my share** and marking `isGroup: true` so the Home recent list and monthly budget total always agree.
  - Returns `200`: `{ expenses: [...], categories: string[] }`
- **`POST /api/expenses`** — Body: `{ amount, category, date, note? }` → `201`
- **`PATCH /api/expenses/:id`** — Body: `{ amount?, category?, date?, note? }` → `200`
- **`DELETE /api/expenses/:id`** — Returns `200`: `{ deletedId }`

### Monthly Budget & Stats (Steps 2 & 4)
- **`GET /api/budget?month=YYYY-MM`**
  - Uses `budgetResetDay` period rule (`YYYY-MM` = period starting in that month).
  - Sums personal expenses + `selfPersonId` share of group expenses in that period.
  - Returns `200`: `{ month, periodStart, periodEnd, totalAmount, spentAmount, remainingAmount, dailyRate, runwayDays, topCategory, owedToMe: { total, peopleCount } }`
- **`PUT /api/budget`** — Body: `{ month, totalAmount }` → `200`
- **`GET /api/stats?month=YYYY-MM`** *(Step 4)*
  - Returns `200`: `{ totalSpent, byCategory: [{ category, amount, percent }], weeklyHighlight: { category, thisWeek, lastWeek, changePercent } | null }`

### People, Group Expenses & Settlements (Step 3)
- **`GET /api/people`** → `{ people: Person[] }`
- **`POST /api/people`** — Body: `{ name }` → `201`
- **`PATCH /api/people/:id`** — Body: `{ name }` → `200`
- **`DELETE /api/people/:id`** — Returns `409` (`"This person is used in N transactions. Edit or delete those first."`) if referenced in `paidBy` or `owedBy`; otherwise deletes and returns `200`.
- **`GET /api/group-expenses`** — Query: `?personId=...` (optional filter) → `{ entries: Transaction[] }`
- **`POST /api/group-expenses`** — Body: `{ amount, category, date, note?, paidBy, splitMode: "equal" | "custom", participantIds?: string[], owedBy?: [{ personId, amount }] }` → `201`
- **`PATCH /api/group-expenses/:id`** — Body: partial/full replacement of above → `200`
- **`DELETE /api/group-expenses/:id`** → `200`
- **`POST /api/settlements`** — Body: `{ paidBy, toPersonId, amount, date, note? }` → `201`
- **`DELETE /api/settlements/:id`** → `200` *(No `PATCH /api/settlements/:id` in v1; edit-and-recreate is the supported path.)*
- **`GET /api/group/balances`** → `{ balances: [{ personId, name, isSelf, netBalance }], simplifiedDebts: [{ fromPersonId, toPersonId, amount }] }`

---

## 5. Folder Structure

```text
Budget-Tracker/
├── DESIGN.md
├── client/
│   ├── public/icons/
│   ├── src/
│   │   ├── api/
│   │   ├── components/
│   │   ├── context/
│   │   ├── pages/
│   │   ├── utils/
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   └── index.css
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── tailwind.config.ts
│   ├── tsconfig.json
│   └── vite.config.ts
└── server/
    ├── src/
    │   ├── config/
    │   ├── middleware/
    │   ├── models/
    │   ├── routes/
    │   ├── services/
    │   ├── utils/
    │   └── index.js
    ├── .env.example
    └── package.json
```

---

## 6. Environment Variables

### `/server/.env`
- `PORT` (e.g. `5000`)
- `MONGO_URI`
- `JWT_SECRET`
- `JWT_EXPIRES_IN` (e.g. `7d`)
- `CLIENT_URL` (e.g. `http://localhost:5173`)
- `BREVO_API_KEY`
- `BREVO_SENDER_EMAIL`
- `BREVO_SENDER_NAME` (e.g. `Budget Tracker`)

### `/client/.env`
- `VITE_API_BASE_URL` (e.g. `http://localhost:5000/api`)

---

## 7. Build Order

1. **Step 1 (Current):** Scaffold `/server` and `/client`, design tokens & PWA, Mongoose connection, `User` & `Person` models, Brevo email service, Auth API + JWT middleware, Auth pages (`RegisterPage`, `VerifyEmailPage`, `LoginPage`), self `Person` creation on verify.
2. **Step 2:** Personal expenses (`Transaction`, `Budget`, `/api/expenses`, `/api/budget`, `/api/auth/settings`), Home screen, Add Expense bottom sheet, Settings (`budgetResetDay`, `currencySymbol`, client-side CSV export).
3. **Step 3:** Groups & Settlements (`/api/people`, `/api/group-expenses`, `/api/settlements`, `/api/group/balances` with explicit settlement sign handling & greedy debt simplification), Groups screen & person detail / settle-up flow, budget integration for my share.
4. **Step 4:** Stats screen (`/api/stats`, donut chart + ranked list + weekly highlight), informational Month-End Review card, final mobile/PWA verification.
