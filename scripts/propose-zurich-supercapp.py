"""Build a reviewable SuperCAPP proposal from the October 2026 official PDF."""
import copy
import hashlib
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
rows = json.loads((root / 'audit/funds-baseline-2026-12-10.json').read_text())['rows']
old = next(row for row in rows if row['name'] == 'Zurich SuperCAPP')
assert old['version'] == 1 and old['payload']['Unclassified_Pct'] == 100
assert old['payload']['Risk_Rating'] == 2
new = copy.deepcopy(old['payload'])
new.update({
    'Equity_Pct':20, 'Bonds_Pct':76, 'Cash_Pct':4, 'Unclassified_Pct':0,
    'Reg_NorthAmerica_Pct':3/20*100,
    'Reg_Eurozone_Pct':12/20*100,
    'Reg_UK_Pct':2/20*100,
    'Reg_OtherEurope_Pct':3/20*100,
    'Asset_Basis':'Exact', 'Region_Basis':'Exact',
    'Factsheet_Date':'October 2026',
    'Allocation_As_Of':'30 September 2026',
    'Allocation_Source':'https://www.zurichlife.ie/DocArchive/servlet/DocArchServlet?docId=SI_SC_FF&docTag=',
    'Allocation_Status':'Asset sourced',
    'Allocation_Notes':('Official Zurich SuperCAPP Fund Factsheet, October 2026, page 2. '
                        'Asset distribution as at 30 September 2026: 76% Euro Bonds, '
                        '2% UK Equities, 3% Other Europe Equities, 3% North America Equities, '
                        '12% Euro Equities and 4% Cash. Geographic chart percentages use '
                        'the whole fund; divided by 20% equity to store equity-only regional '
                        'percentages. Risk 2 from page 1. No GICS sectors or weighted top-ten '
                        'holdings in the reviewed factsheet.'),
})
assert sum(new.get(k,0) for k in ('Equity_Pct','Bonds_Pct','Property_Pct','Alts_Pct','Cash_Pct','Other_Pct','Unclassified_Pct')) == 100
assert sum(new[k] for k in ('Reg_NorthAmerica_Pct','Reg_Eurozone_Pct','Reg_UK_Pct','Reg_OtherEurope_Pct','Reg_APAC_EM_Pct','Reg_Unsplit_Other_Pct')) == 100
change = {
    'fund_id':old['fund_id'], 'provider':'Zurich', 'registered_name':old['name'],
    'source_title':'SuperCAPP Fund', 'source_url':new['Allocation_Source'],
    'factsheet_date':'October 2026', 'allocation_as_of':'30 September 2026',
    'baseline_version':1,
    'baseline_payload_sha256':hashlib.sha256(json.dumps(old['payload'],sort_keys=True,separators=(',',':')).encode()).hexdigest(),
    'asset_total':100,
    'original_asset_distribution_pct_of_fund':{'Euro Bonds':76,'UK Equities':2,'Other Europe Equities':3,'North America Equities':3,'Euro Equities':12,'Cash':4},
    'proposed_payload':new,
}
out=root/'audit/proposed-zurich-supercapp-2026-12-10.json'
out.write_text(json.dumps({'status':'isolated_branch_staging_only','changes':[change]},indent=2)+'\n')
print(out)
