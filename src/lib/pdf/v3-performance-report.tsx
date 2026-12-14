import React from "react";
import {Document,Page,View,Text,Svg,Path,Rect,StyleSheet} from "@react-pdf/renderer";
import {OMEGA_LOGO_PATHS} from "@/lib/branding/omega-logo-paths";
import {type V3Portfolio,portfolioAnalysis} from "@/lib/v3-portfolio";
import {type FundEntry,computeLookThrough,performanceSummary,riskLabel,portfolioRiskEvidence} from "@/lib/v3-fund-profiles";
import {reportFormat} from "@/lib/v3-report-formats";

export type V3ReportProps={portfolio:V3Portfolio;funds:FundEntry[]};
const C={wine:"#671E27",gold:"#988B54",ink:"#31342F",muted:"#72766F",pale:"#F7F6F2",border:"#E4E3DE",white:"#FFFFFF",green:"#34744c"};
const s=StyleSheet.create({
 page:{backgroundColor:C.white,paddingTop:33,paddingBottom:52,paddingHorizontal:36,fontFamily:"Helvetica",fontSize:9,color:C.ink},
 banner:{backgroundColor:C.wine,borderRadius:7,height:43,paddingHorizontal:12,flexDirection:"row",alignItems:"center",justifyContent:"space-between"},
 bannerText:{fontSize:7,fontFamily:"Helvetica-Bold",color:"#FFFFFF",letterSpacing:.6},
 eyebrow:{color:C.gold,fontSize:8,letterSpacing:1.4,fontFamily:"Helvetica-Bold",marginTop:5},
 title:{fontFamily:"Times-Roman",fontSize:23,color:C.wine,marginTop:5,marginBottom:4},
 subtitle:{color:C.muted,fontSize:8,lineHeight:1.35,marginBottom:6},
 sectionTitle:{color:C.wine,fontFamily:"Times-Roman",fontSize:14.5,marginTop:2,marginBottom:5},
 sectionKicker:{color:C.gold,fontSize:8,marginTop:7,fontFamily:"Helvetica-Bold",letterSpacing:1.4},
 meta:{borderWidth:.6,borderColor:C.border,marginTop:6,marginBottom:4},
 metaRow:{flexDirection:"row",borderBottomColor:C.border,borderBottomWidth:.3},
 metaLabel:{width:"24%",padding:5,backgroundColor:C.pale,color:C.wine,fontSize:6.9,fontFamily:"Helvetica-Bold"},
 metaValue:{width:"26%",padding:5,fontSize:7.3},
 strip:{flexDirection:"row",flexWrap:"wrap",gap:6,marginTop:8,marginBottom:5},
 metric:{width:"19%",borderWidth:.6,borderColor:C.border,backgroundColor:C.pale,borderRadius:4,padding:6,minHeight:48},
 metricLabel:{fontSize:6.4,color:C.muted,marginBottom:6},metricValue:{fontSize:10.1,color:C.wine,fontFamily:"Helvetica-Bold"},
 head:{flexDirection:"row",backgroundColor:"#F3F2EE",paddingVertical:5,paddingHorizontal:4,minHeight:18,borderBottomWidth:.7,borderBottomColor:C.border},
 row:{flexDirection:"row",borderBottomWidth:.35,borderBottomColor:C.border,paddingVertical:3.0,paddingHorizontal:4,minHeight:15},
 subtotal:{backgroundColor:"#F3F2EE",borderTopColor:C.border,borderTopWidth:.4,paddingVertical:4},
 tableHeadText:{color:C.muted,fontFamily:"Helvetica-Bold",fontSize:6.5,lineHeight:1.2},
 cell:{color:C.ink,fontSize:6.35,lineHeight:1.22},
 cellBold:{fontFamily:"Helvetica-Bold"},
 note:{fontSize:7.1,color:C.muted,lineHeight:1.4,marginTop:7},
 callout:{backgroundColor:"#FAF4F2",borderLeftWidth:2,borderLeftColor:C.wine,padding:7,marginTop:9},
 riskBox:{flexDirection:"row",gap:12,borderWidth:.7,borderColor:C.border,backgroundColor:"#FDFDFC",padding:8,marginTop:8,borderRadius:7},
 riskPill:{paddingVertical:4,paddingHorizontal:6,backgroundColor:"#EDECE8",borderRadius:3,fontSize:7},
 footer:{position:"absolute",left:36,right:36,bottom:23,flexDirection:"row",justifyContent:"space-between",borderTopWidth:.5,borderTopColor:C.border,paddingTop:7},
 footerText:{fontSize:7.1,color:C.muted},
 barOuter:{backgroundColor:"#E9EAEB",height:7,width:"100%",borderRadius:1,marginTop:2},
 barInner:{backgroundColor:C.wine,height:7,borderRadius:1},
  visualLabel:{fontSize:6.5,color:C.muted,fontFamily:"Helvetica-Bold"},
  riskScale:{flexDirection:"row",gap:3,marginTop:6},
  riskStep:{width:24,height:16,backgroundColor:"#E2E4E6",borderRadius:2,justifyContent:"center",alignItems:"center"},
  riskStepText:{fontSize:8,color:C.ink,fontFamily:"Helvetica-Bold"},
  riskStepActive:{backgroundColor:C.wine},
  lightRow:{backgroundColor:"#FBFBFB"},
  positive:{color:C.green,fontFamily:"Helvetica-Bold"}
});
const euros=(n:number)=>new Intl.NumberFormat("en-IE",{style:"currency",currency:"EUR",minimumFractionDigits:0,maximumFractionDigits:0}).format(n);
const pct=(part:number,total:number)=>total>0?(part/total*100).toFixed(2)+"%":"0.00%";
const decimal=(n:number)=>n.toFixed(2)+"%";
const signed=(n:number)=>(n>=0?"+":"−")+euros(Math.abs(n));
const riskCell=(value:string|undefined)=>value==="Unverified"?"Unv.":value??"—";
const ret=(n:number|null)=>n===null?"Capital Recovered":(n>=0?"+":"")+n.toFixed(2)+"%";
// The reference dossier is a concise summary: identify the leading contributing
// funds, and disclose the remaining count instead of making a Top-10 row span pages.
const fundListShort=(names:string[],limit=3)=>names.slice(0,limit).join(", ")+
 (names.length>limit?" + "+String(names.length-limit)+" other funds":"");
function Logo(){return <Svg width={130} height={34} viewBox="0 0 1024 266">
 {OMEGA_LOGO_PATHS.map((d,i)=><Path key={i} d={d} fill={C.white} fillRule="evenodd"/>)}
</Svg>;}
function Footer(){return <View style={s.footer} fixed>
 <Text style={s.footerText}>OFM Financial Ltd trading as Omega Financial Management is regulated by the Central Bank of Ireland.</Text>
 <Text style={s.footerText} render={({pageNumber,totalPages})=>String(pageNumber)+" / "+String(totalPages)}/>
</View>;}
function Head({tag,title,subtitle}:{tag:string;title?:string;subtitle?:string}){
 return <><View style={s.banner}><Logo/></View>
 <Text style={s.eyebrow}>{tag}</Text>
 {title&&<Text style={s.title}>{title}</Text>}
 {subtitle&&<Text style={s.subtitle}>{subtitle}</Text>}</>;
}
function Section({n,title}:{n:string;title:string}){return <>
 <Text style={s.sectionKicker}>SECTION {n}</Text><Text style={s.sectionTitle}>{title}</Text>
</>;}
type OmegaTableRow={cells:(string|number)[];bold?:boolean;barPct?:number;barColor?:string};
function Table({headers,widths,rows,barColumn,positiveColumns=[],dense=false}:{headers:string[];widths:string[];rows:OmegaTableRow[];barColumn?:number;positiveColumns?:number[];dense?:boolean}){
 return <View>
  <View style={s.head} wrap={false}>{headers.map((h,i)=><Text key={i} style={[s.tableHeadText,{width:widths[i],textAlign:i===headers.length-1?"right":"left"}]}>{h}</Text>)}</View>
  {rows.map((r,j)=><View key={j} wrap={false} style={[s.row,j%2?s.lightRow:{},r.bold?s.subtotal:{},dense?{minHeight:11,paddingVertical:.7}:{}]}>
   {r.cells.map((c,i)=>i===barColumn&&r.barPct!==undefined
     ?<View key={i} style={{width:widths[i],paddingHorizontal:6,justifyContent:"center"}}>
       <View style={s.barOuter}><View style={[s.barInner,{width:Math.max(0,Math.min(100,r.barPct))+"%",backgroundColor:r.barColor??C.wine}]}/></View>
      </View>
     :<Text key={i} style={[s.cell,dense?{fontSize:6.35,lineHeight:1.16}:{},r.bold?s.cellBold:{},
       positiveColumns.includes(i)&&String(c).startsWith("+")?s.positive:{},
       {width:widths[i],textAlign:i===headers.length-1?"right":"left",paddingRight:i===headers.length-1?2:4}]}>{String(c)}</Text>)}
  </View>)}
 </View>;
}
function FundClassificationEvidence({portfolio,funds,showProxies=true,showMandates=true,compact=false}:{portfolio:V3Portfolio;funds:FundEntry[];showProxies?:boolean;showMandates?:boolean;compact?:boolean}){
 const byId=new Map(funds.map(f=>[f.id,f] as const));
 const selected=[...new Set(portfolio.holdings.map(h=>h.mappedFundId).filter((id):id is string=>Boolean(id)))]
  .map(id=>byId.get(id)).filter((f):f is FundEntry=>Boolean(f?.profile));
 const proxies=showProxies?selected.filter(f=>f.profile!.Asset_Basis==="Proxy"||f.profile!.Asset_Basis==="Client-Input"):[];
 const mandates=showMandates?selected.filter(f=>f.profile!.Mandate_Category||f.profile!.Mandate_Assets?.length):[];
 const unsplit=selected.filter(f=>f.profile!.Asset_Basis==="Unsplit");
 const pctCell=(n:number|null|undefined)=>n==null?"—":Number(n).toFixed(1)+"%";
 if(!proxies.length&&!mandates.length&&!unsplit.length)return null;
 return <View style={{marginTop:7}}>
  {proxies.length>0&&<>
   <Text style={s.sectionKicker}>FUND DATA BASIS</Text>
   <Text style={s.sectionTitle}>Fund-Level Proxy Asset Allocations</Text>
   {compact?proxies.map(f=>{const p=f.profile!;return <Text key={f.id} style={{fontSize:6.4,lineHeight:1.15,marginBottom:2}}>
    {p.Fund_Name}: Equity {pctCell(p.Equity_Pct)}; Bonds {pctCell(p.Bonds_Pct)}; Property {pctCell(p.Property_Pct)}; Alternatives {pctCell(p.Alts_Pct)}; Cash {pctCell(p.Cash_Pct)}; Other {pctCell(p.Other_Pct)}; Unclassified {pctCell(p.Unclassified_Pct)}. {p.Asset_Basis==="Proxy"?"Proxy":"Client input"}{p.Allocation_As_Of?" · "+p.Allocation_As_Of:" · date unavailable"}.
   </Text>;}) : <Table dense headers={["FUND","EQUITY","BONDS","PROPERTY","ALTS","CASH","OTHER","UNKNOWN","BASIS / AS OF"]}
    widths={["20%","8%","8%","8%","8%","8%","8%","8%","24%"]}
    rows={proxies.map(f=>{const p=f.profile!;return {cells:[p.Fund_Name,
      pctCell(p.Equity_Pct),pctCell(p.Bonds_Pct),pctCell(p.Property_Pct),pctCell(p.Alts_Pct),
      pctCell(p.Cash_Pct),pctCell(p.Other_Pct),pctCell(p.Unclassified_Pct),
      (p.Asset_Basis==="Proxy"?"Proxy":"Client input")+" · "+(p.Allocation_As_Of||"date unavailable")]};})}/>}
   <Text style={s.note}>Percentages are of each fund, not the portfolio. Proxy and client-input figures are excluded from sourced look-through totals. Source-category mapping and class caveats are recorded in the fund profile.</Text>
  </>}
  {mandates.length>0&&<>
   <Text style={s.sectionKicker}>QUALITATIVE CLASSIFICATION</Text>
   <Text style={s.sectionTitle}>Mandate Disclosed; Numeric Mix Unavailable</Text>
   {compact?mandates.map(f=>{const p=f.profile!;let source="official source";try{if(p.Mandate_Source)source=new URL(p.Mandate_Source).hostname.replace(/^www\./,"");}catch{}
    return <Text key={f.id} style={{fontSize:6.4,lineHeight:1.2,marginBottom:2}}>
     {p.Fund_Name}: {p.Mandate_Category||"mandate not stated"}; underlying assets: {(p.Mandate_Assets??[]).join(", ")||"not stated"}. Numeric weights not disclosed; unclassified {pctCell(p.Unclassified_Pct)}. Source: {source}{p.Mandate_As_Of?" · "+p.Mandate_As_Of:""}.
    </Text>;}) : <>
   <Table dense headers={["FUND","MANDATE","DISCLOSED UNDERLYING ASSET TYPES","QUANTITATIVE STATUS"]}
    widths={["23%","26%","31%","20%"]}
    rows={mandates.map(f=>{const p=f.profile!;return {cells:[p.Fund_Name,p.Mandate_Category||"Mandate not stated",
      (p.Mandate_Assets??[]).join(", ")||"Not stated",
      p.Unclassified_Pct==null?"Not quantified":pctCell(p.Unclassified_Pct)+" unclassified"]};})}/>
   {mandates.map(f=><Text key={f.id} style={s.note}>{f.profile!.Mandate_As_Of?"Mandate source date: "+f.profile!.Mandate_As_Of+". ":""}Source: {f.profile!.Mandate_Source||"not recorded"}. {f.profile!.Mandate_Notes||"No numeric asset allocation is inferred from this mandate."}</Text>)}
   </>}
  </>}
  {unsplit.length>0&&<>
   <Text style={s.sectionKicker}>UNCLASSIFIED FUND DATA</Text>
   <Text style={s.sectionTitle}>Numeric Asset Allocation Unavailable</Text>
   {compact?unsplit.map(f=>{const p=f.profile!;return <Text key={f.id} style={{fontSize:6.4,lineHeight:1.2,marginBottom:2}}>
    {p.Fund_Name}: {p.Unclassified_Pct==null?"Exposure not quantified":pctCell(p.Unclassified_Pct)+" unclassified"}; factsheet {p.Factsheet_Date||"date unavailable"}{p.Allocation_As_Of?"; allocation date "+p.Allocation_As_Of:""}. Source: {p.Allocation_Source_URL||p.Allocation_Source||"not recorded"}. {p.Allocation_Notes||"No exact asset mix has been published."}
   </Text>;}) : <Table dense headers={["FUND","UNKNOWN","FACTSHEET / REPORTING DATE","OFFICIAL SOURCE"]}
    widths={["25%","14%","23%","38%"]}
    rows={unsplit.map(f=>{const p=f.profile!;return {cells:[p.Fund_Name,
      p.Unclassified_Pct==null?"Not quantified":pctCell(p.Unclassified_Pct),
      (p.Factsheet_Date||"Date unavailable")+(p.Allocation_As_Of?" / "+p.Allocation_As_Of:""),
      p.Allocation_Source_URL||p.Allocation_Source||"Not recorded"]};})}/>
   }
   {unsplit.map(f=><Text key={f.id} style={s.note}>{f.profile!.Allocation_Notes||"Numeric fund allocation is unavailable; this exposure stays unclassified."}</Text>)}
  </>}
 </View>;
}
function Metric({label,value,positive=false}:{label:string;value:string;positive?:boolean}){return <View style={s.metric}><Text style={s.metricLabel}>{label}</Text><Text style={[s.metricValue,positive?{color:C.green}:{}]}>{value}</Text></View>;}
function Bars({name,value,portion}:{name:string;value:string;portion:number}){return <View style={[s.row,{minHeight:16}]} wrap={false}>
 <Text style={[s.cell,{width:"30%"}]}>{name}</Text>
 <View style={{width:"25%",paddingRight:10}}><View style={s.barOuter}><View style={[s.barInner,{width:String(Math.max(0,Math.min(100,portion)))+"%"}]}/></View></View>
 <Text style={[s.cell,{width:"45%",textAlign:"right"}]}>{value}</Text>
</View>;}

function PortfolioWorkbookDataPage({portfolio,funds}:{portfolio:V3Portfolio;funds:FundEntry[]}){
 const x=computeLookThrough(portfolio,funds);
 const byId=new Map(funds.map(f=>[f.id,f] as const));
 const selectedIds=[...new Set(portfolio.holdings.map(h=>h.mappedFundId).filter((id):id is string=>Boolean(id)))];
 const selected=selectedIds.map(id=>byId.get(id)).filter((f):f is FundEntry=>Boolean(f?.profile));
 const valueByFund=new Map<string,number>();
 for(const holding of portfolio.holdings)if(holding.mappedFundId)valueByFund.set(holding.mappedFundId,(valueByFund.get(holding.mappedFundId)??0)+holding.value);
 const pnum=(p:FundEntry["profile"],sourceKey:string,fallbackKey?:string)=>{
  if(!p)return null;
  const row=p as unknown as Record<string,unknown>,value=row[sourceKey]??(fallbackKey?row[fallbackKey]:null);
  return value==null||!Number.isFinite(Number(value))?null:Number(value);
 };
 const shown=(value:number|null)=>value===null?"—":decimal(value);
 const assetRows=selected.map(f=>{
  const p=f.profile!,source=p as unknown as Record<string,unknown>;
  const values=[
   ["Equity",pnum(p,"Portfolio_Equity_Pct","Equity_Pct")],
   ["Bonds",pnum(p,"Portfolio_Bonds_Pct","Bonds_Pct")],
   ["Property",pnum(p,"Portfolio_Property_Pct","Property_Pct")],
   ["Alternatives",pnum(p,"Portfolio_Alternatives_Pct","Alts_Pct")],
   ["Cash",pnum(p,"Portfolio_Cash_Pct","Cash_Pct")],
   ["Other",pnum(p,"Portfolio_Published_Other_Pct","Other_Pct")],
   ["Unclassified",pnum(p,"Portfolio_Unclassified_Pct","Unclassified_Pct")]
  ].map(([label,value])=>String(label)+" "+shown(value as number|null)).join(" · ");
  const total=pnum(p,"Portfolio_Asset_Total_Pct")??values.split(" · ").reduce((sum,item)=>sum+(Number(item.match(/([\d.]+)%$/)?.[1])||0),0);
  const basis=source.Portfolio_Source_File?"Workbook · "+String(source.Portfolio_Asset_Status??"reported"):String(p.Asset_Basis??"profile");
  const riskEvidence=portfolioRiskEvidence(p);
  const risk=riskEvidence.selectedRating===null?"—":String(riskEvidence.selectedRating)+(riskEvidence.selectedSource==="verified profile"?" · verified":riskEvidence.selectedSource.startsWith("third-party")?"*":"†");
  return {cells:[p.Fund_Name,euros(valueByFund.get(f.id)??0),values,decimal(total),risk,basis]};
 });
 const returnRows=selected.map(f=>{const p=f.profile!;return {cells:[p.Fund_Name,
  shown(pnum(p,"Portfolio_Return_1Y_Pct")),shown(pnum(p,"Portfolio_Return_3Y_Ann_Pct")),
  shown(pnum(p,"Portfolio_Return_5Y_Ann_Pct")),shown(pnum(p,"Portfolio_Return_10Y_Ann_Pct")),
  String((p as unknown as Record<string,unknown>).Portfolio_Return_Quote_Basis??"Not stated")]};});
 const missingProfile=portfolio.holdings.filter(h=>!h.mappedFundId||!byId.get(h.mappedFundId)?.profile);
 return <Page size="A4" wrap style={s.page}>
  <Head tag="PORTFOLIO LOOK-THROUGH & PERFORMANCE DATA" title="Published Fund Data & Method Notes"
   subtitle="The supplied lookup workbook contributes portfolio-specific allocations, whole-fund regional mix, return figures and source commentary."/>
  <View style={s.strip}>
   {x.publishedReturns.map(item=><Metric key={item.period} label={item.period+" weighted average"} value={item.returnPct===null?"Not available":decimal(item.returnPct)}/>) }
  </View>
  <Text style={s.note}>Coverage by period: {x.publishedReturns.map(item=>item.period+" "+item.coveragePct.toFixed(1)+"%").join(" · ")}. Return quote basis across the included funds: {x.portfolioReturnBasisStatus}. These are indicative allocation-weighted averages of published fund returns, not a time-weighted or money-weighted client portfolio return. Different source charge bases and reporting dates may apply.</Text>
  <Text style={s.note}>Weighted portfolio risk: {x.weightedPortfolioRisk===null?"not available":x.weightedPortfolioRisk.toFixed(2)+" / 7"}; coverage {x.portfolioRiskCoveragePct.toFixed(1)}% of portfolio value. Verified profile ratings take precedence, followed by third-party ratings (not provider verified), then workbook-reported ratings. Third-party coverage: {pct(x.thirdPartyRiskCovered,x.total)}; workbook fallback coverage: {pct(x.workbookRiskCovered,x.total)}. * Third-party rating; † workbook-reported rating.</Text>
  <Section n="01" title="Portfolio Asset Allocation & Risk by Fund"/>
  <Table headers={["FUND","HOLDING VALUE","SOURCE ASSET ALLOCATION (% OF FUND)","SOURCE TOTAL","RISK (1–7)","DATA BASIS"]}
   widths={["20%","12%","35%","10%","9%","14%"]} dense
   rows={assetRows.length?assetRows:[{cells:["No matched fund profiles","—","—","—","—","—"]}]}/>
  <Section n="02" title="Published Fund Performance"/>
  <Table headers={["FUND","1 YEAR","3 YEAR ANNUALISED","5 YEAR ANNUALISED","10 YEAR ANNUALISED","RETURN QUOTE BASIS"]}
   widths={["23%","10%","14%","14%","15%","24%"]} dense
   rows={returnRows.length?returnRows:[{cells:["No matched fund profiles","—","—","—","—","—"]}]}/>
  {missingProfile.length>0&&<Text style={s.note}>{missingProfile.length} portfolio holding(s) have no matched fund profile. Their value remains unclassified for fund-level look-through and is not assigned a return.</Text>}
  <Text style={s.note}>The lookup workbook is dated 14 December 2026 by filename; it does not supply one common period-end date for every fund. Use the reporting dates stated in the fund notes where provided.</Text>
  <Section n="03" title="Source Breakdown Detail & Portfolio Analysis / Liquidity Notes"/>
  {selected.map(f=>{const p=f.profile!,source=p as unknown as Record<string,unknown>;
    const riskEvidence=portfolioRiskEvidence(p);
   const regional=String(source.Portfolio_Regional_Breakdown_Detail??"").trim();
   const sector=String(source.Portfolio_Sector_Breakdown_Detail??"").trim();
   const notes=String(source.Portfolio_Analysis_Liquidity_Notes??"").trim();
   const adjustment=String(source.Portfolio_Asset_Adjustment_Notes??"").trim();
   const sourceRow=source.Portfolio_Source_Row?" · workbook row "+String(source.Portfolio_Source_Row):"";
   return <View key={f.id} style={{borderBottomWidth:.45,borderBottomColor:C.border,paddingVertical:4}}>
    <Text style={[s.cell,s.cellBold,{fontSize:7.3}]}>{p.Fund_Name} · {euros(valueByFund.get(f.id)??0)} held{sourceRow}</Text>
    <Text style={s.note}>Regional breakdown detail: {regional||"Not supplied in workbook."}</Text>
    <Text style={s.note}>Sector breakdown detail: {sector||"Not supplied in workbook. No GICS sectors are inferred from this field."}</Text>
    <Text style={s.note}>Portfolio analysis & liquidity notes: {notes||"Not supplied in workbook."}</Text>
    <Text style={s.note}>Performance reporting date: {String(source.Portfolio_Return_Reporting_Date??"not stated in workbook")}; quote basis: {String(source.Portfolio_Return_Quote_Basis??"not stated")}. Risk rating: {riskEvidence.selectedRating===null?"not available":riskEvidence.selectedRating+"/7 "+riskEvidence.selectedSource}{riskEvidence.selectedRating!==null&&riskEvidence.workbookRating!==null&&riskEvidence.selectedRating!==riskEvidence.workbookRating?"; workbook reports "+riskEvidence.workbookRating+"/7 and the conflict is retained for review":""}.</Text>
    {adjustment&&<Text style={s.note}>Allocation handling: {adjustment}</Text>}
   </View>;
  })}
  <Text style={s.note}>Workbook whole-fund regional figures are kept separate from equity-only regional and GICS calculations. Sector Breakdown Detail is source text and may include bond sectors, cash, alternatives or whole-portfolio figures, so it is not automatically classified as GICS. Negative source residuals are not treated as negative holdings; any arithmetic normalization is disclosed above.</Text>
  <Footer/>
 </Page>;
}

function PageOne({portfolio,funds,tag="PORTFOLIO LOOK-THROUGH & PERFORMANCE DOSSIER"}:{portfolio:V3Portfolio;funds:FundEntry[];tag?:string}){
 const x=computeLookThrough(portfolio,funds);
 const owner=x.ownership.map(r=>r.owner+" "+euros(r.value)+" ("+r.pct.toFixed(1)+"%)").join("  ·  ");
 const regionRows=x.regions.map(r=>({cells:[r.name,r.name.includes("Un-split")?"Un-split":"Fund profile",
   r.funds.map(f=>f.name+" ("+euros(f.value)+")").join(", "),euros(r.value),pct(r.value,x.total)]}));
 if(x.unclassifiedRegion>.01)regionRows.push({cells:["Equity Region Not Disclosed","Unsplit / partial","Region of identified shares unknown",euros(x.unclassifiedRegion),pct(x.unclassifiedRegion,x.total)]});
 regionRows.push({cells:["Total Sourced Equity","Equity sleeves","Published asset classification",euros(x.equity),pct(x.equity,x.total)]});
 regionRows.push({cells:["Bonds / Fixed Income","Asset mix","Government and corporate bond sleeves",euros(x.bonds),pct(x.bonds,x.total)]});
 regionRows.push({cells:["Property & Alternatives","Asset mix","Published classification",euros(x.property+x.alts),pct(x.property+x.alts,x.total)]});
 regionRows.push({cells:["Cash & Money Market","Asset mix","Fund liquidity",euros(x.cash),pct(x.cash,x.total)]});
 if(x.other>.01)regionRows.push({cells:["Other (Published)","Asset mix","Issuer disclosed Other; constituents unspecified",euros(x.other),pct(x.other,x.total)]});
 if(x.proxyAsset>.01)regionRows.push({cells:["Proxy / Client-Input Allocation","Proxy or client input","Excluded from sourced look-through totals",euros(x.proxyAsset),pct(x.proxyAsset,x.total)]});
  if(x.unclassified>.01)regionRows.push({cells:["Unclassified / Not Disclosed","Source unavailable","Allocation not verified",euros(x.unclassified),pct(x.unclassified,x.total)]});
 regionRows.push({cells:["Total Portfolio","All holdings",portfolio.clientName,euros(x.total),"100.00%"]});
 return <Page size="A4" wrap style={s.page}>
  <Head tag={tag} title="Where Your Money Is Invested"
    subtitle="Household look-through breakdown by region, sector, disclosed holdings, risk profile and performance"/>
  <View style={s.meta}>
   <View style={s.metaRow}><Text style={s.metaLabel}>TOTAL PORTFOLIO VALUE</Text><Text style={s.metaValue}>{euros(x.total)}</Text>
    <Text style={s.metaLabel}>PREPARED FOR</Text><Text style={s.metaValue}>{portfolio.clientName}</Text></View>
   <View style={s.metaRow}><Text style={s.metaLabel}>PROVIDERS & PLANS</Text>
    <Text style={s.metaValue}>{x.providers+" Providers · "+x.policies+" Policies · "+x.funds+" Funds"}</Text>
    <Text style={s.metaLabel}>WEIGHTED VERIFIED RISK (1–7)</Text>
    <Text style={s.metaValue}>{x.weightedRisk===null?"Not available":x.weightedRisk.toFixed(1)+" / 7 ("+riskLabel(x.weightedRisk)+"); "+pct(x.rated,x.total)+" verified numeric"}</Text></View>
   <View style={s.metaRow}><Text style={s.metaLabel}>ASSET / REGION PROFILE</Text>
    <Text style={s.metaValue}>{pct(x.confirmed,x.total)+" classified / "+pct(x.unsplit,x.total)+" un-split"}</Text>
    <Text style={s.metaLabel}>SHARES / UNCLASSIFIED</Text>
    <Text style={s.metaValue}>{pct(x.equity,x.total)+" sourced / "+pct(x.proxyAsset,x.total)+" proxy / "+pct(x.unclassified,x.total)+" unclassified"}</Text></View>
  </View>
  <Text style={s.note}>OWNERSHIP SPLIT: {owner||"Not supplied"}</Text>
  <View style={s.callout}><Text style={s.note}>Your {euros(x.total)} portfolio consists of
  {(" "+euros(x.equity)+" ("+pct(x.equity,x.total)+") in sourced company shares, "+euros(x.nonEquity)+" ("+pct(x.nonEquity,x.total)+") in identified non-equity assets (bonds, property, alternatives and cash), "+euros(x.other)+" ("+pct(x.other,x.total)+") in Published Other (not classified further), "+euros(x.proxyAsset)+" ("+pct(x.proxyAsset,x.total)+") in proxy or client-input allocations, and "+euros(x.unclassified)+" ("+pct(x.unclassified,x.total)+") unclassified.")}</Text></View>
  <Section n="01" title="Where Your Money Is Invested by Region & Asset Type"/>
  <Table headers={["REGION OR ASSET TYPE","DATA SOURCE","MAIN FUNDS CONTRIBUTING","VALUE (€)","% SHARE"]}
    widths={["24%","14%","40%","12%","10%"]} rows={regionRows}/>
  <Section n="01A" title="Workbook Whole-Fund Regional Mix"/>
  <Table headers={["SOURCE REGION","DENOMINATOR","ESTIMATED VALUE (€)","% OF PORTFOLIO"]}
    widths={["34%","24%","22%","20%"]} rows={[
      ...x.portfolioRegions.map(r=>({cells:[r.name,"Whole fund",euros(r.value),pct(r.value,x.total)]})),
      {cells:["Not disclosed / not in workbook","Whole fund",euros(x.unclassifiedPortfolioRegion),pct(x.unclassifiedPortfolioRegion,x.total)]},
      {cells:["Total portfolio","All holdings",euros(x.total),"100.00%"],bold:true}
    ]}/>
  <Text style={s.note}>These regional figures use the workbook’s whole-fund denominator. “Region Other” is the source label and may include global, cash, bond, or otherwise unallocated exposure; it is not redistributed to geographic regions. Equity-only regional look-through above uses the separate fund-profile regional fields.</Text>
  <FundClassificationEvidence portfolio={portfolio} funds={funds} showProxies={false} compact/>
  {x.unsplit>.01&&<Text style={s.note}>{pct(x.unsplit,x.total)} of the portfolio has proxy, client-input, un-split or unavailable fund profile information. These values are excluded from sourced asset, regional and sector totals. Published asset splits within 0.2 percentage points of 100% are proportionally normalised for euro calculations to offset source rounding.</Text>}
  <Footer/>
 </Page>;
}
function PageTwo({portfolio,funds,tag="PORTFOLIO LOOK-THROUGH & PERFORMANCE DOSSIER"}:{portfolio:V3Portfolio;funds:FundEntry[];tag?:string}){
 const x=computeLookThrough(portfolio,funds);
 return <Page size="A4" wrap style={s.page}>
  <Head tag={tag}/>
  <Section n="02" title="Look-Through Equity Sector Exposure (GICS Breakdown)"/>
  <Table headers={["GICS SECTOR / ASSET SLEEVE","PORTFOLIO WEIGHT (0–100%)","EST. VALUE (€)","% OF PORTFOLIO","% OF EQUITY"]}
    widths={["31%","26%","17%","13%","13%"]} barColumn={1}
    rows={[
      ...x.sectors.map(r=>({cells:[r.name,"",euros(r.value),decimal(r.pct),decimal(r.equityPct)],
        barPct:r.pct,barColor:C.wine})),
      {cells:["Total Equity Sleeve","",euros(x.equity),pct(x.equity,x.total),"100.00%"],
        barPct:x.total?x.equity/x.total*100:0,barColor:C.wine,bold:true},
      {cells:["Identified Non-Equity Assets","",euros(x.nonEquity),pct(x.nonEquity,x.total),"—"],
        barPct:x.total?x.nonEquity/x.total*100:0,barColor:"#647080"},
      ...(x.other>.01?[{cells:["Published Other (not classified further)","",euros(x.other),pct(x.other,x.total),"—"],barPct:x.total?x.other/x.total*100:0,barColor:"#8A748A"}]:[]),
      ...(x.proxyAsset>.01?[{cells:["Proxy / Client-Input Allocation","",euros(x.proxyAsset),pct(x.proxyAsset,x.total),"—"],barPct:x.total?x.proxyAsset/x.total*100:0,barColor:"#B38B3C"}]:[]),
      ...(x.unclassified>.01?[{cells:["Unclassified Assets","",euros(x.unclassified),pct(x.unclassified,x.total),"—"],barPct:x.total?x.unclassified/x.total*100:0,barColor:"#888888"}]:[]),
      {cells:["Total Portfolio Allocation","",euros(x.total),"100.00%","100.00%"],
        barPct:100,barColor:C.wine,bold:true}
    ]}/>
  <Section n="03" title="Underlying Holdings Identified in Funds"/>
  <Table headers={["RANK","HOLDING NAME","FUNDS HOLDING THIS SECURITY","CONFIRMED VALUE"]}
    widths={["7%","30%","45%","18%"]}
    rows={x.companies.length?x.companies.map((r,i)=>({cells:[i+1,r.name,fundListShort(r.funds),r.value>0?euros(r.value)+"*":"Weight not supplied*"]}))
      :[{cells:["—","Holdings not provided","Enter Top-10 holdings in Fund Library","—"]}]}/>
  <Text style={s.note}>* Exact euro exposures require published security weights. Names without weights are alphabetical after the weighted names and do not establish a portfolio exposure ranking.</Text>
  <Text style={s.note}>Only sourced equity GICS percentages are assigned to a named sector. Proxy and client-input asset allocations are itemized separately and excluded from sourced asset, regional and sector totals. Proxy and client-input sector splits remain unclassified pending source review.</Text>
  <FundClassificationEvidence portfolio={portfolio} funds={funds} showMandates={false}/>
  <Footer/>
 </Page>;
}
function PageThree({portfolio,funds,tag="PORTFOLIO LOOK-THROUGH & PERFORMANCE DOSSIER"}:{portfolio:V3Portfolio;funds:FundEntry[];tag?:string}){
 const x=computeLookThrough(portfolio,funds);
 const providerGroups=new Map<string,typeof x.rows>();
 for(const h of x.rows)providerGroups.set(h.provider,[...(providerGroups.get(h.provider)??[]),h]);
 const rows:{cells:(string|number)[];bold?:boolean}[]=[];
 for(const [provider,items] of [...providerGroups].sort((a,b)=>a[0].localeCompare(b[0]))){
  for(const h of items){
   const proxy=h.profile?.Asset_Basis==="Proxy"||h.profile?.Asset_Basis==="Client-Input";
   const equityBasis=proxy?(h.profile?.Asset_Basis==="Proxy"?"Proxy":"Client input"):
    h.profile&&h.equityPct?decimal(h.equityPct):"—";
   rows.push({cells:[h.provider,h.policyNumber,h.profile?.Fund_Name||h.fundName,h.owner,riskCell(h.riskDisplay),
    equityBasis,proxy||!h.equityPct?"—":euros(h.equityValue),euros(h.value)]});
  }
  const amount=items.reduce((n,h)=>n+h.value,0),eq=items.reduce((n,h)=>n+h.equityValue,0);
  rows.push({cells:[provider+" subtotal",String(items.length)+" line(s)","","","",""+pct(eq,amount),euros(eq),euros(amount)],bold:true});
 }
 rows.push({cells:["Total Portfolio",String(x.rows.length)+" lines","","",x.weightedRisk?.toFixed(1)??"—",pct(x.equity,x.total),euros(x.equity),euros(x.total)],bold:true});
 return <Page size="A4" wrap style={s.page}>
  <Head tag={tag}/>
  <Section n="04" title="Portfolio Risk Profile (Verified 1–7 Ratings)"/>
  <View style={s.riskBox} wrap={false}>
     <View style={{width:"39%"}}>
       <View style={{width:119,alignItems:"center"}}>
         <Text style={{fontFamily:"Helvetica-Bold",fontSize:7.3,color:C.wine,marginBottom:3}}>Verified Risk Rating</Text>
         <Svg width={116} height={25} viewBox="0 0 116 25">
           {["#77777B","#3879B9","#727D34","#008B79","#703094","#B6602D","#E41E2B"].map((fill,i)=><React.Fragment key={i}>
             <Rect x={i*16+2} y={3} width={14} height={18} fill={fill}/>
             <Text x={i*16+9} y={15.5} textAnchor="middle" style={{fontSize:10.2,fontFamily:"Helvetica-Bold",fill:"#FFFFFF"}}>{i+1}</Text>
           </React.Fragment>)}
           {x.weightedRisk!==null?<Rect x={(Math.max(1,Math.min(7,Math.round(x.weightedRisk)))-1)*16+1} y={1} width={16} height={22} fill="none" stroke="#101010" strokeWidth={2.2}/>:null}
         </Svg>
       </View>
       <Text style={{fontSize:7.3,color:C.muted,marginTop:3}}>Weighted verified risk: {x.weightedRisk===null?"N/A":x.weightedRisk.toFixed(1)+" / 7 ("+riskLabel(x.weightedRisk)+")"}</Text>
     </View>
     <View style={{width:"59%",flexDirection:"row",flexWrap:"wrap",gap:4}}>
       {([
         ["Low (1–2)",x.riskBands.low],["Low–Med (3)",x.riskBands.lowMed],
         ["Medium (4)",x.riskBands.medium],["Med–High (5)",x.riskBands.medHigh],
         ["High (6–7)",x.riskBands.high]
       ] as [string,number][]).filter(([,n])=>n>0).map(([label,n])=>
         <Text key={label} style={s.riskPill}>{label}: {euros(n)} ({pct(n,x.total)})</Text>)}
     </View>
  </View>
  <Section n="05" title="Consolidated Holdings by Provider & Policy"/>
  <Table headers={["PROVIDER","POLICY","FUND MANDATE","OWNER(S)","RISK","EQ % / BASIS","SOURCED EQUITY (€)","TOTAL (€)"]}
    widths={["12%","12%","25%","14%","6%","8%","11%","12%"]} rows={rows} dense/>
  {tag.includes("SECTOR & POLICY")&&<FundClassificationEvidence portfolio={portfolio} funds={funds} compact/>}
  <Text style={s.note}>Look-through uses saved fund profiles and uploaded holdings. Unknown allocations are not safer assets. The verified risk profile excludes {pct(x.unrated,x.total)} of assets without a source-verified numeric 1–7 rating; unverified stored numbers and qualitative labels are not included in that score. The separate indicative portfolio-risk estimate can use a clearly labeled third-party rating, followed by a workbook-reported rating when no verified profile rating exists. Neither score models diversification.</Text>
  <Footer/>
 </Page>;
}
function PerformancePage({portfolio,compact}:{portfolio:V3Portfolio;compact?:boolean}){
 const x=performanceSummary(portfolio);
 const productPositive=x.byProduct.reduce((n,g)=>n+Math.max(0,g.gain),0);
 const providerPositive=x.byProvider.reduce((n,g)=>n+Math.max(0,g.gain),0);
 const barShare=(gain:number,total:number)=>total>0?Math.max(0,gain)/total*100:0;
 return <Page size="A4" wrap style={s.page}>
  <Head tag={compact?"PORTFOLIO PERFORMANCE REPORT":"PORTFOLIO LOOK-THROUGH & PERFORMANCE DOSSIER"}
    title={compact?"Portfolio Performance Review":undefined}
    subtitle={compact?"Product/provider results and policy performance, net of withdrawals":undefined}/>

  <Section n={compact?"01":"07"} title="Performance by Product Group & Provider"/>
  <Table headers={["PRODUCT GROUP","SHARE OF NET GAIN","NET INVESTED","BALANCE","NET GAIN (€)","RETURN (%)"]}
    widths={["32%","20%","14%","13%","12%","9%"]} barColumn={1} positiveColumns={[4,5]}
    rows={x.byProduct.length?x.byProduct.map(g=>({
      cells:[g.name+" ("+g.count+")","",euros(g.net),euros(g.balance),signed(g.gain),ret(g.returnPct)],
      barPct:barShare(g.gain,productPositive),barColor:C.green
    })):[{cells:["No product-level performance","", "—","—","—","—"],barPct:0}]}/>
  <View style={{marginTop:8}}/>
  <Table headers={["PROVIDER","SHARE OF NET GAIN","NET INVESTED","BALANCE","NET GAIN (€)","RETURN (%)"]}
    widths={["32%","20%","14%","13%","12%","9%"]} barColumn={1} positiveColumns={[4,5]}
    rows={x.byProvider.length?x.byProvider.map(g=>({
      cells:[g.name+" ("+g.count+")","",euros(g.net),euros(g.balance),signed(g.gain),ret(g.returnPct)],
      barPct:barShare(g.gain,providerPositive),barColor:C.green
    })):[{cells:["No provider-level performance","", "—","—","—","—"],barPct:0}]}/>
  <Section n={compact?"02":"06"} title="Cumulative Policy Performance (Net of Withdrawals)"/>
  <View style={s.strip}>
    <Metric label="TOTAL INVESTED" value={euros(x.invested)}/>
    <Metric label="TOTAL WITHDRAWN" value={euros(x.withdrawn)}/>
    <Metric label="NET INVESTMENT" value={euros(x.net)}/>
    <Metric label="CURRENT BALANCE" value={euros(x.balance)}/>
    <Metric label="NET GAIN / RETURN" value={signed(x.gain)+" ("+ret(x.returnPct)+")"} positive={x.gain>=0}/>
  </View>
  <Table headers={["PROVIDER","POLICY","POLICY TYPE","OWNER","START DATE","INVESTED","WITHDRAWN","NET INV.","BALANCE","GAIN","RETURN"]}
    widths={["10%","8%","12%","10%","10%","9%","9%","8%","9%","8%","7%"]} positiveColumns={[9,10]}
    rows={[...x.rows.map(r=>({cells:[r.provider,r.policyNumber,r.policyType,r.owner,r.startDate??"—",
      euros(r.invested),euros(r.withdrawn),euros(r.net),euros(r.currentValue),signed(r.gain),ret(r.returnPct)]})),
      {cells:["TOTAL",String(x.rows.length)+" policies","","","",euros(x.invested),euros(x.withdrawn),euros(x.net),euros(x.balance),signed(x.gain),ret(x.returnPct)],bold:true}]}/>
  <Text style={s.note}>Performance Methodology & Risk Warning: Net investment equals total contributions less withdrawals. Net gain equals current balance less net investment; the cumulative percentage return divides net gain by net investment where positive. This measures net capital change, not time-weighted or annualised performance. Recent contributions have had shorter investment periods. Past performance is not a reliable guide to future performance; values and exchange rates may fall as well as rise.</Text>
  <Footer/>
 </Page>;
}
function PerformanceHoldings({portfolio,funds}:{portfolio:V3Portfolio;funds:FundEntry[]}){
 const a=computeLookThrough(portfolio,funds),b=portfolioAnalysis(portfolio);
 return <Page size="A4" wrap style={s.page}>
  <Head tag="PORTFOLIO PERFORMANCE REPORT" title="Fund Holdings Schedule" subtitle="Consolidated holdings at the selected valuation date"/>

  <View style={s.strip}>
   <Metric label="TOTAL HOLDINGS" value={euros(a.total)}/>
   <Metric label="POLICY BALANCES" value={euros(b.portfolioValue)}/>
   <Metric label="DIFFERENCE" value={euros(a.total-b.portfolioValue)}/>
   <Metric label="MAPPED FUNDS" value={String(a.rows.filter(h=>h.profile).length)}/>
  </View>
  <Table headers={["PROVIDER","POLICY","FUND NAME","OWNER","RISK","EQUITY % / BASIS","VALUE"]}
    widths={["14%","14%","29%","13%","7%","10%","13%"]}
    dense rows={a.rows.map(h=>{const proxy=h.profile?.Asset_Basis==="Proxy"||h.profile?.Asset_Basis==="Client-Input";
   const equityBasis=proxy?(h.profile?.Asset_Basis==="Proxy"?"Proxy":"Client input"):
       h.profile&&h.equityPct?decimal(h.equityPct):"—";
      return {cells:[h.provider,h.policyNumber,h.profile?.Fund_Name||h.fundName,h.owner,riskCell(h.riskDisplay),equityBasis,euros(h.value)]};})}/>
  {a.proxyAsset>.01&&<Text style={s.note}>{euros(a.proxyAsset)} of proxy and client-input asset allocations are retained in a separate total and excluded from sourced equity percentages.</Text>}
  <FundClassificationEvidence portfolio={portfolio} funds={funds}/>
  {Math.abs(a.total-b.portfolioValue)>.02&&<View style={s.callout}>
    <Text style={s.note}>Reconciliation requires review: fund holdings total differs from policy balances by {euros(a.total-b.portfolioValue)}.</Text>
  </View>}
  <Footer/>
 </Page>;
}

/** Sector-and-policy report page 1: the fund look-through GICS table, not a generic dossier extract. */
function SectorSummaryPage({portfolio,funds}:{portfolio:V3Portfolio;funds:FundEntry[]}){
 const x=computeLookThrough(portfolio,funds);
 return <Page size="A4" wrap style={s.page}>
  <Head tag="OMEGA · SECTOR & POLICY REPORT" title="Equity Sector Allocation"
   subtitle="GICS look-through across the client's mapped fund holdings"/>

  <View style={s.strip}>
   <Metric label="TOTAL PORTFOLIO" value={euros(x.total)}/>
   <Metric label="COMPANY SHARES" value={euros(x.equity)}/>
   <Metric label="BONDS / FIXED INCOME" value={euros(x.bonds)}/>
   <Metric label="EQUITY % OF PORTFOLIO" value={pct(x.equity,x.total)}/>
   <Metric label="VERIFIED RISK (1–7)" value={x.weightedRisk===null?"N/A":x.weightedRisk.toFixed(1)}/>
  </View>
  <Section n="01" title="GICS Sector Exposure"/>
  <Table headers={["GICS SECTOR / ASSET SLEEVE","PORTFOLIO WEIGHT (0–100%)","EST. VALUE (€)","% OF PORTFOLIO","% OF EQUITY"]}
    widths={["31%","26%","17%","13%","13%"]} barColumn={1}
    rows={[
      ...x.sectors.map(r=>({cells:[r.name,"",euros(r.value),decimal(r.pct),decimal(r.equityPct)],
        barPct:r.pct,barColor:C.wine})),
      {cells:["Total Equity Sleeve","",euros(x.equity),pct(x.equity,x.total),"100.00%"],
        barPct:x.total?x.equity/x.total*100:0,bold:true,barColor:C.wine},
      {cells:["Identified Non-Equity Assets","",euros(x.nonEquity),pct(x.nonEquity,x.total),"—"],
        barPct:x.total?x.nonEquity/x.total*100:0,barColor:"#647080"},
      ...(x.other>.01?[{cells:["Published Other (not classified further)","",euros(x.other),pct(x.other,x.total),"—"],barPct:x.total?x.other/x.total*100:0,barColor:"#8A748A"}]:[]),
      ...(x.proxyAsset>.01?[{cells:["Proxy / Client-Input Allocation","",euros(x.proxyAsset),pct(x.proxyAsset,x.total),"—"],barPct:x.total?x.proxyAsset/x.total*100:0,barColor:"#B38B3C"}]:[]),
      ...(x.unclassified>.01?[{cells:["Unclassified Assets","",euros(x.unclassified),pct(x.unclassified,x.total),"—"],barPct:x.total?x.unclassified/x.total*100:0,barColor:"#888888"}]:[]),
      {cells:["Total Portfolio","",euros(x.total),"100.00%","100.00%"],
        barPct:100,bold:true,barColor:C.wine}
    ]}/>
  <Text style={s.note}>Named equity sectors use sourced GICS percentages from the saved fund profiles. Proxy and client-entered sector splits remain unclassified in look-through calculations pending source review.</Text>
  <Text style={s.note}>The next page consolidates holdings by provider and policy, including risk ratings and equity values.</Text>
  <Footer/>
 </Page>;
}
/** Region-and-Top-10 report page 2: company concentration only, with evidence caveats. */
function TopCompaniesPage({portfolio,funds}:{portfolio:V3Portfolio;funds:FundEntry[]}){
 const x=computeLookThrough(portfolio,funds);
 return <Page size="A4" wrap style={s.page}>
  <Head tag="OMEGA · REGION & TOP 10 REPORT" title="Largest Disclosed Holdings"
   subtitle="Top-10 securities and other holdings named in the mapped fund profiles"/>

  <View style={s.strip}>
   <Metric label="PORTFOLIO TOTAL" value={euros(x.total)}/>
   <Metric label="COMPANY SHARES" value={euros(x.equity)}/>
   <Metric label="EQUITY ALLOCATION" value={pct(x.equity,x.total)}/>
   <Metric label="TOP-10 NAMES" value={String(x.companies.length)}/>
   <Metric label="ASSET / REGION PROFILE" value={pct(x.confirmed,x.total)}/>
  </View>
  <Section n="02" title="Largest Holdings Identified in Your Funds"/>
  <Table headers={["RANK","HOLDING","FUNDS HOLDING SECURITY","CONFIRMED EURO EXPOSURE"]}
   widths={["8%","30%","42%","20%"]}
   rows={x.companies.length?x.companies.map((r,i)=>({cells:[
      i+1,r.name,fundListShort(r.funds),r.value>0?euros(r.value)+"*":"Weight not supplied"
   ]})):[{cells:["—","No constituents supplied","Add Top-10 companies to fund profiles","—"]}]}/>
  <Text style={s.note}>Top-10 holdings may include securities, fund units or commodities. Euro exposure is reported only when a published fund-level weight is available. Unweighted names are alphabetical after weighted names and are not an exposure ranking.</Text>
  <FundClassificationEvidence portfolio={portfolio} funds={funds} showMandates={false}/>
  <Text style={s.note}>The region overview on the preceding page is based on the same saved allocations and holdings values.</Text>
  <Footer/>
 </Page>;
}
export default function V3PerformancePdf({portfolio,funds=[]}:V3ReportProps){
 const format=reportFormat(portfolio.reportMode);
 return <Document author="Omega Financial Management" title={"Omega "+format.short+" Report"}>
 {format.id==="performance"?<>
   <PerformancePage portfolio={portfolio} compact/>
   <PerformanceHoldings portfolio={portfolio} funds={funds}/>
   <PortfolioWorkbookDataPage portfolio={portfolio} funds={funds}/>
 </>:format.id==="combined"?<>
   <PageOne portfolio={portfolio} funds={funds} tag="OMEGA · COMBINED LOOK-THROUGH REPORT"/>
   <PageTwo portfolio={portfolio} funds={funds} tag="OMEGA · COMBINED LOOK-THROUGH REPORT"/>
   <PortfolioWorkbookDataPage portfolio={portfolio} funds={funds}/>
 </>:format.id==="sector_policy"?<>
   <SectorSummaryPage portfolio={portfolio} funds={funds}/>
   <PageThree portfolio={portfolio} funds={funds} tag="OMEGA · SECTOR & POLICY REPORT"/>
   <PortfolioWorkbookDataPage portfolio={portfolio} funds={funds}/>
 </>:format.id==="region_top10"?<>
   <PageOne portfolio={portfolio} funds={funds} tag="OMEGA · REGION & TOP 10 REPORT"/>
   <TopCompaniesPage portfolio={portfolio} funds={funds}/>
   <PortfolioWorkbookDataPage portfolio={portfolio} funds={funds}/>
 </>:<>
   <PageOne portfolio={portfolio} funds={funds}/>
   <PageTwo portfolio={portfolio} funds={funds}/>
   <PageThree portfolio={portfolio} funds={funds}/>
   <PerformancePage portfolio={portfolio}/>
   <PortfolioWorkbookDataPage portfolio={portfolio} funds={funds}/>
 </>}
 </Document>;
}
