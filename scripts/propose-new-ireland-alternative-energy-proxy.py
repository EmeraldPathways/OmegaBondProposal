"""Prepare the New Ireland Alternative Energy proxy correction; no database access."""
import copy
import csv
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASELINE = ROOT / "audit/funds-baseline-2026-12-10.json"
OUT = ROOT / "audit/proposed-new-ireland-alternative-energy-proxy-2026-12-10.json"
URL = "https://fundcentre.newireland.ie/#factsheet/f-282-null/"
RISK_URL = "https://www.newireland.ie/investments/our-funds/"
NAME = "New Ireland Alternative Energy Fund"

data = json.loads(BASELINE.read_text())
row = next(r for r in data["rows"] if r["name"] == NAME)
old = row["payload"]
original = json.dumps(old, sort_keys=True, separators=(",", ":"))
proposed = copy.deepcopy(old)
proposed.update({
    "Factsheet_Date": "10 December 2026",
    "Asset_Basis": "Proxy",
    "Region_Basis": "Unsplit",
    "GICS_Basis": "Unsplit",
    "Equity_Pct": 100,
    "Bonds_Pct": 0,
    "Property_Pct": 0,
    "Alts_Pct": 0,
    "Cash_Pct": 0,
    "Other_Pct": 0,
    "Unclassified_Pct": 0,
    "Reg_NorthAmerica_Pct": None,
    "Reg_Eurozone_Pct": None,
    "Reg_UK_Pct": None,
    "Reg_OtherEurope_Pct": None,
    "Reg_APAC_EM_Pct": None,
    "Reg_Unsplit_Other_Pct": None,
    "GICS_IT_Pct": None,
    "GICS_Financials_Pct": None,
    "GICS_Industrials_Pct": None,
    "GICS_HealthCare_Pct": None,
    "GICS_ConsDisc_Pct": None,
    "GICS_CommSvcs_Pct": None,
    "GICS_ConsStaples_Pct": None,
    "GICS_Materials_Pct": None,
    "GICS_Energy_Pct": None,
    "GICS_Utilities_Pct": None,
    "GICS_RealEstate_Pct": None,
    "Risk_Rating": 6,
    "Risk_Rating_Source": RISK_URL,
    "Risk_Rating_Provenance": (
        "Official New Ireland risk-category listing identifies Alternative Energy as category 6; "
        "the current Fund Centre factsheets label the strategy High Risk."
    ),
    "Risk_Rating_Verified_On": "2026-12-10",
    "Top10": [
        "Cadence Design Systems Inc",
        "Carlisle Cos Inc",
        "First Solar Inc",
        "HA Sustainable Infrastructure Capital Inc",
        "Infineon Technologies AG",
        "Nextera Energy Inc",
        "Nextpower Inc",
        "NXP Semiconductors NV",
        "SSE PLC",
        "Vestas Wind Systems A/S",
    ],
    "Top10_As_Of": "30 October 2026",
    "Top10_Source": URL,
    "Allocation_Source": URL,
    "Allocation_As_Of": "Not published",
    "Allocation_Notes": (
        "The active register name omits the series. The official Fund Centre lists S4, S8 RP, S8 SP and S9; "
        "all four class pages identify the same KBI Global Energy Transition Fund, state the qualitative "
        "Asset Mix as Equities and show High Risk. Their latest common top-ten list is alphabetical, as at "
        "30 October 2026, with no weights. The live page publishes no numerical wrapper asset split, equity "
        "geography or GICS sector split. The stored 10 November PDF has an image asset-allocation chart, but "
        "its chart extractor failed and a visual review of that private stored PDF is still outstanding. Until "
        "that chart is verified, Equity_Pct=100 is a mandate proxy only, not a measured allocation, and is "
        "excluded from sourced look-through totals by Asset_Basis=Proxy. Series-specific charges differ, "
        "so the registered series remains unresolved. This record is distinct from New Ireland KBI Alternate Energy. "
        "Live factsheet generated 10 December 2026."
    ),
})

assert row["provider"] == "New Ireland"
assert proposed["Asset_Basis"] == "Proxy" and proposed["Equity_Pct"] == 100
assert sum(proposed[k] for k in (
    "Equity_Pct", "Bonds_Pct", "Property_Pct", "Alts_Pct", "Cash_Pct", "Other_Pct", "Unclassified_Pct"
)) == 100
assert len(proposed["Top10"]) == 10 and "ExactWeights" not in proposed

change = {
    "fund_id": row["fund_id"],
    "provider": row["provider"],
    "registered_name": row["name"],
    "source_title": "Alternative Energy Fund share classes S4, S8 RP, S8 SP and S9",
    "source_url": URL,
    "additional_source_url": RISK_URL,
    "source_factsheet": "New Ireland Fund Centre, generated 10 December 2026",
    "factsheet_date": "10 December 2026",
    "allocation_as_of": None,
    "holdings_as_of": "30 October 2026",
    "series_identity_resolved": False,
    "risk_label": "High Risk",
    "risk_numeric_verified": True,
    "published_asset_mix_label": "Equities",
    "published_numeric_asset_split": False,
    "uploaded_pdf_chart_visual_review": "Outstanding; stored PDF chart extraction failed; do not claim exact 100% equity until visually checked",
    "baseline_version": row["version"],
    "baseline_payload_sha256": hashlib.sha256(original.encode()).hexdigest(),
    "proposed_asset_basis": "Proxy",
    "proposed_equity_proxy_pct": 100,
    "proposed_payload": proposed,
}
OUT.write_text(json.dumps({"status": "isolated_branch_staging_only", "changes": [change]}, indent=2) + "\n")

# Keep the audit register aligned with this proposed audit-branch correction.
csv_path = ROOT / "audit/fund-audit-2026-12-10.csv"
with csv_path.open(newline="", encoding="utf-8-sig") as f:
    rows = list(csv.DictReader(f))
    fieldnames = rows[0].keys()
audit_row = next(r for r in rows if r["registered_fund_name"] == NAME)
audit_row.update({
    "source_title": "Alternative Energy Fund (multiple official series; registered series unresolved)",
    "asset_status": "Proxy",
    "equity_pct": "100.0",
    "bonds_pct": "0",
    "property_pct": "0",
    "alternatives_pct": "0",
    "cash_pct": "0",
    "published_other_pct": "0",
    "unclassified_pct": "0",
    "asset_total_pct": "100.0",
    "region_completeness": "Unavailable (no geographic split published)",
    "gics_completeness": "Unavailable (no GICS split published)",
    "risk_rating": "6",
    "risk_verification": "Official provider category 6 and current High Risk label",
    "source_factsheet": "New Ireland Fund Centre — Alternative Energy Fund",
    "source_url": URL,
    "candidate_source_url": "",
    "factsheet_date": "10 December 2026",
    "allocation_reporting_date": "Not published",
    "top10_count": "10",
    "status": "Proxy",
    "staged_in_audit_branch": "True",
    "outstanding_issues": (
        "Live page has no numerical asset split; stored 10 November PDF image allocation chart not visually checked; "
        "100% equity is a mandate "
        "proxy excluded from sourced totals; registered series is unresolved across S4/S8 RP/S8 SP/S9; "
        "different series charges; keep separate from KBI Alternate Energy; geography, GICS and holding weights unavailable"
    ),
})
with csv_path.open("w", newline="", encoding="utf-8-sig") as f:
    writer = csv.DictWriter(f, fieldnames=fieldnames)
    writer.writeheader()
    writer.writerows(rows)

print(f"Prepared one proxy changeset: {OUT}")
