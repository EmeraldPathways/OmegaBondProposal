/** Evidence-only source allocation extraction. Missing/ambiguous portions stay Unclassified. */
export function parseOmegaSourceAllocation(fund,sheet){
  const txt=String(sheet.text||"");
  const provider=fund.provider;
  const assetCols=["Equity_Pct","Bonds_Pct","Property_Pct","Alts_Pct","Cash_Pct","Unclassified_Pct"],regCols=["Reg_NorthAmerica_Pct","Reg_Eurozone_Pct","Reg_UK_Pct","Reg_OtherEurope_Pct","Reg_APAC_EM_Pct","Reg_Unsplit_Other_Pct"],gicsCols=["GICS_IT_Pct","GICS_Financials_Pct","GICS_Industrials_Pct","GICS_HealthCare_Pct","GICS_ConsDisc_Pct","GICS_CommSvcs_Pct","GICS_ConsStaples_Pct","GICS_Materials_Pct","GICS_Energy_Pct","GICS_Utilities_Pct","GICS_RealEstate_Pct"];
  const zero=keys=>Object.fromEntries(keys.map(k=>[k,0])),sum=rows=>rows.reduce((n,x)=>n+x.val,0),round=n=>Math.round(n*100)/100;
  const read=blob=>String(blob).split(/\r?\n/).flatMap(line=>{
    const v=line.trim(),m=v.match(/^(.{2,85}?)\s+(-?\d{1,3}(?:\.\d+)?)\s*%$/)||v.match(/^(-?\d{1,3}(?:\.\d+)?)\s*%\s+(.{2,85})$/);
    if(!m)return [];
    const first=/^-?\d/.test(m[1]),val=Number(first?m[1]:m[2]),label=(first?m[2]:m[1]).replace(/\s+/g," ").trim();
    return Number.isFinite(val)&&val<=100&&val>=-1&&label.length>1?[{label,val}]:[];
  });
  const clean=s=>s.toLowerCase().replace(/[\u2013\u2014&/]+/g," ").replace(/\s+/g," ").trim();
  function asset(s){
    s=clean(s);
    if(/^(other|unknown|unclassified|unallocated)$/.test(s)||/^other \w/.test(s)&&!/equit|cash|bond|fixed|property/.test(s))return "Unclassified_Pct";
    if(/property shares?|listed property|reit|real estate securit|infrastructure equit/.test(s))return "Equity_Pct";
    if(/cash|money market|liquid|currency|liquidity/.test(s))return "Cash_Pct";
    if(/alternat|commodit|infrastructure(?! equity)/.test(s))return "Alts_Pct";
    if(/\bproperty\b|real estate/.test(s))return "Property_Pct";
    if(/bond|fixed income|fixed interest|government|corporate|sovereign|treasury|debt/.test(s))return "Bonds_Pct";
    if(/equit|shares|stock/.test(s))return "Equity_Pct";
    return null;
  }
  function sector(s){
    s=clean(s);
    const map=[
      [/^(info tech|information technology|technology)$/,"GICS_IT_Pct"],[/^financials?$/,"GICS_Financials_Pct"],[/^industrials?$/,"GICS_Industrials_Pct"],
      [/^(health care|healthcare)$/,"GICS_HealthCare_Pct"],[/^(consumer disc|consumer discretionary)$/,"GICS_ConsDisc_Pct"],
      [/^(communications?|communication services?)$/,"GICS_CommSvcs_Pct"],[/^consumer staples?$/,"GICS_ConsStaples_Pct"],
      [/^materials?$/,"GICS_Materials_Pct"],[/^energy$/,"GICS_Energy_Pct"],[/^utilities$/,"GICS_Utilities_Pct"],[/^real estate$/,"GICS_RealEstate_Pct"]
    ];return map.find(([r])=>r.test(s))?.[1]||null;
  }
  function region(s){
    s=clean(s.replace(/u\.\s*k\./gi,"UK"));
    if(/north america|^us\b|^usa\b|united states|canadian equit|canada equities|^canada$/.test(s))return "Reg_NorthAmerica_Pct";
    if(/^europe\s*\(ex euro ex uk\)/.test(s))return "Reg_OtherEurope_Pct";
    if(/\buk\b|united kingdom|british equit/.test(s))return "Reg_UK_Pct";
    if(/eurozone|\beuro\b|ireland|irish|french|france|german|germany|netherlands|dutch|spanish|spain|italian|italy|belgium|portugal/.test(s))return "Reg_Eurozone_Pct";
    if(/other europe|european|^europe|swiss|sweden|denmark|norway/.test(s))return "Reg_OtherEurope_Pct";
    if(/asia|pacific|japan|emerging|china|australia|indian|africa|south american|latin american|brazil/.test(s))return "Reg_APAC_EM_Pct";
    return "Reg_Unsplit_Other_Pct";
  }
  let assetRows=[],regionRows=[],sectorRows=[];
  if(provider==="Zurich"){
    const legal=txt.lastIndexOf("Intended for distribution"),tail=txt.slice(legal>=0?legal:Math.max(0,txt.length-4000));
    const dist=tail.search(/(?:Asset Distribution|Geographic Distribution|Equity Sector|Sector Distribution)\s*\(/i);
    const all=read(dist>=0?tail.slice(0,dist):"");
    let running=0,split=-1;
    for(let i=0;i<all.length;i++){
      running+=all[i].val;
      if(i>=0&&running>=99.4&&running<=100.75){split=i+1;break;}
      if(running>100.75)break;
    }
    const pivot=split>0?split:all.findIndex((r,i)=>i>0&&/^(north america|eurozone|japan|asia pacific|uk|europe)$/i.test(r.label));
    assetRows=all.slice(0,pivot<0?all.length:pivot);
    regionRows=pivot>=0?all.slice(pivot):[];
    const match=txt.match(/Equity Sector Name Equity Sector Weight\s*([\s\S]*?)(?:\*Source|Top Holdings|Full Holdings)/i);
    if(match)sectorRows=read(match[1]);
  }else if(provider==="Aviva"){
    const risk=txt.lastIndexOf("RISKS"),tail=txt.slice(risk>=0?risk:Math.max(0,txt.length-2600));
    const groups=tail.split(/\bSource:\s*[^\r\n]*\r?\n/gi).map(read).filter(x=>x.length>=2&&sum(x.filter(v=>v.val>=0))<=101.2);
    const candidates=groups.filter(x=>x.filter(r=>asset(r.label)).length>=2 && x.filter(r=>asset(r.label)).length>=Math.ceil(x.length*.5));
    assetRows=candidates.sort((a,b)=>b.filter(r=>asset(r.label)).length-a.filter(r=>asset(r.label)).length)[0]||[];
    regionRows=assetRows.filter(r=>/equit|shares|stock/i.test(r.label));
    sectorRows=groups.filter(x=>x.filter(r=>sector(r.label)).length>=3).sort((a,b)=>b.filter(r=>sector(r.label)).length-a.filter(r=>sector(r.label)).length)[0]||[];
  }else if(provider==="Standard Life"){
    const at=txt.indexOf("A decision to invest should not be based"),cut=txt.indexOf("Composition by Asset",at>0?at:0),all=read(at>=0&&cut>at?txt.slice(at,cut):"");
    const generic=all.filter(r=>/^(?:Equities|Fixed Income|Small Cap Equity|Property Shares|Infrastructure Equity|Money Market|Other)$/i.test(r.label));
    const geoReg=/^(north american|us equit|japanese|european|global corporate|global government|european corporate|european government|global inflation|asia pacific|emerging market|global property|global high yield|canadian|french|swiss|german|australian|uk equit)/i;
    const pivot=generic.length>=2?all.findIndex((r,i)=>i>0&&geoReg.test(r.label)):-1;
    assetRows=pivot>=0?all.slice(0,pivot):all;
    regionRows=(pivot>=0?all.slice(pivot):all).filter(r=>/equit|shares|stock/i.test(r.label));
    const sect=txt.indexOf("Composition by Sector");
    if(sect>=0){const prev=txt.slice(Math.max(0,sect-1500),sect);sectorRows=read(prev).filter(r=>sector(r.label)||/^other$/i.test(r.label));}
  }else if(provider==="New Ireland"){
    const at=txt.indexOf("Asset Split");
    if(at>=0){
      let tail=txt.slice(at),cut=tail.search(/(?:Performance Factsheet\s*-\s*continued|Warning:\s*Past performance)/i);
      if(cut>0)tail=tail.slice(0,cut);
      const groups=tail.split(/\bSource:\s*Longboat Analytics\.?\s*/gi).map(read).filter(g=>g.length>=2);
      if(groups.length){assetRows=groups[0].filter(r=>asset(r.label));regionRows=(groups[1]||[]).filter(r=>/equit|shares|stock/i.test(r.label));}
    }
  }
  const a=zero(assetCols),r=zero(regCols),g=zero(gicsCols);
  const knownAsset=assetRows.filter(x=>x.val>=0&&asset(x.label)),rawTotal=sum(knownAsset);
  const assetAccepted=knownAsset.length>0&&rawTotal>0&&rawTotal<=100.75&&assetRows.length<=35;
  if(assetAccepted){
    for(const row of knownAsset)a[asset(row.label)]+=row.val;
    for(const k of assetCols)a[k]=round(a[k]);
    let t=assetCols.reduce((n,k)=>n+a[k],0);
    if(t>100){for(const k of assetCols)a[k]=round(a[k]*100/t);}
    a.Unclassified_Pct=round(Math.max(0,100-assetCols.filter(k=>k!=="Unclassified_Pct").reduce((n,k)=>n+a[k],0)));
  }else a.Unclassified_Pct=100;
  const eq=a.Equity_Pct;
  if(eq>0){
    const rows=regionRows.filter(x=>x.val>=0&&(provider==="Zurich"||/equit|shares|stock/i.test(x.label)));
    const regionSum=sum(rows),denominator=(provider==="Zurich"||provider==="New Ireland")?regionSum:eq;
    if(rows.length&&denominator>0&&regionSum<=100.75){
      for(const row of rows)r[region(row.label)]+=round(row.val*100/denominator);
      const total=regCols.reduce((n,k)=>n+r[k],0);
      if(total>100){for(const k of regCols)r[k]=round(r[k]*100/total);}
      r.Reg_Unsplit_Other_Pct=round(Math.max(0,100-regCols.filter(k=>k!=="Reg_Unsplit_Other_Pct").reduce((n,k)=>n+r[k],0)));
    }else r.Reg_Unsplit_Other_Pct=100;
  }
  const sectorClean=sectorRows.filter(x=>x.val>=0&&sector(x.label));
  const sectorTotal=sum(sectorRows.filter(x=>x.val>=0));
  const direct=provider==="Zurich"||((provider==="Aviva"||provider==="Standard Life")&&eq>=95);
  if(eq>0&&direct&&sectorClean.length>=3&&sectorTotal>=90&&sectorTotal<=101){
    for(const row of sectorClean)g[sector(row.label)]+=row.val;
    const t=gicsCols.reduce((n,k)=>n+g[k],0);
    if(t>100){for(const k of gicsCols)g[k]=round(g[k]*100/t);}
  }
  const sectorKnown=round(gicsCols.reduce((n,k)=>n+g[k],0));
  let risk=Number(sheet.risk);
  if(!Number.isInteger(risk)||risk<1||risk>7)risk=null;
  if(risk===null){
    const m=provider==="Zurich"?txt.match(/fund has a risk rating of\s*(\d)/i):provider==="Standard Life"?txt.match(/Volatility Rating\s*\(1-7\)\s*(\d)/i):provider==="Aviva"?txt.match(/Risk Rating as at[^\n]*\n\s*(\d)/i):null;
    if(m){let val=Number(m[1]);if(val>=1&&val<=7)risk=val;}
  }
  if(risk===null&&provider==="New Ireland"){
    const m=txt.match(/Risk Profile:\s*(Very Low|Low to Medium|Medium to High|Very High|Medium|High|Low)\s*Risk/i)||txt.slice(0,1200).match(/\n\s*(Very Low|Low to Medium|Medium to High|Very High|Medium|High|Low)\s*Risk\s*\n/i);
    if(m)risk=({"very low":1,"low":2,"low to medium":3,"medium":4,"medium to high":5,"high":6,"very high":7})[m[1].toLowerCase()]??null;
  }
  const assetKnown=round(100-a.Unclassified_Pct);
  const profile={
    Provider:provider,Fund_Name:fund.name,Factsheet_Date:String(sheet.asof||"N/A"),
    Asset_Basis:a.Unclassified_Pct<=.35?"Exact":"Unsplit",
    Region_Basis:eq===0?"N/A":r.Reg_Unsplit_Other_Pct<=.35?"Exact":"Unsplit",
    GICS_Basis:sectorKnown>=99.65?"Exact":sectorKnown>0?"Exact+Split":"N/A",
    Risk_Rating:risk,...a,...r,...g,Top10:[],
    Allocation_Source:sheet.filename,
    Allocation_Status:a.Unclassified_Pct<=.35?"Asset sourced":assetKnown>0?"Partial source":"Unclassified",
    Allocation_Notes:"Evidence-only import; unclassified portions are not estimated. Check source factsheet date and categorical mapping."
  };
  return {profile,summary:{fund:fund.name,provider,source:sheet.filename,assetKnown,unknown:a.Unclassified_Pct,regionKnown:round(100-r.Reg_Unsplit_Other_Pct),sectorKnown,risk,assetRows:assetRows.length,regionRows:regionRows.length,sectorRows:sectorRows.length}};
}
