"""Prepare six source-specific Zurich corrections from archived official PDFs."""
import copy
import hashlib
import json
import re
from pathlib import Path

root=Path(__file__).resolve().parents[1]
base={x['name']:x for x in json.loads((root/'audit/funds-baseline-2026-12-10.json').read_text())['rows']}
sources={x['filename'][:-4]:x for x in json.loads((root.parent/'audit_source/source-text-2026-12-10.json').read_text())}
# Values are the asset-distribution rows, not a sector or regional chart.
reviewed={
 'Zurich Eurozone Equity':('Eurozone Equity Fund','https://www.zurich.ie/funds/fund-products/equity-funds/european-equity-funds/eurozone-equity/','30 September 2026',{'Equity_Pct':96.7,'Cash_Pct':2.6,'Other_Pct':0.7},'French, German, Dutch, Spanish, Italian, Finnish, Irish, Austrian, Belgian and Portuguese Equities; Money Market 2.6%; Other 0.7%'),
 'Zurich Indexed Emerging Mkts Equity':('Indexed Emerging Markets Equity Fund (BlackRock)','https://www.zurich.ie/funds/fund-products/equity-funds/emerging-market-equity-funds/indexed-emerging-markets-equity/','31 August 2026',{'Equity_Pct':94.8,'Other_Pct':5.2},'Taiwanese, South Korean, Chinese, Indian, Brazilian, South African, Saudi Arabian, Mexican, Emirian, Polish and Thai Equities; Other 5.2%'),
 'Zurich Indexed European ExUK Property':('Indexed European (Ex-UK) Property Fund','https://www.zurich.ie/funds/fund-products/property/property-funds/indexed-european-ex-uk-property/','30 September 2026',{'Equity_Pct':98.5,'Cash_Pct':0.8,'Other_Pct':0.7},'Listed property-company equities by country; Money Market 0.8%; Other 0.7%. Listed REIT shares remain equities, not direct property.'),
 'Zurich Indexed Global Equity':('Indexed Global Equity Fund (BlackRock)','https://www.zurich.ie/funds/fund-products/equity-funds/global-equity-funds/indexed-global-equity/','31 August 2026',{'Equity_Pct':96.6,'Other_Pct':3.4},'Listed country equities 96.6%; Other 3.4%'),
 'Zurich International Equity':('International Equity Fund','https://www.zurich.ie/funds/fund-products/equity-funds/global-equity-funds/international-equity/','30 September 2026',{'Equity_Pct':99.8,'Cash_Pct':0.2},'North American, Eurozone, Japanese, Asia Pacific ex Japan, UK and other European Equities 99.8%; Cash 0.2%'),
 'Zurich Performance':('Performance Fund','https://www.zurich.ie/funds/fund-products/multi-assets/managed-funds/performance/','30 September 2026',{'Equity_Pct':79.8,'Bonds_Pct':19.4,'Cash_Pct':0.3,'Other_Pct':0.5},'Equities 79.8%; Eurozone Government Fixed Interest 13.7%; Eurozone Corporate Fixed Interest 3.9%; North American Corporate Fixed Interest 1.2%; UK Corporate Fixed Interest 0.6%; Cash 0.3%; Other 0.5%')
}
changes=[]
for name,(title,url,asof,alloc,original) in reviewed.items():
    old=base[name];doc=sources[name];content=doc['source_text']
    assert old['provider']=='Zurich' and 'Unclassified_Pct' in old['payload']
    assert title in content.replace('\n',' ') or (name=='Zurich Indexed European ExUK Property' and 'Indexed European (Ex-UK) Property' in content)
    match=re.search(r'The Fund has a risk rating of\s*([1-7])',content)
    assert match and int(match.group(1))==old['payload']['Risk_Rating'],name
    assert abs(sum(alloc.values())-100)<.2,name
    new=copy.deepcopy(old['payload'])
    new.update({k:0 for k in ('Equity_Pct','Bonds_Pct','Property_Pct','Alts_Pct','Cash_Pct','Other_Pct','Unclassified_Pct')})
    new.update(alloc)
    new.update({'Asset_Basis':'Exact','Factsheet_Date':'October 2026',
        'Allocation_As_Of':asof,'Allocation_Source':url,'Allocation_Status':'Asset sourced',
        'Allocation_Notes':('Archived, exact-title Zurich factsheet asset distribution, as at '+asof+
                            '. Published asset rows: '+original+'. Published Other is separate from unknown. '
                            'Source file identity is retained by SHA-256 and import ID in the audit proposal. '
                            'No figures from a sector or geography chart were added to the asset mix.')})
    changes.append({'fund_id':old['fund_id'],'provider':'Zurich','registered_name':name,
      'source_title':title,'source_url':url,'factsheet_date':'October 2026',
      'allocation_as_of':asof,'original_asset_categories':original,
      'source_import_id':doc['import_id'],'source_sha256':doc['sha256'],
      'asset_total':sum(alloc.values()),'baseline_version':old['version'],
      'baseline_payload_sha256':hashlib.sha256(json.dumps(old['payload'],sort_keys=True,separators=(',',':')).encode()).hexdigest(),
      'proposed_payload':new})
assert len(changes)==6
out=root/'audit/proposed-zurich-partial-2026-12-10.json'
out.write_text(json.dumps({'status':'isolated_branch_staging_only','changes':changes},indent=2)+'\n')
for item in changes:print(item['registered_name'],item['proposed_payload']['Bonds_Pct'],item['proposed_payload']['Other_Pct'])
