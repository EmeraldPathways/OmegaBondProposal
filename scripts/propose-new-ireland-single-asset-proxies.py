"""Prepare documented single-asset mandate proxies; this script never connects to Neon."""
import copy, csv, hashlib, json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
baseline=json.loads((ROOT/'audit/funds-baseline-2026-12-10.json').read_text())
rows={r['name']:r for r in baseline['rows']}
indexed=json.loads((ROOT/'audit/proposed-new-ireland-indexed-all-equity-2026-12-10.json').read_text())['changes'][0]
source='https://www.newireland.ie/broker/sustainableinvesting/'
our_funds='https://www.newireland.ie/investments/our-funds/'
fundcentre='https://fundcentre.newireland.ie/#factsheet/f-600-null/'
specs=[
 ('New Ireland Ethical Equity','Ethical Equity Fund',source,'Official New Ireland sustainability disclosures classify Ethical Equity Fund as Equities. Registered class not stated; 100% Equity is a broad-mandate Proxy, not a published allocation.'),
 ('New Ireland Euopean Equity','European Equity Fund',our_funds,'Official New Ireland fund list names European Equity Fund in its high-risk equity-fund list. Registered spelling differs and share class is unresolved; 100% Equity is a broad-mandate Proxy, not a published allocation.'),
 ('New Ireland Indexed All Equity','Indexed All Equity Fund',fundcentre,"Official Fund Centre calls its asset mix 'Equity based' and publishes no numeric asset weight. 100% Equity is a mandate Proxy, not an exact allocation. The documented equity-sleeve geography is retained separately."),
 ('New Ireland Technology Indexed Fund','Technology Indexed Fund',our_funds,'Official New Ireland fund list names Technology Indexed Fund in its high-risk equity-fund list. 100% Equity is a broad-mandate Proxy, not a published allocation; no regional or GICS split is inferred.'),
 ('New Ireland World Index (Unhedged)','World Index Fund (Unhedged)',source,'Official New Ireland sustainability disclosures classify World Index Fund (Unhedged) as Equities. Registered title variant/share class not stated; 100% Equity is a broad-mandate Proxy, not a published allocation.'),
]
changes=[]
for name,title,url,note in specs:
    row=rows[name]
    p=copy.deepcopy(indexed['proposed_payload'] if name=='New Ireland Indexed All Equity' else row['payload'])
    oldhash=hashlib.sha256(json.dumps(p,sort_keys=True,separators=(',',':')).encode()).hexdigest()
    p.update({'Asset_Basis':'Proxy','Equity_Pct':100,'Bonds_Pct':0,'Property_Pct':0,'Alts_Pct':0,'Cash_Pct':0,'Other_Pct':0,'Unclassified_Pct':0,
              'GICS_Basis':'Unsplit','GICS_IT_Pct':None,'GICS_Financials_Pct':None,'GICS_Industrials_Pct':None,'GICS_HealthCare_Pct':None,'GICS_ConsDisc_Pct':None,'GICS_CommSvcs_Pct':None,'GICS_ConsStaples_Pct':None,'GICS_Materials_Pct':None,'GICS_Energy_Pct':None,'GICS_Utilities_Pct':None,'GICS_RealEstate_Pct':None,
              'Allocation_Source':url,'Allocation_As_Of':'Not published','Allocation_Status':'Proxy','Allocation_Notes':note+' Checked 10 December 2026. Proxy exposure is excluded from source-derived allocation, regional and sector totals.'})
    if name!='New Ireland Indexed All Equity':
        p['Region_Basis']='Unsplit'
        for key in ('Reg_NorthAmerica_Pct','Reg_Eurozone_Pct','Reg_UK_Pct','Reg_OtherEurope_Pct','Reg_APAC_EM_Pct','Reg_Unsplit_Other_Pct'): p[key]=None
    current_version=indexed['baseline_version']+1 if name=='New Ireland Indexed All Equity' else row['version']
    changes.append({'fund_id':row['fund_id'],'provider':'New Ireland','registered_name':name,'source_title':title,'source_url':url,'baseline_version':current_version,'baseline_payload_sha256':oldhash,'asset_basis':'Proxy','equity_pct':100,'unclassified_pct':0,'evidence_note':note,'proposed_payload':p})
out=ROOT/'audit/proposed-new-ireland-single-asset-proxies-2026-12-10.json'
out.write_text(json.dumps({'status':'isolated_branch_staging_only','changes':changes},indent=2)+'\n')
csvpath=ROOT/'audit/fund-audit-2026-12-10.csv'
with csvpath.open(newline='',encoding='utf-8-sig') as f: audit=list(csv.DictReader(f)); fields=audit[0].keys()
for c in changes:
    r=next(r for r in audit if r['registered_fund_name']==c['registered_name']); p=c['proposed_payload']
    for k in ('equity_pct','bonds_pct','property_pct','alternatives_pct','cash_pct','published_other_pct','unclassified_pct'): pass
    r.update({'source_title':c['source_title'],'asset_status':'Proxy','equity_pct':'100','bonds_pct':'0','property_pct':'0','alternatives_pct':'0','cash_pct':'0','published_other_pct':'0','unclassified_pct':'0','asset_total_pct':'100','source_url':c['source_url'],'allocation_reporting_date':'Not published','status':'Proxy','staged_in_audit_branch':'True','outstanding_issues':c['evidence_note']+' No numerical allocation or exact share-class evidence published; proxy excluded from sourced calculations.'})
    if c['registered_name']=='New Ireland Indexed All Equity': r['region_completeness']='Complete (published equity-sleeve split; asset weight is proxy)'
with csvpath.open('w',newline='',encoding='utf-8-sig') as f:
    w=csv.DictWriter(f,fieldnames=fields); w.writeheader(); w.writerows(audit)
print(f'Prepared {len(changes)} reviewable proxies at {out}')
