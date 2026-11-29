# Omega Funds Generator V2 — Independent Neon project migration

Date: 29 November 2026

## Scope and safeguards

- **Source database:** Neon project `neon-omega-bond` (`steep-breeze-22569740`), branch `omega-funds-v2-development` (`br-damp-pond-b9w3dda3`).
- **Destination database:** Neon project `neon-omega-funds-v2` (`morning-cell-31036541`), branch `main` (`br-gentle-sunset-bgskx5k2`).
- Both projects use Frankfurt (`aws-eu-central-1`), PostgreSQL 18, database `neondb`.
- **Not migrated:** `neon_auth` provider-managed system schema; the app uses Auth.js, not Neon Auth. The application public schema and all records were migrated.
- V1 `main` branch, original Neon project/branch and Blob store are untouched.
- The previous V2 branch is retained for rollback. Never delete it automatically.

## Completed copy and verification

The public application schema was rebuilt in the destination with exact column types, nullability and default expressions, and all rows transferred. Primary keys, unique constraints, check constraints, foreign keys, extra indexes and pgcrypto were restored.

| Check | Source | Destination |
|---|---:|---:|
| Tables | 28 | 28 |
| Columns | 167 | 167 |
| Data rows | 6,959 | 6,959 |
| Primary/unique/check/foreign-key constraints | 65 | 65 |
| Not-null constraints | 129 | 129 |
| Indexes | 34 | 34 |
| Custom triggers | 0 | 0 |
| Application RLS policies | 0 | 0 |
| pgcrypto extension | Installed | Installed |

The entire dataset was compared table by table using row counts and a sorted content digest of each JSON row. **All 28 table digests match.** No V1 or old V2 data was deleted or altered.

Notable copied content: 108 import references, 107 fund reconciliations, 107 factsheet records, 107 fund-performance records, and 6,314 fund-price points. No client policy records were present at migration time.

## Cutover application

Vercel project: `omega-funds-v2` (`prj_T1UBJImSQCF9K4OMppOOKBoSvTeO`).

The newly connected Neon integration uses custom prefix `V2_NEON_NEW` and supplies `V2_NEON_NEW_URL` (Production and Preview). The V2 runtime **does not fall back** to `DATABASE_URL`, which may still point to the legacy V2 branch.

Security checks accept only the new Neon compute endpoint:
`ep-shiny-sky-bgnavbf3.c-9.eu-central-1.aws.neon.tech`
or pooled `ep-shiny-sky-bgnavbf3-pooler.c-9.eu-central-1.aws.neon.tech`.

The Vercel build preflight fails closed if `V2_NEON_NEW_URL` is missing, the project identity is wrong, or the new database does not contain its required tables, imports and price history.

## Testing

Isolated test Sandbox: 21 + 127 existing tests and 33 V2 tests passed (181 total). TypeScript `tsc --noEmit` and `next build` passed. The independent database was verified through Neon SQL. Testing did not reveal or expose passwords.

## Remaining operational cleanup

1. After V2 Production deployment is READY and the build preflight passed, sign in and open the new Performance/Withdrawals screens. Use fictional data for a save/read/PDF acceptance test.
2. Remove the now unused original V2 `DATABASE_URL` from **omega-funds-v2 only**, if desired. Retain the new integration's `V2_NEON_NEW_URL`. Vercel's connector returned 403 when listing/editing project environment variables, so this deletion needs an authorised Vercel user.
3. Keep the old V2 Neon branch for a short observation period. Never change or delete V1.
4. Review the separate Neon's compute and storage quotas and production backups.

## Rollback

If the cutover build fails, Vercel will not promote that deployment; the existing Production deployment remains active. To roll back a successful cutover, redeploy the prior V2 commit `f1aae6fb6e3c1c2c6175907ff639345389eaa034`; it reads from the former V2 branch using `DATABASE_URL`. Check any new V2 data before rollback to avoid losing writes introduced after cutover.
