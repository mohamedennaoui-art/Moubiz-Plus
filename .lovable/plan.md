# Make Moubiz Plus private (two authorized accounts)

## What I found (inspection, nothing changed)

- Sign-in: email + password through Lovable Cloud auth. Sign-in and sign-up share one form in `src/routes/auth.tsx`. The public homepage (`src/routes/index.tsx`, `src/lib/home-content.ts`) links to sign-up.
- Private pages: `src/routes/_authenticated/route.tsx` only checks that *someone* is signed in. It does not check who.
- Admin: `src/lib/admin.functions.ts` grants admin only to moubizplus@gmail.com after the server checks the role. That account currently holds the only admin role.
- Data: all business data (profile, invoices, customers, payments, tax, social) lives in one table, `user_data`, with one row per user. There are 13 rows. Access rules: each signed-in user can read, create and update only their own row. Deleting is not allowed.
- `user_roles`: users can read only their own role.
- Storage: no file buckets and 0 files, so no file data is at risk.
- Accounts: 18 exist. Both authorized accounts are confirmed and have signed in recently. The 16 others include 3 unconfirmed accounts.
- No database triggers on the account tables.

## Access paths checked (read-only)

| Path | Current state | After the change |
|---|---|---|
| Table `user_data` (all business data) | RLS on; own row only; no access for visitors; deleting not allowed | Every rule also requires an allowed account |
| Table `user_roles` | RLS on; own role read only; insert/update permissions granted but no rule allows them | Read also requires an allowed account; extra write permissions removed |
| Views | none | none |
| Database functions | only `has_role`, which visitors can currently call (it reveals only whether a given user ID is admin, no business data) | Visitors can no longer call it |
| Database query API (GraphQL) | goes through the same table rules | same protection |
| Live updates | no table published, no rules | no change, nothing exposed |
| File storage | no buckets, 0 files | nothing to protect |
| Server functions | only `getAdminStatus` and `listUsers` in `admin.functions.ts` | both require an allowed account; `listUsers` also requires admin |
| Public API routes / backend functions | none exist | none |

Business data has no other path: the app reads and writes it only through the signed-in user's own session, which the database rules check on every request. The server's privileged access is used only inside `listUsers` (after the admin check) and to grant the owner's admin role.

## The changes

### 1. Database (one migration, additive only)
- New table `allowed_emails`, seeded with the two addresses. Signed-in users and visitors have no direct access to it.
- New protected check function `is_allowed_user()`, with an **empty search path** and fully named tables (`public.allowed_emails`, `auth.users`). It looks up the signed-in user's **confirmed** email from their account record, not from editable profile data. It returns true only for the two addresses.
- Add `AND is_allowed_user()` to every access rule on `user_data` (read, create, update) and to the read rule on `user_roles`.
- Remove the unused write permissions on `user_roles`, and stop visitors from calling `has_role`. `has_role` also moves to an empty search path.
- Result: even with a valid session, every other account gets zero data back and cannot write anything. This holds whatever the app screens do.
- No row is deleted or edited. The other users' 13 data rows stay as they are, just unreachable.

### 2. Server
- New server check `getAccessStatus` that uses the same database check.
- `isAdmin` and `listUsers` also require an allowed account. Otherwise they answer 403.

### 3. Sign-in settings
- Turn off new registrations in the Lovable Cloud auth settings. Sign-ups are then refused by the auth service itself.
- Email sign-in, passwords and all other auth settings stay unchanged.

### 4. App screens
- `auth.tsx`: remove the sign-up mode and the toggle. The sign-in form itself is unchanged. If a signed-in account is not allowed, the app signs it out and shows "Accès réservé aux comptes autorisés."
- `_authenticated/route.tsx`: after the existing session check, call `getAccessStatus`. Non-allowed accounts are signed out and sent to `/auth` with that message.
- Homepage: sign-up buttons point to sign-in instead. Text wording otherwise unchanged.

### 5. Admin role
- moubizplus@gmail.com stays the only administrator.
- mohamed.ennaoui@gmail.com gets normal app use without admin pages, unless you want otherwise.

## Confirmations
- **Empty search path:** yes, it is safer. With `search_path = ''`, nobody can slip in a same-named table or function that the check would pick up by mistake. Every name is written in full. The same hardening is applied to `has_role`.
- **The 16 other accounts:** not deleted, banned, edited or signed out by any database change. Their 11 `user_data` rows (13 rows minus the two authorized accounts' rows, if both have one) are not read or written. They only lose access.
- **Both authorized accounts:** full normal use of every page with their own data. Only moubizplus@gmail.com keeps the existing admin role; no role is added or removed.
- **Turning off sign-ups:** it only blocks creating new accounts. Existing accounts, passwords, confirmations, sign-in and session refresh keep working. I will verify it with the owner's sign-in after the change.

## What is not touched
Accounts (nothing deleted or banned), passwords, invoices, numbering, calculations, tax/CNSS/deadline logic, the 75,000 TND alert, design, files.

## Risks
1. **Sign-in still works at the provider level for other accounts.** They get a session, but no data and no pages. The app signs them out right away. Fully blocking it at the provider would mean banning those 16 accounts, which changes the account records. That is not part of this plan unless you ask.
2. **The second account's own data:** mohamed.ennaoui@gmail.com keeps exactly the data row it already has. Nothing is merged with the owner's data.
3. **Wrong allowlist = lockout:** a typo would lock out an authorized user. The addresses are checked in tests and verified with the owner's live session.
4. **Adding a person later** means adding one row to `allowed_emails`. No code change is needed.
5. **Pending signup-fields plan** (first name, last name, phone) is no longer relevant while registrations are off. It stays on hold.

## Tests
- **Unit:** the access check accepts both emails, case-insensitive and trimmed. It rejects any other email and any unconfirmed account. The sign-in page has no sign-up mode. The gate signs out a non-allowed session. `listUsers`/`isAdmin` return 403 for non-allowed accounts.
- **Database (read-only checks):** run as an allowed user, the rules return their own row. Run as a non-allowed user, they return zero rows and inserts or updates are refused. Row counts and content checksums of `user_data` are identical before and after.
- **Live:** sign-ups are refused by the auth service. The owner signs in and reaches the dashboard, invoices and admin. The second account can only be checked by you, since I don't have its password. No test account is created, and no existing account is used except the owner session already available.
- **Regression:** all existing engine and access tests.

## Technical details
- `is_allowed_user()`: `STABLE SECURITY DEFINER`, `set search_path = ''`. It selects from `auth.users` where `id = auth.uid()` and `email_confirmed_at is not null`, joined to `allowed_emails` on `lower(email)`. Execute is revoked from public and anon and granted to authenticated and service_role. Policies call it as `(select public.is_allowed_user())`.
- `allowed_emails(email text primary key check (email = lower(email)))`: RLS enabled, no policies, grant only to service_role.
- `has_role`: same body with `public.user_roles` and `set search_path = ''`; revoke execute from public and anon.
- `user_roles`: revoke insert, update and delete from authenticated and anon.
- Policies are recreated with the same names and conditions plus the allowlist check.
- Auth: `configure_auth disable_signup = true`.
- AGENTS.md gets one rule: access is decided by `allowed_emails` + `is_allowed_user()` in the database.
- Roadmap gets this task when building starts.
