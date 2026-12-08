# Omega Funds Generator V3 — Fund Profiles, HTML Calculation Parity & Saved Client Reports

## Requirements implemented
- Recreate the supplied **Editing: Prisma 3** fund editor layout:
  - Existing fund dropdown or Create Brand New Fund
  - JSON/CSV factsheet quick-paste with Auto-Fill Form
  - Provider, cleaned fund name, factsheet date, risk (1–7)
  - Asset/Region/GICS basis and optional comma-separated Top-10 companies
  - 5-field total asset mix, 6-field regional equity split and 11-field GICS sector split
  - Sum-to-100 indicators, three Normalize 100% controls, Cancel and Save Fund to Library
- Use new **V2-only** public.v3_fund_profiles with optimistic version updates. Keep 107 active fund names, performance history and V1 independent. Added custom funds are returned by the V3 fund catalogue, without changing historical fund IDs.
- Fund profiles are editable from Fund Library and Performance > Fund Matching. Unprofiled holdings are shown as Un-split rather than attributed to an invented asset class.
- Return to the *Omega_App_Clean.html* financial calculation conventions: net invested = total contributions − withdrawals; net gain = current balance − net invested; net-capital cumulative % = gain / net invested × 100 for net invested > 0; otherwise Capital Recovered. Maintain explicit caveat that this is not time-weighted or annualised.
- Implement weighted fund risk, asset split, regional equity and GICS sector look-through, exact-value Top-10 company exposures only when weights are supplied; joint ownership split 50/50 option; policy-fund consolidation and product/provider performance groupings.
- Original Omega logo, maroon/gold/white styling and compact tables applied to A4: four-page Full Dossier (regions, GICS + Top10, risk + holdings, cumulative performance) or two-page Performance + Holdings.
- Client portfolio saved/recalled from public.v3_portfolio_imports. Persistent report history saved as **immutable PDF bytes plus source snapshot** in public.v3_report_snapshots. Each report can be re-opened/downloaded after fund profiles change.
- Separate project Neon credentials remain required; authentication, same-origin POST and input-size checks apply to all mutations and PDF creation.

## Reference pages and screen
- Uploaded editor screenshot: quick paste; provider/name/date/risk; basis selects; Top-10; asset, region and GICS controls.
- Uploaded four-page PDF: p1 asset allocation and regions; p2 sectors and Top-10; p3 weighted risk and consolidated holdings; p4 cumulative policy and provider/product performance.
- Original HTML source code is the calculation reference, rather than introducing Modified Dietz at this stage.

## Security and source fidelity
- New tables only in the independently isolated **omega-funds-v2** Neon project. V1 database and V1 main GitHub branch remain unchanged.
- Fund profile source data is adviser-entered; the report notes proxy/client-input basis. Where only Top-10 names exist, no monetary company holding amount is fabricated.
- Saved report snapshots are immutable and can be retrieved only after existing single-adviser authentication. Do not send customer records to logging or test fixtures.
- Original Excel workbook bytes are not retained by the existing import preview endpoint; verified parsed client holdings and policy figures are held by client records.
- Older V2 investment case records are not deleted.

## Checks
- 21 legacy + 127 existing Proposal/fund tests.
- 54 V2/V3 investment, fund editor, look-through, PDF and archive tests.
- **202 automated tests passed** in isolated test sandbox, 0 failures.
- TypeScript check and Next.js production-style build passed.
- A 29-holding/11-policy dossier PDF test confirmed four A4 pages; 29 holdings in Performance-only mode confirmed two A4 pages.
- Production preflight requires 31 application tables, including the dedicated V3 fund profile and report history tables.

## Release / rollback
- Deployment target: Vercel project `omega-funds-v2`, branch `v2-development` only. Never deploy or merge into V1 `main`.
- Retain the previous V2 Production deployment. If needed, revert only V2 code; existing V3 records are retained.
- Real signed-in browser upload/edit/save/report-retrieval acceptance checks remain outstanding after release.
