"""Build a reviewable New Ireland Water Fund proxy update; no database access."""
import copy
import csv
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASELINE = ROOT / "audit/funds-baseline-2026-12-10.json"
OUT = ROOT / "audit/proposed-new-ireland-water-proxy-2026-12-10.json"
URL = "https://fundcentre.newireland.ie/#factsheet/f-267-null/"
NAME = "New Ireland KBI Water"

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
    "Risk_Rating_Source": URL,
    "Risk_Rating_Provenance": "Official New Ireland Fund Centre factsheet: selected level 6 marker and High Risk label",
    "Risk_Rating_Verified_On": "2026-12-10",
    "Top10": [
        "American Water Works Company Inc",
        "Core & Main Inc",
        "Ecolab Inc",
        "IDEX Corp",
        "Pentair Plc",
        "Severn Trent PLC",
        "Siteone Landscape Supply Inc",
        "Veolia Environnement SA",
        "Veralto Corp",
        "Xylem Inc",
    ],
    "Allocation_Source": URL,
    "Allocation_As_Of": "Not published",
    "Allocation_Status": "Partial source",
    "Allocation_Notes": (
        "Official New Ireland Fund Centre page identifies the underlying investment as the KBI Water Fund, "
        "managed by KBI Global Investors. Its qualitative Asset Mix field says Equities but does not publish "
        "a numerical asset split. Equity_Pct=100 is a mandate proxy only, not a published allocation, and is "
        "excluded from sourced look-through totals by Asset_Basis=Proxy. No numeric geographic or GICS sector "
        "split is published. The page lists these ten holdings alphabetically as at 30 October 2026, without "
        "weights. Factsheet generated 10 December 2026."
    ),
})
proposed.pop("Allocation_Status", None)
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
    "source_title": "Water Fund",
    "source_url": URL,
    "source_factsheet": "New Ireland Fund Centre — Water Fund",
    "factsheet_date": "10 December 2026",
    "allocation_as_of": None,
    "holdings_as_of": "30 October 2026",
    "risk_label": "High Risk",
    "risk_numeric_verified": True,
    "baseline_version": row["version"],
    "baseline_payload_sha256": hashlib.sha256(original.encode()).hexdigest(),
    "asset_total": 100,
    "asset_basis": "Proxy",
    "published_asset_mix_label": "Equities",
    "published_numeric_asset_split": False,
    "proposed_payload": proposed,
}
OUT.write_text(json.dumps({"status": "isolated_branch_staging_only", "changes": [change]}, indent=2) + "\n")

# Keep the audit register aligned with this proposed audit-branch update.
csv_path = ROOT / "audit/fund-audit-2026-12-10.csv"
with csv_path.open(newline="", encoding="utf-8-sig") as f:
    rows = list(csv.DictReader(f))
    fieldnames = rows[0].keys()
audit_row = next(r for r in rows if r["registered_fund_name"] == NAME)
audit_row.update({
    "source_title": "Water Fund",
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
    "risk_verification": "Reviewed against official New Ireland 1–7 marker (level 6, High Risk)",
    "source_factsheet": "New Ireland Fund Centre — Water Fund",
    "source_url": URL,
    "candidate_source_url": "",
    "factsheet_date": "10 December 2026",
    "allocation_reporting_date": "",
    "top10_count": "10",
    "status": "Proxy",
    "staged_in_audit_branch": "True",
    "outstanding_issues": (
        "No numerical asset split; 100% equity is a mandate proxy only and is excluded from sourced totals; "
        "no geographic or GICS split or top-ten holding weights published"
    ),
})
for audit_fund in rows:
    if audit_fund["status"] == "Proxy":
        audit_fund["asset_status"] = "Proxy"
with csv_path.open("w", newline="", encoding="utf-8-sig") as f:
    writer = csv.DictWriter(f, fieldnames=fieldnames)
    writer.writeheader()
    writer.writerows(rows)

print(f"Prepared one proxy changeset: {OUT}")
