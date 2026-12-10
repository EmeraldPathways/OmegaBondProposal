"""Prepare additive, reviewable New Ireland changes from official chart evidence.

This script does not connect to a database. The approved rows remain untouched.
"""
import copy
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
current = json.loads((ROOT / 'audit/new-ireland-pre-followup-2026-12-10.json').read_text())
evidence = json.loads((ROOT / 'audit/new-ireland-chart-evidence-2026-12-10.json').read_text())
funds = {row['fund_name']: row for row in current['rows']}

def sha(payload):
    return hashlib.sha256(json.dumps(payload, sort_keys=True, separators=(',', ':')).encode()).hexdigest()

def rsum(items):
    return round(sum(items.values()), 6)

changes = []
for source in evidence['funds']:
    assets = source['assets']
    regions = source['equity_regions']
    assert abs(rsum(assets)-100) <= .2, source['source_title']
    if regions:
        assert abs(rsum(regions)-100) <= .2, source['source_title']
    if not source['stage']:
        continue
    original = funds[source['registered_name']]
    p = original['payload']
    assert original['provider'] == 'New Ireland'
    already_staged = p.get('Allocation_Source') == source['url']
    if already_staged:
        current_asset_total=sum(float(p.get(k) or 0) for k in ('Equity_Pct','Bonds_Pct','Property_Pct','Alts_Pct','Cash_Pct','Other_Pct','Unclassified_Pct'))
        assert p.get('Asset_Basis') == 'Exact' and abs(current_asset_total-100) <= .2
    else:
        assert p.get('Asset_Basis') == 'Unsplit' and p.get('Unclassified_Pct') == 100
    risk_rank = {'Very Low Risk':1,'Low Risk':2,'Low to Medium Risk':3,
                 'Medium Risk':4,'Medium to High Risk':5,'High Risk':6,
                 'Very High Risk':7}
    assert p.get('Risk_Rating') == risk_rank[source['risk_label']]
    region_values = ({
        'Reg_NorthAmerica_Pct': regions.get('North American', 0),
        'Reg_Eurozone_Pct': regions.get('Other Eurozone', 0)+regions.get('Irish', 0),
        'Reg_UK_Pct': regions.get('UK', 0),
        'Reg_OtherEurope_Pct': regions.get('Other European', 0),
        'Reg_APAC_EM_Pct': sum(regions.get(k, 0) for k in ('Other Pacific Basin','Japanese','Emerging Market')),
        'Reg_Unsplit_Other_Pct': regions.get('Other Equities', 0),
    } if regions else {key: None for key in (
        'Reg_NorthAmerica_Pct','Reg_Eurozone_Pct','Reg_UK_Pct',
        'Reg_OtherEurope_Pct','Reg_APAC_EM_Pct','Reg_Unsplit_Other_Pct')})
    gics_unknown = {key: None for key in (
        'GICS_IT_Pct','GICS_Financials_Pct','GICS_Industrials_Pct',
        'GICS_HealthCare_Pct','GICS_ConsDisc_Pct','GICS_CommSvcs_Pct',
        'GICS_ConsStaples_Pct','GICS_Materials_Pct','GICS_Energy_Pct',
        'GICS_Utilities_Pct','GICS_RealEstate_Pct')}
    proposed = copy.deepcopy(p)
    proposed.update({
        'Equity_Pct': assets.get('Equities', 0),
        'Bonds_Pct': sum(assets.get(k, 0) for k in ('Bonds','Government Bonds','Corporate Bonds','High Yield Bonds','Fixed Interest')),
        'Property_Pct': assets.get('Property', 0),
        'Alts_Pct': sum(assets.get(k, 0) for k in ('Alternative Investments','Alternatives','Commodities','Private Equity','Infrastructure')),
        'Cash_Pct': assets.get('Cash', 0),
        'Other_Pct': assets.get('Other', 0),
        'Unclassified_Pct': 0,
        'Asset_Basis': 'Exact',
        'Region_Basis': 'Unsplit' if not regions or regions.get('Other Equities', 0) > .2 else 'Exact',
        **region_values,
        **gics_unknown,
        'GICS_Basis': 'Unsplit',
        'Factsheet_Date': source.get('factsheet_date', p.get('Factsheet_Date','N/A')),
        'Allocation_Source': source['url'],
        'Allocation_As_Of': source.get('allocation_as_of','31 October 2026'),
        'Allocation_Status': 'Asset sourced',
        'Allocation_Notes': (
            'Official New Ireland Fund Centre asset split as of '+source.get('allocation_as_of','31 October 2026')+'. '
            'Original source categories are retained in the audit evidence. Government and corporate bonds are '
            'mapped to Bonds; Commodities and Infrastructure are mapped to Alternatives because Omega has no '
            'separate fields for those source categories. No published Other allocation was shown. '
            + ('Published regional percentages use the equity sleeve; Other Equities remains geographically undisclosed. '
               if regions and regions.get('Other Equities',0)>.2 else
               'The reviewed page did not publish equity geography; all regional exposure remains unclassified. ')
            + 'No GICS equity sector percentages or weighted top-ten holdings were published. The provider shows '
            + source['risk_label'] + '; the stored numeric 1–7 rating is retained, with ordinal correspondence inferred '
            + 'from the provider band rather than numerically stated on this page.'),
    })
    assert abs(sum(proposed[k] for k in ('Equity_Pct','Bonds_Pct','Property_Pct','Alts_Pct','Cash_Pct','Other_Pct','Unclassified_Pct'))-100) <= .2
    if regions:
        assert abs(sum(proposed[k] for k in ('Reg_NorthAmerica_Pct','Reg_Eurozone_Pct','Reg_UK_Pct','Reg_OtherEurope_Pct','Reg_APAC_EM_Pct','Reg_Unsplit_Other_Pct'))-100) <= .2
    changes.append({
        'fund_id':original['fund_id'], 'provider':'New Ireland',
        'registered_name':original['fund_name'], 'source_title':source['source_title'],
        'source_url':source['url'], 'factsheet_date':proposed.get('Factsheet_Date','N/A'),
        'allocation_as_of':'31 October 2026',
        'baseline_version':original['version'],
        'baseline_payload_sha256':sha(p),
        'asset_total':rsum(assets),
        'original_categories':assets,
        'original_equity_geography':regions,
        'risk_label':source['risk_label'],
        'risk_numeric_verified':source.get('risk_numeric_verified',False),
        'proposed_payload':proposed
    })

assert len(changes) == sum(bool(x['stage']) for x in evidence['funds'])
out = ROOT / 'audit/proposed-new-ireland-2026-12-10.json'
out.write_text(json.dumps({'status':'isolated_branch_staging_only','changes':changes},indent=2)+'\n')
print(f'Prepared {len(changes)} changes: {out}')
