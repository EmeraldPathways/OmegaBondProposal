"""Prepare ten asset-only fixes from the linked, archived Aviva source PDFs.

Each internal title, MoneyMate ID, source date, published asset row and total
is retained in a proposed changeset. No database connection is made here.
"""
import copy
import hashlib
import json
import re
from pathlib import Path

root=Path(__file__).resolve().parents[1]
base={x['name']:x for x in json.loads((root/'audit/funds-baseline-2026-12-10.json').read_text())['rows']}
sources={x['filename'][:-4]:x for x in json.loads((root.parent/'audit_source/source-text-2026-12-10.json').read_text())}
already_reviewed={x['registered_name'] for x in json.loads((root/'audit/proposed-aviva-2026-12-10.json').read_text())['changes']}
asset_classes={
 'Equity_Pct':{'Developed Market Equity','Emerging Market Equity','US Equity','European Equity','UK Equity','US Equities','Pacific Basin Equities','Euro (ex Ireland) Equities','Japanese Equities','UK Equities','Emerging Markets Equities','Europe (ex Euro ex UK) Equities'},
 'Bonds_Pct':{'Short Dated Bonds','Medium Dated Bonds','Long Dated Bonds','Corporate Bonds','Developed Market Government Bonds','Inflation-Linked Government Bonds','Eurozone Government Bonds','Emerging Market Bonds','Non-Euro Government','Global Corporate Bonds','Euro Government','Euro Corporate Bonds','Other FI'},
 'Property_Pct':{'Property'},
 'Alts_Pct':{'Commodities','Alternatives','Alternatives – Other','Alternatives -Thematic','Listed Infrastructure'},
 'Cash_Pct':{'Cash','Cash & Currency'},
 'Other_Pct':{'Other'},
}
changes=[]
for name,old in base.items():
    unknown=float(old['payload'].get('Unclassified_Pct') or 0)
    if old['provider']!='Aviva' or name in already_reviewed or not (.15<unknown<99.85):continue
    doc=sources[name];content=doc['source_text']
    assert old['provider']=='Aviva' and doc['title']
    matched_id=re.search(r'MoneyMate ID\s*([0-9]{7,9})',content)
    assert matched_id, name
    manager=('Cantor Fitzgerald' if name.startswith('Aviva Cantor') else
             'Legal and General Investment Managers' if name.startswith('Aviva L&G') else 'Aviva Investors')
    chunks=content.split(f'Source: {manager} 31 August 2026')
    assert len(chunks)>=3,name
    table=chunks[-2].strip()
    pairs=re.findall(r'^([^\n]+?)\s*([\d.]+)%\s*$',table,re.M)
    raw={label.strip():float(value) for label,value in pairs}
    assert len(raw)==len(pairs) and abs(sum(raw.values())-100)<.2,(name,raw,sum(raw.values()))
    unhandled=set(raw)-set().union(*asset_classes.values())
    assert not unhandled,(name,unhandled)
    new=copy.deepcopy(old['payload'])
    for column,labels in asset_classes.items():new[column]=round(sum(raw.get(label,0) for label in labels),4)
    new['Unclassified_Pct']=0
    new['Asset_Basis']='Exact'
    new['Allocation_Status']='Asset sourced'
    new['Allocation_As_Of']='31 August 2026'
    new['Allocation_Source']=f'https://aviva-fundcentre.longboatanalytics.com/api/pdf/GetDailyFactsheetInLine?fundid={matched_id.group(1)}'
    new['Allocation_Notes']=('Reviewed archived linked Aviva PDF internal title and MoneyMate ID; original asset rows retained '
                             'in audit proposal. Asset mix as at 31 August 2026. Published Other is kept distinct '
                             'from unknown. Other FI is fixed income; listed infrastructure is mapped to alternatives '
                             'as in the prior profile. Equity sector table mixes bond/cash categories so it is not GICS. '
                             'Published top-ten holdings may include funds, bonds or commodities. '
                             'Current provider endpoint and dated PDF should be reconfirmed before promotion.')
    assert abs(sum(new.get(k,0) for k in (*asset_classes,'Unclassified_Pct'))-100)<.2,name
    top_match=re.search(r'Top 10 Holdings\s*(.*?)\s*Total\s+([\d.]+)%',content,re.S)
    assert top_match,name
    top_rows=re.findall(r'^\s*(\d{1,2})\s+(.+?)\s+([\d.]+)%\s*$',top_match.group(1),re.M)
    assert len(top_rows)==10 and [int(r[0]) for r in top_rows]==list(range(1,11)),name
    assert abs(sum(float(r[2]) for r in top_rows)-float(top_match.group(2)))<.02,name
    new['Top10']=[r[1].strip() for r in top_rows]
    new['ExactWeights']={r[1].strip():float(r[2]) for r in top_rows}
    assert len(new['ExactWeights'])==10,name
    # Keep any existing regional values unchanged. The regional allocation in
    # these PDFs is sometimes across all assets, not the equity denominator.
    changes.append({
      'fund_id':old['fund_id'],'provider':'Aviva','registered_name':name,
      'source_title':doc['title'],'money_mate_id':matched_id.group(1),
      'source_import_id':doc['import_id'],'source_sha256':doc['sha256'],
      'source_url':new['Allocation_Source'],'factsheet_date':new.get('Factsheet_Date','N/A'),
      'allocation_as_of':'31 August 2026','original_asset_categories':raw,
      'asset_total':sum(raw.values()),'top10_published_total_pct':float(top_match.group(2)),
      'baseline_version':old['version'],
      'baseline_payload_sha256':hashlib.sha256(json.dumps(old['payload'],sort_keys=True,separators=(',',':')).encode()).hexdigest(),
      'proposed_payload':new})
assert len(changes)==10
out=root/'audit/proposed-aviva-partial-2026-12-10.json'
out.write_text(json.dumps({'status':'isolated_branch_staging_only','changes':changes},indent=2)+'\n')
for c in changes:print(c['registered_name'],round(c['asset_total'],3),'Other',c['proposed_payload']['Other_Pct'])
