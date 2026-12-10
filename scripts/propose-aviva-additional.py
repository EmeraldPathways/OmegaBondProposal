"""Review five exact-title Aviva PDFs for holding weights and published Other."""
import copy
import hashlib
import json
import re
from pathlib import Path

root=Path(__file__).resolve().parents[1]
base={x['name']:x for x in json.loads((root/'audit/funds-baseline-2026-12-10.json').read_text())['rows']}
sources={x['filename'][:-4]:x for x in json.loads((root.parent/'audit_source/source-text-2026-12-10.json').read_text())}
reviewed={
 'Aviva Cantor Fitzgerald Multi Asset 50':'Cantor Fitzgerald Multi-Asset 50 Fund',
 'Aviva Cantor Fitzgerald Multi Asset 70':'Cantor Fitzgerald Multi-Asset 70 Fund',
 'Aviva Emerging Markets Equity Index Fund':'Aviva Emerging Markets Equity Index Fund',
 'Aviva Global Leaders Equity Fund Series 1':'Aviva Global Leaders Equity Fund Series 1',
 'Aviva High Yield Equity Series B':'High Yield Equity Fund Series B'
}
changes=[]
for name,title in reviewed.items():
    old=base[name];doc=sources[name];content=doc['source_text']
    assert old['provider']=='Aviva' and doc['title']==title
    mate=re.search(r'MoneyMate ID\s*([0-9]{7,9})',content)
    top=re.search(r'Top 10 Holdings\s*(.*?)\s*Total\s+([\d.]+)%',content,re.S)
    assert mate and top,name
    risk=re.search(r'Risk Rating as at[^\n]*\n([1-7])\b',content)
    assert risk and int(risk.group(1))==old['payload']['Risk_Rating'],name
    rows=re.findall(r'^\s*(\d{1,2})\s+(.+?)\s+([\d.]+)%\s*$',top.group(1),re.M)
    assert len(rows)==10 and [int(r[0]) for r in rows]==list(range(1,11))
    assert abs(sum(float(r[2]) for r in rows)-float(top.group(2)))<.02
    new=copy.deepcopy(old['payload'])
    assert not new.get('ExactWeights')
    new['Top10']=[r[1].strip() for r in rows]
    new['ExactWeights']={r[1].strip():float(r[2]) for r in rows}
    raw=None
    if name.startswith('Aviva Cantor'):
        chunks=content.split('Source: Cantor Fitzgerald 31 August 2026')
        assert len(chunks)>=3
        raw={label.strip():float(value) for label,value in re.findall(r'^([^\n]+?)\s*([\d.]+)%\s*$',chunks[-2].strip(),re.M)}
        assert abs(sum(raw.values())-100)<.2 and 'Other' in raw
        equity=sum(value for label,value in raw.items() if 'Equity' in label)
        bonds=sum(value for label,value in raw.items() if 'Bonds' in label)
        alts=raw.get('Commodities',0)+raw.get('Alternatives',0)
        assert abs(equity-new['Equity_Pct'])<.02 and abs(bonds-new['Bonds_Pct'])<.02
        assert abs(alts+raw['Other']-new['Alts_Pct'])<.02
        new['Alts_Pct']=alts
        new['Other_Pct']=raw['Other']
    new['Allocation_As_Of']='31 August 2026'
    new['Allocation_Source']=f'https://aviva-fundcentre.longboatanalytics.com/api/pdf/GetDailyFactsheetInLine?fundid={mate.group(1)}'
    new['Allocation_Notes']=('Reviewed archived exact-title Aviva factsheet, MoneyMate ID '+mate.group(1)+
       ', asset/holdings date 31 August 2026. Ten holdings and their fund-level weights are published. '+
       ('Published Other was moved from Alternatives without changing the total. ' if raw else
        'Existing asset categories retained; no new allocation inference. ')+
       'Some top-ten entries may be funds or commodities; do not describe all as shares. '
       'Reconfirm current provider endpoint before promotion.')
    assert abs(sum(new.get(k,0) for k in ('Equity_Pct','Bonds_Pct','Property_Pct','Alts_Pct','Cash_Pct','Other_Pct','Unclassified_Pct'))-100)<.2
    changes.append({'fund_id':old['fund_id'],'provider':'Aviva','registered_name':name,
      'source_title':title,'source_url':new['Allocation_Source'],'money_mate_id':mate.group(1),
      'source_import_id':doc['import_id'],'source_sha256':doc['sha256'],
      'published_risk_rating':int(risk.group(1)),
      'allocation_as_of':'31 August 2026','factsheet_date':new.get('Factsheet_Date','N/A'),
      'top10_published_total_pct':float(top.group(2)),'original_asset_categories':raw,
      'asset_total':sum(raw.values()) if raw else sum(new.get(k,0) for k in ('Equity_Pct','Bonds_Pct','Property_Pct','Alts_Pct','Cash_Pct','Other_Pct','Unclassified_Pct')),
      'baseline_version':old['version'],
      'baseline_payload_sha256':hashlib.sha256(json.dumps(old['payload'],sort_keys=True,separators=(',',':')).encode()).hexdigest(),
      'proposed_payload':new})
assert len(changes)==5
out=root/'audit/proposed-aviva-additional-2026-12-10.json'
out.write_text(json.dumps({'status':'isolated_branch_staging_only','changes':changes},indent=2)+'\n')
for x in changes:print(x['registered_name'],'Other',x['proposed_payload'].get('Other_Pct',0),'top',len(x['proposed_payload']['Top10']))
