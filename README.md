# DesignHub

Design operations platform: structured briefs, request tracking, review and delivery.
Planning pack (PRD, architecture, roadmap): see the project's planning doc.

## Status: slice 0 (foundation)

| Area | State |
| --- | --- |
| Database schema, RLS, status transitions, activity log | Done, tested on local Postgres |
| Cross-tenant isolation tests (Gate A) | 17 tests passing locally |
| Sign in (magic link, Google), workspace creation, invitations, roles | Built; not yet run against a real Supabase project |
| Requests, briefs, review, delivery | Not built (slices 1–3) |
| Email sending | Not built; invitation links are copied by the admin |

## Run locally

```bash
pnpm install
cp .env.example .env.local   # fill in Supabase URL + anon key
pnpm dev
```

Apply `supabase/migrations/*.sql` to your Supabase project (`supabase db push`).
In Supabase Auth settings, enable Email (magic link) and, optionally, Google, and add
`<site>/auth/callback` to the redirect allow-list.

## Tests

```bash
pnpm test       # unit tests
pnpm test:db    # spins up a throwaway local Postgres, applies migrations, runs RLS tests
pnpm typecheck && pnpm lint && pnpm build
```

`tests/db/supabase-shim.sql` recreates the small part of Supabase the migrations rely on
(`auth.users`, `auth.uid()`, API roles). It is for local tests only.

## Security model

- Tenant = workspace (`organisations`). Every tenant row has `org_id`; RLS decides visibility.
- Children reference parents with composite `(org_id, id)` foreign keys.
- The app only uses the signed-in user's Supabase session. There is no service-role key in the app.
- Request status changes only through `transition_request()`, which writes history and the activity log.
- Client guests see only projects they are members of.
