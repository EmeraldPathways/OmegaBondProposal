"""Prepare a risk-rating correction for an unverified New Ireland fund; no database access."""
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NAME = "New Ireland KBI Alternate Energy"
OUT = ROOT / "audit/proposed-new-ireland-kbi-alternate-energy-risk-clear-2026-12-10.json"
URL = "https://www.newireland.ie/investments/our-funds/"

proposal = {
    "status": "isolated_branch_staging_only",
    "change": {
        "fund_id": "new-ireland-6df8e31c480b5765",
        "provider": "New Ireland",
        "registered_name": NAME,
        "expected_version": 2,
        "expected_current_risk_rating": 6,
        "expected_current_risk_source": URL,
        "proposed_risk_rating": None,
        "remove_fields": ["Risk_Rating_Source", "Risk_Rating_Provenance", "Risk_Rating_Verified_On"],
        "source_url": URL,
        "source_observation": (
            "The official category 6 list includes Alternative Energy Fund but not the exact registered name "
            "KBI Alternate Energy. No verified exact product/class page was located."
        ),
        "method": "Clear unverified rating until exact product identity is established; do not infer from similar name.",
    },
}
OUT.write_text(json.dumps(proposal, indent=2) + "\n")

csv_path = ROOT / "audit/fund-audit-2026-12-10.csv"
with csv_path.open(newline="", encoding="utf-8-sig") as f:
    rows = list(csv.DictReader(f))
    fieldnames = rows[0].keys()
row = next(r for r in rows if r["registered_fund_name"] == NAME)
row.update({
    "risk_rating": "",
    "risk_verification": "Not verified; exact product name absent from official risk list",
    "source_url": "",
    "staged_in_audit_branch": "True",
    "outstanding_issues": (
        "No exact official product or series match; stored rating 6 cleared on the audit branch pending identity "
        "verification; do not copy Alternative Energy Fund data; 100% asset mix remains unclassified; "
        "no fund-specific public URL or top-ten data recorded"
    ),
})
with csv_path.open("w", newline="", encoding="utf-8-sig") as f:
    writer = csv.DictWriter(f, fieldnames=fieldnames)
    writer.writeheader()
    writer.writerows(rows)

print(f"Prepared one risk-review changeset: {OUT}")
