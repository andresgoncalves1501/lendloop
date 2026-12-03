# LendLoop

A neighborhood tool-lending platform. Neighbors list tools they own, borrow tools from each other, and get email notifications and overdue reminders through n8n.

---

## Features

| Feature              | Details                                                                                                                |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Public catalogue     | `/` lists available tools (name and category only) with a sign-in button.                                              |
| Manage listings      | Signed-in users add tools (`/tools/new`) and edit or delete their own from `/dashboard`.                               |
| Borrowing            | On `/tools/[id]`, a user requests a tool for a date range. The owner approves or declines, then marks it returned.     |
| My activity          | `/dashboard` shows incoming requests, active loans (with an overdue flag), outgoing requests and the user's own tools. |
| Roles                | `user` manages only their own items. `admin` (`/admin`) sees all loans, deletes any listing and marks trusted lenders. |
| Trusted lender badge | Shown on tool cards and on the tool detail page.                                                                       |
| n8n workflows        | Request events email the owner or requester. A daily job emails borrowers with overdue loans. Both write results back. |

---

## Setup

Requirements: Node 22.13+ or 24 LTS, pnpm, a Clerk account, a Convex account (or an anonymous local deployment), and Docker (runs n8n and Mailpit).

```bash
pnpm install
cp .env.example .env.local
```

### 1. Clerk

1. Create an application at <https://dashboard.clerk.com> and copy the publishable and secret keys into `.env.local`.
2. Go to **JWT Templates → New template → Convex**. Keep the name `convex` and make sure the claims include `email` and `name`.
3. Copy the template's **Issuer** URL for `CLERK_JWT_ISSUER_DOMAIN` below.

### 2. Convex

```bash
npx convex dev    # log in, create a project; writes CONVEX_DEPLOYMENT + URLs to .env.local
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://<your-app>.clerk.accounts.dev
SECRET=$(openssl rand -hex 32); echo "$SECRET"
npx convex env set N8N_WEBHOOK_SECRET "$SECRET"     # use the same value for N8N_WEBHOOK_SECRET in .env.local
npx convex env set N8N_WEBHOOK_URL http://localhost:5678/webhook/lendloop-borrow-request
npx convex env set APP_URL http://localhost:3000
```

Without a Convex account, run `CONVEX_AGENT_MODE=anonymous npx convex dev` instead. Keep `npx convex dev` running while developing.

### 3. Run the app

```bash
pnpm dev    # http://localhost:3000
```

Sign in once, then make yourself an admin:

```bash
npx convex run users:bootstrapAdmin '{"email":"you@example.com"}'
```

Optional demo data (neighbors, tools and loans in every state, including an overdue one):

```bash
pnpm seed '{"asEmail":"you@example.com"}'
pnpm seed:reset '{"asEmail":"you@example.com"}'   # remove it again
```

### 4. n8n

```bash
docker compose --env-file .env.local up
```

| Workflow (`workflows/`)            | What it does                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------------------ |
| `borrow-request-notification.json` | Webhook: emails the owner about new requests and the requester about status changes. |
| `daily-overdue-reminder.json`      | Daily at 08:00: reminds borrowers of overdue loans and records it in LendLoop.       |
| `error-handler.json`               | Error workflow for the other two: emails `LENDLOOP_ADMIN_EMAIL` when one fails.      |

1. In n8n (<http://localhost:5678>), create an **SMTP** credential named **LendLoop SMTP**. Locally use Mailpit: host `mailpit`, port `1025`, no auth, SSL/TLS off. Emails appear at <http://localhost:8025>.
2. Import and publish the workflows. The CLI keeps their ids, so the error workflow links stay intact:

   ```bash
   docker compose cp workflows n8n:/tmp/workflows
   docker compose exec n8n n8n import:workflow --separate --input=/tmp/workflows
   docker compose exec n8n sh -c 'for id in LndLpErrHandler1 LndLpBorrowNotif LndLpOverdueRmnd; do n8n publish:workflow --id=$id; done'
   ```

3. Open each workflow and select the **LendLoop SMTP** credential in its email nodes.

The workflows read their configuration (`N8N_WEBHOOK_SECRET`, `LENDLOOP_*`) from environment variables that `docker-compose.yml` passes in from `.env.local`.

---

## Architecture

```
                 ┌───────────────────────────── Browser ──────────────────────────────┐
                 │  Next.js pages (React)  ── Clerk session ──►  Clerk JWT ("convex") │
                 └──────────────┬──────────────────────────────────────┬──────────────┘
                                │ queries / mutations (WebSocket, JWT) │
                                ▼                                      │
┌──────────────────────────────── Convex ──────────────────────────────┴────────────┐
│ schema.ts      users · tools · borrow_requests                                    │
│ users.ts       upsertFromClerk, me, setRole*, setTrustedLender*   (*admin only)   │
│ tools.ts       listPublic, browse, getById, create, update, remove (owner/admin)  │
│ borrowRequests create / approve / decline / markReturned          (owner only)    │
│                └─schedule──► notifications.notifyBorrowRequest(event) (action)    │
│ http.ts        POST /webhooks/n8n-writeback   GET /api/overdue    (HMAC verified) │
└───────┬──────────────────────────────────────▲──────────────────────▲─────────────┘
        │ signed POST                          │ signed write-back    │ signed GET
        │ borrow_request.<event>               │ (re-verified)        │ (daily 08:00)
        ▼                                      │                      │
┌──────────────── n8n ──────────────────┐   ┌──┴──── Next.js ───────┐ │
│ Borrow request notifications          │   │ POST /api/webhooks/n8n│ │
│  Webhook → Verify HMAC → IF valid     │──►│ verify HMAC → forward │ │
│   ├ Compose → Email                   │   └───────────────────────┘ │
│   │   ├ ok  → sign → write-back       │                             │
│   │   └ err → sign → write-back       │                             │
│   │           (failed) → 502          │                             │
│   └ invalid → 401                     │                             │
│ Daily overdue reminder                │                             │
│  Cron → sign → GET /api/overdue ──────┼─────────────────────────────┘
│   ├ ok → loop: email borrower         │
│   │        → sign → write-back        │
│   ├ fetch failed → fail execution     │
│   └ loop done, any failures?          │
│            → fail execution           │
│ Error handler (error workflow of both)│
│  Error Trigger → describe → email     │
│    the admin                          │
└───────────────────────────────────────┘
```

**Request lifecycle:** `pending` → `approved` (tool becomes `borrowed`) → `returned` (tool becomes `available`), or `pending` → `declined`.

---

## Security decisions

**Authorization lives in Convex, not the UI.** Every mutation resolves the caller from the verified Clerk JWT and checks ownership or role on the server (`convex/helpers/auth.ts`). The UI only hides controls.

- `users.upsertFromClerk` takes no arguments: identity comes from the token, so a client can't write another user's record.
- Edits and deletes require the owner or an admin. Approve, decline and mark-returned require the tool's owner. Admin functions throw unless `role === "admin"`.
- The first admin is created through an `internalMutation`, which clients can't call.
- Signed-out visitors can only call `tools.listPublic`, which returns no owner data. Emails never leave the server.
- Protected pages call Clerk's `auth.protect()` before rendering.

**HMAC-SHA256 on every webhook, in both directions.** Requests carry `x-lendloop-timestamp` and `x-lendloop-signature: sha256=<hex>` over `` `${timestamp}.${rawBody}` ``. Receivers reject timestamps older than 5 minutes (replay protection), compare in constant time, and n8n verifies the raw body bytes. The Next.js route verifies the signature and forwards the body to Convex, which verifies it again.

**Idempotent write-backs.** Each write-back carries a deterministic `eventId` (e.g. `overdue-reminder:<requestId>:<YYYY-MM-DD>`). Convex stores processed ids on the request and answers a replay with `{"status":"duplicate"}`, so n8n retries are safe.

**Error handling.** Convex retries the n8n webhook up to 3 times with backoff and shows a final failure to the owner and admins. In n8n, failed emails and write-backs are routed to explicit error branches, and any failed execution triggers the error workflow, which emails the admin.

**Secrets** live only in `.env.local` (gitignored), Convex env vars and n8n. `.env.example` contains placeholders only.

---

## Production deployment notes

- **Convex:** deploy with `npx convex deploy --cmd 'pnpm build'` (e.g. as the Vercel build command) and set the Convex env vars on the production deployment.
- **Next.js:** deploy to Vercel with the variables from `.env.example` and Clerk production keys.
- **n8n:** run behind HTTPS with SSO in front of the editor, use a real SMTP provider, and keep only failed executions (`EXECUTIONS_DATA_SAVE_ON_SUCCESS=none`) since they contain emails.
- **Scale:** list queries use `.collect()`, fine for a neighborhood; switch to pagination as data grows, starting with the admin loans view.
- **Secret rotation:** each side holds one secret today. Zero-downtime rotation would need verifiers to accept a list of secrets during an overlap window.
