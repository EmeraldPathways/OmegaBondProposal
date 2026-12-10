"""Read-only per-fund evidence audit from exported V2 fund/source rows.

Usage: python3 scripts/audit-v2-funds.py BASELINE SOURCE_TEXT SOURCE_METADATA PROPOSALS_CSV OUTPUT
All input JSON files are private snapshots. No client or policy records are read.
"""
import csv
import json
import re
import sys
from pathlib import Path

ASSETS = ('Equity_Pct', 'Bonds_Pct', 'Property_Pct', 'Alts_Pct',
          'Cash_Pct', 'Other_Pct', 'Unclassified_Pct')
REGIONS = ('Reg_NorthAmerica_Pct', 'Reg_Eurozone_Pct', 'Reg_UK_Pct',
           'Reg_OtherEurope_Pct', 'Reg_APAC_EM_Pct', 'Reg_Unsplit_Other_Pct')
GICS = ('GICS_IT_Pct', 'GICS_Financials_Pct', 'GICS_Industrials_Pct',
        'GICS_HealthCare_Pct', 'GICS_ConsDisc_Pct', 'GICS_CommSvcs_Pct',
        'GICS_ConsStaples_Pct', 'GICS_Materials_Pct', 'GICS_Energy_Pct',
        'GICS_Utilities_Pct', 'GICS_RealEstate_Pct')

def load(path):
    return json.loads(Path(path).read_text())

def total(profile, fields):
    return sum(float(profile.get(key) or 0) for key in fields)

def unknown_pct(profile):
    known = total(profile, ASSETS[:-1])
    explicit = float(profile.get('Unclassified_Pct') or 0)
    return max(explicit, max(0, 100-known))

def status(profile):
    if profile.get('Asset_Basis') == 'Proxy': return 'Proxy'
    if profile.get('Asset_Basis') == 'Client-Input': return 'Client-Input'
    unknown = unknown_pct(profile)
    if unknown >= 99.85: return 'Unclassified'
    if unknown > .15: return 'Partial'
    return 'Complete'

def equity_split(profile, keys, basis):
    equity = float(profile.get('Equity_Pct') or 0)
    unknown_assets = unknown_pct(profile)
    if not equity and unknown_assets < .15: return 'N/A (no disclosed equity)'
    known = total(profile, keys)
    # A provider may publish a complete regional composition for the equity
    # sleeve while leaving the fund's numeric equity weight undisclosed. Keep
    # that regional evidence visible without implying an absolute portfolio
    # exposure in the app calculation.
    if not equity and keys == REGIONS and basis == 'Exact' and abs(known-100) <= .2:
        return 'Complete (published equity-sleeve split; asset weight unknown)'
    if not equity and keys == GICS and basis == 'Unsplit':
        return 'Unavailable (no published GICS split)'
    if not equity: return 'Unknown (asset mix unavailable)'
    if basis in ('Proxy', 'Client-Input'): return 'Proxy / client input'
    if not known: return 'Unavailable'
    if keys == REGIONS and float(profile.get('Reg_Unsplit_Other_Pct') or 0) > .2:
        return 'Partial (published Other Equities region undisclosed)'
    if abs(known-100) <= .2 and (basis == 'Exact' or basis == 'Exact+Split'):
        return 'Complete (stored; source verification pending)'
    return 'Partial / unspecified'

def run(paths):
    baseline, source_text, source_metadata, proposal, output = paths
    funds = load(baseline)['rows']
    sources = {Path(s['filename']).stem.casefold(): s for s in load(source_text)}
    metadata = {Path(s['filename']).stem.casefold(): s for s in load(source_metadata)}
    changes = {x['fund_id']:x for path in proposal.split(',') for x in load(path)['changes']}
    chart_evidence = {x['registered_name']:x for x in
                      load(Path(baseline).parent/'new-ireland-chart-evidence-2026-12-10.json')['funds']}
    rows = []
    for fund in funds:
        key = fund['name'].casefold()
        doc, meta = sources.get(key), metadata.get(key)
        p = changes.get(fund['fund_id'], {}).get('proposed_payload', fund['payload'])
        staged = fund['fund_id'] in changes
        unknown = unknown_pct(p)
        asset_total = total(p, ASSETS)
        equity = float(p.get('Equity_Pct') or 0)
        region = equity_split(p, REGIONS, p.get('Region_Basis'))
        sector = equity_split(p, GICS, p.get('GICS_Basis'))
        risk = p.get('Risk_Rating')
        risk_from_source = meta.get('parsed_risk') if meta else None
        change = changes.get(fund['fund_id'], {})
        risk_check = ('Reviewed official provider source' if staged and
                      ('risk_numeric_verified' not in change or change.get('risk_numeric_verified') is True) else
                      'Official qualitative category; numeric mapping inferred' if staged else
                      'Matches extracted source' if risk is not None and
                      str(risk) == str(risk_from_source) else
                      'Missing' if risk is None else 'Stored; source verification pending')
        title = changes[fund['fund_id']]['source_title'] if staged else (doc or {}).get('title')
        issues = []
        if not doc and not p.get('Allocation_Source','').startswith('https://'):
            issues.append('No fund-specific public factsheet URL recorded')
        elif doc.get('warnings'): issues.extend(doc['warnings'])
        if title is None: issues.append('Internal title not confirmed by parser')
        elif not staged and (title.strip().upper()=='ASSURANCE' or
                             title.lower().startswith('full amc is applied')):
            issues.append('Parsed PDF title is a page header or body text; exact source identity unconfirmed')
        elif not staged and re.search(r'(?:Series\s*\d|\bS\d+\b|\(\d+\))',title,re.I) and not re.search(r'(?:Series\s*\d|\bS\d+\b|\(\d+\))',fund['name'],re.I):
            issues.append('PDF names a share class absent from the registered fund name; verify identity')
        if not p.get('Allocation_Source','').startswith('https://'):
            issues.append('Fund-specific public source URL not yet recorded')
        if not p.get('Allocation_As_Of'): issues.append('Asset table reporting date not separately recorded')
        if abs(asset_total-100)>.2: issues.append(f'Asset total {asset_total:.2f}% does not reconcile')
        if unknown>.15: issues.append(f'{unknown:.2f}% asset allocation undisclosed')
        if p.get('Asset_Basis') == 'Proxy':
            issues.append('Asset allocation is a mandate proxy, not a published numeric split')
        elif p.get('Asset_Basis') == 'Client-Input':
            issues.append('Asset allocation is client input and is not source-verified')
        candidate = chart_evidence.get(fund['name'], {})
        if candidate.get('review_reason'): issues.append(candidate['review_reason'])
        if fund['name']=='Aviva AIMS Target Return Series B':
            issues.append('Multi-strategy mandate does not disclose a reconciled asset split in stored factsheet')
        if fund['name']=='Zurich Global Select Growth':
            issues.append('Archived asset chart shows 2.1% Other, but exact PDF title/share-class identity needs review')
        if equity and region not in ('Complete (stored; source verification pending)',):
            issues.append('Equity geography incomplete or unverified')
        if equity and sector != 'Complete (stored; source verification pending)':
            issues.append('GICS equity sectors incomplete or based on proxy')
        if risk_check == 'Official qualitative category; numeric mapping inferred':
            issues.append('Official page reports a qualitative risk band; numeric 1-7 value is not published')
        elif risk_check not in ('Reviewed official provider source','Matches extracted source'):
            issues.append('Provider risk rating unverified')
        if not p.get('Top10'): issues.append('Top-10 holdings/weights not recorded')
        if staged and risk_check == 'Reviewed official provider source':
            issues = [i for i in issues if i not in ('Provider risk rating unverified',)]
        # A sourced asset table plus previously stored sector percentages is not
        # an independent verification of every dimension.
        full = staged and changes[fund['fund_id']].get('all_dimensions_verified',False) and status(unknown)=='Complete' and not issues
        has_public_source = p.get('Allocation_Source','').startswith('https://')
        verdict = ('Verified' if full else 'Needs Review' if unknown>=99.85 or (not doc and not has_public_source) else
                   'Proxy' if p.get('Asset_Basis')=='Proxy' else 'Partial')
        rows.append({
            'fund_id':fund['fund_id'], 'provider':fund['provider'],
            'registered_fund_name':fund['name'], 'source_title':title or '',
            'asset_status':status(p), 'equity_pct':p.get('Equity_Pct',0),
            'bonds_pct':p.get('Bonds_Pct',0), 'property_pct':p.get('Property_Pct',0),
            'alternatives_pct':p.get('Alts_Pct',0), 'cash_pct':p.get('Cash_Pct',0),
            'published_other_pct':p.get('Other_Pct',0), 'unclassified_pct':unknown,
            'asset_total_pct':round(asset_total,4),
            'region_completeness':region, 'gics_completeness':sector,
            'risk_rating':risk if risk is not None else '', 'risk_verification':risk_check,
            'source_factsheet':change.get('source_factsheet') or (doc or {}).get('filename',''),
            'source_url':p.get('Allocation_Source',''),
            'candidate_source_url':candidate.get('url',''),
            'factsheet_date':p.get('Factsheet_Date',''),
            'allocation_reporting_date':p.get('Allocation_As_Of',''),
            'source_import_id':(doc or {}).get('import_id',''),
            'top10_count':len(p.get('Top10') or []),
            'status':verdict,'staged_in_audit_branch':staged,
            'outstanding_issues':'; '.join(dict.fromkeys(issues))})
    assert len(rows)==107 and len({r['fund_id'] for r in rows})==107
    with open(output,'w',newline='',encoding='utf-8-sig') as file:
        writer=csv.DictWriter(file,fieldnames=rows[0].keys()); writer.writeheader(); writer.writerows(rows)
    from collections import Counter
    print(json.dumps({'funds':len(rows),'asset_status':dict(Counter(r['asset_status'] for r in rows)),
        'verification_status':dict(Counter(r['status'] for r in rows)),
        'by_provider':{name:dict(Counter(r['asset_status'] for r in rows if r['provider']==name))
                       for name in sorted({r['provider'] for r in rows})},
        'staged_source_reviews':sum(r['staged_in_audit_branch'] for r in rows)},indent=2))

if __name__ == '__main__':
    if len(sys.argv)!=6: sys.exit(__doc__)
    run(sys.argv[1:])
