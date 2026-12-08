# Omega Funds Generator — V3 Performance Milestone

## Scope
V3 is developed **within the existing V2 project**, V2 Neon database and V2 private file environment. The original V1 application is not changed.

### Source specification
- Layout reference: `Omega_App_Clean.html`, especially cards **1. Client & Report Settings**, **2A. Holdings**, **2B. Performance Data**, and **3. Fund Matching & Verification**.
- Workbook specification: `Portfolio Allocation 03.12.26.xlsx`, with exactly two sheets, **Holdings** and **Performance**.
- PDF visual reference: the existing Omega-branded Proposal/Performance PDFs, **not** the HTML print CSS. Only compact row spacing and tables are adopted from the HTML.

### V3 workflow
1. Upload one XLSX file (maximum 2.5 MB). Authenticated server-side ExcelJS parsing reads Holdings (provider, owner, policy, fund, value) and Performance (provider, owner, policy, type, start date, invested, withdrawn, current value). Excel date serials and dates are supported. Original binary is **not retained** by the preview/import endpoint.
2. Enter client name and report valuation date. Preview compact policy and holding tables.
3. Match holdings by exact provider and fund name to **the active fund universe from the V2 Neon database**, not a hard-coded list. Unmatched rows require an adviser selection.
4. Reconcile holdings values to performance-sheet policy current values. Missing and provisional policy numbers, provider mismatches, and differences remain visible. Fund/library matching alone does not establish look-through correctness.
5. Review total invested, total withdrawn, net invested, current value and net euro gain/loss. **Withdrawals are within Performance** and can be edited per policy.
6. Save/reopen client portfolio snapshots in the new V2-only table `public.v3_portfolio_imports` with optimistic versioning. The existing `v2_investment_cases` table is not modified or deleted.
7. Generate and download a two-page A4 PDF using the existing Omega branding, header, regulatory footer and compact 29-row holdings table. A source-reconciliation warning is included in the PDF if values differ.

### Financial calculation boundaries
The supplied workbook has **cumulative totals** for investments and withdrawals, not the dates of each external cash flow. From this data, the euro cash gain is:

`gain = current policy value − (total invested − total withdrawn)`

This is a cash gain, not a time-weighted return or a Modified Dietz return. The panel and PDF **do not show a percentage return** without dated cash-flow evidence. Further investments are included within the workbook's total invested; future contributions must not be inferred.

Unverified regional/sector/Top 10 look-through and Full Dossier formats are shown as **unavailable**, not populated with estimates. These remain subsequent V3 work once the fund-level evidence has been validated.

### Safety
- V1 main, original Neon project and Blob store are untouched.
- V3 read/write and PDF API routes require the existing single adviser login; mutating routes check origin, payload structure and size, and confirm the isolated V2 database.
- Client files are not baked into source code, examples or tests; all tests use fictional records.
- Vercel preflight now requires the V3 table in the separate V2 Neon project.

### Acceptance checks
- Current source workbook: 29 holdings and 11 policies; the application must flag rather than conceal any difference between their current-value totals.
- Automated suites: existing Proposal/fund tests, V2 calculations, V3 two-sheet ExcelJS parsing, V3 UI and A4 PDF rendering. 
- A 29-holding PDF has a two-page pagination regression test.
- Authenticated Production save/reopen and workbook upload require adviser acceptance testing after release.

### Deployment
Commit to `v2-development` only; produce a single V2 Production deployment once automated tests and Vercel preflight pass. Retain the previous V2 deployment for rollback.
