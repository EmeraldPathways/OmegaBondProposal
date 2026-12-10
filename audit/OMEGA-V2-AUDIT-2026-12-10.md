# Omega Funds V2 fund and report audit — 10 December 2026

## Current result

The audit covers all 107 names in the active fund register and records an individual evidence and status row for each in [fund-audit-2026-12-10.csv](fund-audit-2026-12-10.csv). The isolated audit database branch now has numeric asset allocations recorded for 106 funds. Of those, 83 are complete against an identified source, 22 are explicitly marked Proxy, and one is Partial with a 2.1% unresolved slice. One fund, Aviva AIMS Target Return Series B, remains 100% numerically unclassified because the Irish feeder's reconciled asset weights are not published. Its multi-strategy mandate and underlying asset types are documented separately.

The strict per-fund audit verdict is 84 Partial, 22 Proxy, 1 Needs Review, and 0 fully Verified across every requested dimension. Complete asset totals do not establish that class identity, region, GICS sectors, risk, holdings and weights are all verified. Missing figures remain missing; proxies are not treated as exact source holdings.

The active register contains 107 funds: 25 Aviva, 40 New Ireland, 14 Standard Life and 28 Zurich. There are 114 profile rows; seven are outside the active register and were not altered. Before release, the production branch `main` (`br-gentle-sunset-bgskx5k2`) matched the original baseline for all 107 active profile payloads and versions. All 107 active profiles now have explicit risk treatment on the isolated audit branch `omega-funds-v2-audit-2026-12-10` (`br-holy-hill-bgx5ygof`).

## Asset allocation coverage

“Complete” means that the numeric asset categories reconcile to 100% within the documented rounding tolerance. `Other` remains separate from `Unclassified`. Proxy rows contain explicit values derived from a mandate or a related chart, but remain excluded from sourced look-through totals until identity or class is confirmed.

| Asset status | Main branch before research | Isolated audit branch |
| --- | ---: | ---: |
| Complete source allocation | 60 | 83 |
| Partial / known undisclosed slice | 19 | 1 |
| Proxy / class or exact allocation not confirmed | 4 | 22 |
| 100% numerically unclassified | 24 | 1 |
| **Active funds** | **107** | **107** |

By provider on the audit branch:

| Provider | Complete | Partial | Proxy | Unclassified |
| --- | ---: | ---: | ---: | ---: |
| Aviva | 23 | 0 | 1 | 1 |
| New Ireland | 21 | 0 | 19 | 0 |
| Standard Life | 12 | 0 | 2 | 0 |
| Zurich | 27 | 1 | 0 | 0 |

The sole numeric-unclassified fund is **Aviva AIMS Target Return Series B**. Aviva's official material confirms a multi-strategy, cross-asset mandate and exposure types that include equities, bonds, money-market instruments, deposits and regulated funds. The underlying Luxembourg fund page does not provide a reconciled allocation for the Irish Series B feeder, which may hold extra cash. No weights have been inferred from that mandate.

The one Partial record is **Zurich Global Select Growth**. The audited candidate chart reports 2.1% `Other`, but the exact PDF title and share-class identity remain unresolved. The value is not re-labelled as a confirmed allocation.

## Regional, sector, risk and holdings coverage

Regional and sector figures are percentages of the equity sleeve unless the source explicitly states otherwise. The detailed CSV distinguishes source verification pending, partial `Other Equities`, proxy/client input, unavailable and not applicable.

| Dimension | Coverage across 107 funds |
| --- | --- |
| Equity geography | 30 complete as stored (source verification pending); 1 complete published equity-sleeve split where the fund asset weight is a proxy; 46 partial because published `Other Equities` is geographically undisclosed; 4 proxy/client-input splits; 11 N/A; 14 with no geographic split; 1 unknown because asset weights are undisclosed |
| Equity GICS sectors | 19 complete as stored (source verification pending); 6 partial/unspecified; 8 proxy/client input; 11 N/A; 62 unavailable/no published GICS split; 1 unknown because asset weights are undisclosed |
| Risk rating | 63 source-verified numeric ratings (with source, date and provenance); 10 qualitative provider ratings retained as text; 34 explicitly unverified and excluded from weighted risk. Aviva AIMS Series B remains unverified because its Irish series crosswalk is unresolved. |
| Top-ten names | 39 funds have names; 38 have at least ten, and one has eight |
| Top-ten weights | 22 profiles include 209 named weights; no weights were inferred |
| Fund-specific source URL | 87 URLs recorded in the CSV |
| Factsheet date | 98 dates recorded; 9 unavailable |
| Allocation reporting date | 37 actual dates recorded; 11 sources explicitly publish no numeric allocation date; 59 have no distinct allocation date in the evidence |

Bond-sector categories were not mapped into equity GICS sectors. Regional `Other Equities` remains undisclosed. Source print dates and allocation-as-of dates are kept distinct. Proxy and client-input data is clearly labelled and excluded from sourced regional, sector and asset totals.

## Provider research and new evidence

- **Aviva:** Three uploaded PDFs were checked separately by internal title and MoneyMate ID, including the corrected ESG 80 file. Source-backed profile changes cover 19 active funds. Published `Other` remains separate from unknown. Some older tables mix bond/cash categories with sector information; they were not re-labelled as GICS. The AIMS mandate is recorded, but its numeric allocation and exact Series B risk crosswalk remain unresolved.
- **New Ireland:** Eight current Fund Centre chart pages supplied reconciled asset percentages: BNY Mellon Global Real Return, Income and Growth, KBI Pension Managed, PBIS Exempt Dynamic, Passive IRIS Fund 2033, PruFund Growth, iFunds 3 and iFunds 5. Six charts report 31 October 2026 and the two iFunds pages report 30 October 2026. Seven are marked Proxy because the public chart does not establish the registered share class, series, charge basis or closed-fund crosswalk. Passive IRIS 2033 is an exact target-date title match. Original chart labels, class limitations and source URLs are retained in the profile evidence. Published regional information is retained only for the funds/pages that provide it; no equity GICS split was inferred. Three reviewed pages supply top-ten names without weights. [Chart evidence](new-ireland-chart-evidence-2026-12-10.json) and each proposed profile are preserved in this directory.
- **New Ireland mandate-only classifications:** Additional official pages and factsheets classify Ethical Equity, European Equity, Innovator, KBI Alternate Energy, Pension Innovator, Tech Indexed, Technology Indexed Fund and World Index (Unhedged) as equity-oriented. Their 100% equity figures remain Proxy, not published weights. The similarly named Alternative Energy Fund remains a separate profile. No unsupported region or sector percentages are included.
- **Zurich:** Official October 2026 SuperCAPP evidence reports 76% bonds, 20% equity and 4% cash as at 30 September and risk 2. Six archived exact-fund tables were staged, including Performance Fund's four bond rows. Listed property companies and REIT shares remain equity. Global Select Growth retains its 2.1% unresolved `Other` slice pending source identity review.
- **Standard Life:** Existing source-derived asset figures were retained; no proxy or adviser input was promoted to exact.

## Database staging and safety

Database project: `morning-cell-31036541`. The audit branch was forked from production `main`; production was not modified during research. A live row-by-row comparison found **107 active profile payloads** differ from production after risk verification was added: Aviva 25, New Ireland 40, Standard Life 14 and Zurich 28. Seven non-active/custom profile rows are outside the changeset. The proposed full before/after payloads and per-field differences are recorded in `prod-changeset-2026-12-10.json`. All changes are limited to active fund profiles; factsheets, customer information, saved reports, active register names and unrelated records are untouched.

The audit branch has recoverable research snapshots: 32 original audit rows, 9 pre-follow-up rows, 2 pre-date-correction rows, and 107 pre-risk-provenance rows. Production updates require matching active provider/name identity, the exact production payload and version captured in the proposed changeset, `is_custom=false`, and no adviser-approved review conflict. The production backup is taken immediately before the transaction; the transaction aborts if the affected row count or post-update values do not match the changeset.

## Application calculations and reports

Local code changes make missing values nullable, preserve explicit `Other`, show undisclosed amounts as unknown, distinguish Proxy/client input from sourced figures, prevent class-unsafe matching, and keep regional/sector percentages on their disclosed denominators. Numeric risk ratings are weighted only when present and valid; unknown values are never converted to zero. Proxy assets/geography/sectors are excluded from sourced look-through totals. PDF evidence sections identify proxy and mandate-only classifications.

Representative portfolio fixtures exercise all five report formats, including Full Dossier. A 107-fund Full Dossier fixture checks that no active fund disappears. Final local release checks on 10 December 2026 passed: `npm test` (127/127), V2/V3 suite (101/101), `npx next build`, and `npx tsc --noEmit`. The same test and build steps are configured in the Vercel production build.

## Outstanding review items

The CSV lists each fund's source, reporting dates, allocation totals, source status, region and GICS completeness, risk evidence, top-ten count, and outstanding issue. The remaining finance-data limits are:

- AIMS has no reconciled Irish Series B numeric asset split.
- Twenty-two profiles are Proxy, including seven current New Ireland chart mappings whose exact class/product identity is unresolved and other broad-mandate proxies.
- Zurich Global Select Growth has a 2.1% slice whose exact chart identity is unresolved.
- Regional and GICS coverage remains incomplete or unverified for many funds; top-ten weights are unavailable for most funds.
- Risk scales are qualitative, unverified, or class-mismatched for some funds; each issue is distinguished in the CSV.

Reports must continue to disclose these limits. The audit does not claim that all 107 profiles are exact, or that all requested holdings/geography/sector values are publicly available. The final proposed changeset includes 107 active profile rows, including explicit risk status; unavailable figures remain identified rather than inferred.
