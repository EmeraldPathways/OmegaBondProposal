import test from "node:test";
import assert from "node:assert/strict";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {renderToBuffer} from "@react-pdf/renderer";
import {getDocument} from "pdfjs-dist/legacy/build/pdf.mjs";
import {V3_REPORT_FORMATS} from "../src/lib/v3-report-formats";
import {computeLookThrough,emptyFundProfile,type FundEntry} from "../src/lib/v3-fund-profiles";
import {portfolioAnalysis,type V3Portfolio} from "../src/lib/v3-portfolio";
import V3PerformancePdf from "../src/lib/pdf/v3-performance-report";

const baseline=JSON.parse(readFileSync(new URL("../audit/funds-baseline-2026-12-10.json",import.meta.url),"utf8"));
const workbookChanges=JSON.parse(readFileSync(new URL("../audit/portfolio-lookup-changeset-2026-12-15.json",import.meta.url),"utf8"));
const workbookFields=new Map<string,any>(workbookChanges.updates.map((item:any)=>[item.fund_id,item.proposed_portfolio_fields]));
const riskLedger=JSON.parse(readFileSync(new URL("../audit/risk-profile-verification-2026-12-10.json",import.meta.url),"utf8"));
const riskEvidence=new Map<string,any>(riskLedger.funds.map((item:any)=>[item.fund_id,item]));
const proposals=["aviva","aviva-partial","aviva-additional","new-ireland","new-ireland-final-eight","aviva-aims-mandate","zurich-supercapp","zurich-partial"]
 .flatMap(name=>JSON.parse(readFileSync(new URL(`../audit/proposed-${name}-2026-12-10.json`,import.meta.url),"utf8")).changes);
const updates=new Map<string,any>(proposals.map((change:any)=>[change.fund_id,change.proposed_payload]));
function profileFor(id:string,base:any){
 const profile=updates.get(id)??base;
 const risk=riskEvidence.get(id);
 if(!risk)return profile;
 return {...profile,Risk_Rating_Status:risk.status,
  ...(risk.risk_qualitative_label?{Risk_Qualitative_Label:risk.risk_qualitative_label}:{}),
  ...(risk.source?{Risk_Rating_Source:risk.source}:{}),
  ...(risk.provenance?{Risk_Rating_Provenance:risk.provenance}:{}),
  ...(risk.verified_on?{Risk_Rating_Verified_On:risk.verified_on}:{})};
}
const names=["Aviva Fix Alloc ESG 80","New Ireland Balanced Managed","Zurich SuperCAPP",
 "Standard Life Ireland MyFolio Active III","Aviva AIMS Target Return Series B"];
const amounts=[100000,60000,40000,25000,15000];
const funds:FundEntry[]=baseline.rows.filter((row:any)=>names.includes(row.name)).map((row:any)=>({
 id:row.fund_id,name:row.name,provider:row.provider,profile:profileFor(row.fund_id,row.payload),
 version:row.version,custom:false
}));
const portfolio:V3Portfolio={
 clientName:"Evidence Test Client",valuationDate:"2026-12-10",sourceFilename:"Evidence-Portfolios.xlsx",
 ownershipMode:"as-listed",consolidation:"policy_fund",reportMode:"dossier",
 holdings:names.map((name,i)=>({id:`h${i}`,provider:funds.find(f=>f.name===name)!.provider,
  owner:"Evidence Test Client",policyNumber:`P${i}`,fundName:name,value:amounts[i],
  mappedFundId:funds.find(f=>f.name===name)!.id})),
 policies:names.map((name,i)=>({id:`p${i}`,provider:funds.find(f=>f.name===name)!.provider,
  owner:"Evidence Test Client",policyNumber:`P${i}`,policyType:"Pension",startDate:"2020-01-01",
  invested:amounts[i]-1000,withdrawn:0,currentValue:amounts[i]}))
};


test("Final 15 December lookup reconciles all 107 active funds and four-region mix",()=>{
 assert.equal(workbookChanges.updates.length,107);
 assert.equal(workbookChanges.validation.exactNormalizedIdentityMatches,104);
 assert.equal(workbookChanges.validation.identityAliasMatches,3);
 assert.equal(workbookChanges.validation.extrasExcluded,9);
 assert.equal(workbookChanges.validation.positiveUnclassifiedCount,2);
 assert.equal(workbookChanges.validation.negativeRawUnclassifiedCount,6);
 assert.equal(workbookChanges.validation.reconciledRegionGapCount,0);
 assert.equal(workbookChanges.validation.derivedRegionalMappings[0].finalEuropePct,43.6);
 for(const item of workbookChanges.updates){
  const p=item.proposed_portfolio_fields;
  const known=p.Portfolio_Equity_Pct+p.Portfolio_Bonds_Pct+p.Portfolio_Property_Pct+
   p.Portfolio_Alternatives_Pct+p.Portfolio_Cash_Pct+p.Portfolio_Published_Other_Pct+
   p.Portfolio_Unclassified_Pct;
  assert.ok(Math.abs(known*p.Portfolio_Asset_Normalization_Factor-100)<.01,item.fund_name+" asset total");
  const sourceRegionTotal=p.Portfolio_Region_Europe_Pct+p.Portfolio_Region_US_Pct+
   p.Portfolio_Region_Asia_Pct+p.Portfolio_Region_Other_Pct;
  assert.ok(sourceRegionTotal>=99.99&&sourceRegionTotal<=100.21,item.fund_name+" source region total");
  assert.equal(p.Portfolio_Region_Unclassified_Pct,0,item.fund_name+" regional unknown");
  assert.equal(p.Portfolio_Asset_Status,"Reconciled");
  assert.equal(p.Portfolio_Risk_Status,"Reconciled");
  assert.ok(Number.isInteger(p.Portfolio_Risk_Rating)&&p.Portfolio_Risk_Rating>=1&&p.Portfolio_Risk_Rating<=7);
 }
 const slItem=workbookChanges.updates.find((item:any)=>item.fund_name==="Standard Life Ireland MyFolio Active II")!;
 const niItem=workbookChanges.updates.find((item:any)=>item.fund_name==="New Ireland Income & Growth")!;
 const selected=[slItem,niItem];
 const sampleFunds:FundEntry[]=selected.map((item:any)=>{
  const row=baseline.rows.find((r:any)=>r.fund_id===item.fund_id);
  return {id:item.fund_id,name:item.fund_name,provider:item.provider,
   profile:{...profileFor(item.fund_id,row.payload),...item.proposed_portfolio_fields},version:row.version,custom:false};
 });
 const p={...portfolio,holdings:sampleFunds.map((f,i)=>({...portfolio.holdings[0],id:"final-"+i,
   provider:f.provider,fundName:f.name,policyNumber:"FINAL-"+i,value:50000,mappedFundId:f.id})),
  policies:sampleFunds.map((f,i)=>({...portfolio.policies[0],id:"final-policy-"+i,
   provider:f.provider,policyNumber:"FINAL-"+i,invested:49000,currentValue:50000}))};
 const x=computeLookThrough(p,sampleFunds);
 assert.equal(x.total,100000);
 assert.ok(Math.abs(x.equity+x.bonds+x.property+x.alts+x.cash+x.other+x.unclassified-x.total)<.01);
 assert.equal(x.unclassified,0);
 assert.equal(x.unclassifiedPortfolioRegion,0);
 assert.ok(Math.abs(x.portfolioRegions.reduce((sum,r)=>sum+r.value,0)-x.total)<.01);
 assert.equal(x.weightedPortfolioRisk,4);
 const overItem=workbookChanges.updates.find((item:any)=>item.fund_name==="Aviva Cash Fund")!;
 assert.ok(overItem.source_values.source_region_total_pct>100);
 const overRow=baseline.rows.find((r:any)=>r.fund_id===overItem.fund_id);
 const overFund:FundEntry={id:overItem.fund_id,name:overItem.fund_name,provider:overItem.provider,
  profile:{...profileFor(overItem.fund_id,overRow.payload),...overItem.proposed_portfolio_fields},
  version:overRow.version,custom:false};
 const overPortfolio={...portfolio,holdings:[{...portfolio.holdings[0],id:"region-over",
  provider:overFund.provider,fundName:overFund.name,policyNumber:"REGION-OVER",value:100000,mappedFundId:overFund.id}],
  policies:[{...portfolio.policies[0],id:"region-over-policy",provider:overFund.provider,
   policyNumber:"REGION-OVER",invested:99000,currentValue:100000}]};
 const overLook=computeLookThrough(overPortfolio,[overFund]);
 assert.equal(overLook.unclassifiedPortfolioRegion,0);
 assert.ok(Math.abs(overLook.portfolioRegions.reduce((sum,r)=>sum+r.value,0)-100000)<.01);
});

test("Evidence-backed multi-provider portfolio reconciles unknown, Other, regions and risk",()=>{
 const x=computeLookThrough(portfolio,funds);
 assert.equal(portfolioAnalysis(portfolio).difference,0);
 assert.equal(x.total,240000);
 const roundedSourceScale=100/100.01;
 assert.ok(Math.abs(x.equity-(80130*roundedSourceScale+59995))<.001);
 assert.ok(Math.abs(x.bonds-(16860*roundedSourceScale+59635))<.001);
 assert.ok(Math.abs(x.other-3020*roundedSourceScale)<.001);
 assert.equal(x.unclassified,15000);
 assert.equal(x.rated,165000);
 assert.equal(x.unrated,75000);
 assert.ok(Math.abs((x.weightedRisk??0)-(680/165))<.001);
 assert.ok(Math.abs(x.equity+x.otherClassified+x.unclassified-x.total)<.2,
  JSON.stringify({equity:x.equity,otherClassified:x.otherClassified,unclassified:x.unclassified,total:x.total}));
 assert.ok(Math.abs(x.regions.reduce((a,r)=>a+r.value,0)+x.unclassifiedRegion-x.equity)<.2);
 assert.ok(Math.abs(x.sectors.reduce((a,r)=>a+r.value,0)-x.equity)<.2);
});

test("All five PDF formats render without the removed fund-data appendix",async()=>{
 for(const format of V3_REPORT_FORMATS){
  const buffer=await renderToBuffer(V3PerformancePdf({portfolio:{...portfolio,reportMode:format.id},funds}));
  if(process.env.OMEGA_AUDIT_OUTPUT){
   mkdirSync(process.env.OMEGA_AUDIT_OUTPUT,{recursive:true});
   writeFileSync(`${process.env.OMEGA_AUDIT_OUTPUT}/illustrative-${format.id}.pdf`,buffer);
  }
  assert.equal(buffer.subarray(0,5).toString("ascii"),"%PDF-");
  const task=getDocument({data:new Uint8Array(buffer),useSystemFonts:true});
  const pdf=await task.promise;
  assert.ok(pdf.numPages>=format.pages,format.id+" keeps its standard sections; variable workbook detail may add pages");
  const pages=await Promise.all(Array.from({length:pdf.numPages},(_,i)=>pdf.getPage(i+1).then(p=>p.getTextContent())));
  const pageTexts=pages.map(p=>p.items.map(item=>(item as {str?:string}).str??"").join(" "));
  for(const [index,pageText] of pageTexts.entries()){
   assert.match(pageText,/PREPARED\s+FOR/,format.id+" page "+(index+1)+" has the client header");
   assert.match(pageText,/Evidence Test Client/,format.id+" page "+(index+1)+" shows the client name");
  }
  const content=pageTexts.join(" ");
  if(format.id!=="performance"){
   assert.match(content,/240,000/,format.id+" portfolio valuation");
   assert.match(content,/Unclassified/i,format.id+" retains any unclassified aggregate exposure");
  }
  if(format.id==="dossier")assert.match(content,/Risk Rating/);
  assert.doesNotMatch(content,/(These regional figures use the workbook|Published asset splits within|Names without weights are alphabetical|Only sourced equity GICS percentages|Proxy and client-input asset allocations are itemized separately|Look-through uses saved fund profiles and uploaded holdings|The verified risk profile excludes|Performance Methodology & Risk Warning|Net investment equals total contributions less withdrawals|Past performance is not a reliable guide to future performance)/i,
   format.id+" removes all user-identified PDF notes");
  assert.doesNotMatch(content,/Published Fund Data & Method Notes|Portfolio Asset Allocation & Risk by Fund|Source Breakdown Detail & Portfolio Analysis \/ Liquidity Notes/,
   format.id+" omits the workbook appendix and any following pages");
  await task.destroy();
 }
});

test("All five PDF formats omit the workbook data appendix and its following detail",async()=>{
 const name="Illustrative Workbook Balanced Fund";
 const sourceProfile={...emptyFundProfile(),Provider:"Aviva",Fund_Name:name,
  Risk_Rating:5,Risk_Rating_Status:"Verified" as const,
  Portfolio_Source_File:"Fund_Lookup_Table Updated(2).xlsx",Portfolio_Source_Row:12,
  Portfolio_Data_Received_On:"2026-12-15",Portfolio_Asset_Status:"Reported" as const,
  Portfolio_Asset_Total_Pct:99.5,Portfolio_Raw_Unclassified_Pct:-.5,
  Portfolio_Equity_Pct:60,Portfolio_Bonds_Pct:39.5,Portfolio_Property_Pct:0,
  Portfolio_Alternatives_Pct:0,Portfolio_Cash_Pct:0,Portfolio_Published_Other_Pct:0,
  Portfolio_Unclassified_Pct:0,Portfolio_Asset_Normalization_Factor:100/99.5,
  Portfolio_Risk_Rating:4,Portfolio_Risk_Status:"Reported" as const,
  Portfolio_Return_1Y_Pct:8,Portfolio_Return_Reporting_Date:"30 September 2026",
  Portfolio_Return_Quote_Basis:"Net of AMC",
  Portfolio_Regional_Breakdown_Detail:"Europe 42%; US 33%; Asia 12%; Other 13%.",
  Portfolio_Sector_Breakdown_Detail:"Financials 17%; Corporate bonds 39.5%; Other 43.5%.",
  Portfolio_Analysis_Liquidity_Notes:"Daily dealing; settlement generally T+3."};
 const sourceFund:FundEntry={id:"source-fund",name,provider:"Aviva",profile:sourceProfile,version:1,custom:false};
 const h={id:"source-holding",provider:"Aviva",owner:"Evidence Test Client",policyNumber:"SOURCE-1",fundName:name,value:100000,mappedFundId:sourceFund.id};
 const policy={id:"source-policy",provider:"Aviva",owner:h.owner,policyNumber:h.policyNumber,policyType:"Pension",startDate:"2020-01-01",invested:95000,withdrawn:0,currentValue:100000};
 for(const format of V3_REPORT_FORMATS){
  const buffer=await renderToBuffer(V3PerformancePdf({portfolio:{...portfolio,holdings:[h],policies:[policy],reportMode:format.id},funds:[sourceFund]}));
  const task=getDocument({data:new Uint8Array(buffer),useSystemFonts:true});
  const pdf=await task.promise;
  assert.ok(pdf.numPages>=format.pages,format.id+" retains all base sections");
  const pages=await Promise.all(Array.from({length:pdf.numPages},(_,i)=>pdf.getPage(i+1).then(page=>page.getTextContent())));
  const content=pages.map(page=>page.items.map(item=>(item as {str?:string}).str??"").join(" ")).join(" ");
  assert.doesNotMatch(content,/Published Fund Data & Method Notes|Portfolio Asset Allocation & Risk by Fund|Source Breakdown Detail & Portfolio Analysis \/ Liquidity Notes|Daily dealing; settlement generally T\+3|Performance Methodology & Risk Warning|Third-party or workbook-reported rating; not provider verified/i,
   format.id+" omits this page and all later workbook-detail pages");
  await task.destroy();
 }
});

test("All five PDF formats omit appendix-only portfolio-risk details",async()=>{
 const name="New Ireland Passive IRIS 2033";
 const profile={...emptyFundProfile(),Provider:"New Ireland",Fund_Name:name,
  Risk_Rating:3,Risk_Rating_Status:"Unverified" as const,
  Portfolio_Source_File:"Fund_Lookup_Table Updated(2).xlsx",Portfolio_Source_Row:31,
  Portfolio_Asset_Status:"Reported" as const,Portfolio_Asset_Total_Pct:100,
  Portfolio_Equity_Pct:40,Portfolio_Bonds_Pct:60,Portfolio_Property_Pct:0,
  Portfolio_Alternatives_Pct:0,Portfolio_Cash_Pct:0,Portfolio_Published_Other_Pct:0,
  Portfolio_Unclassified_Pct:0,Portfolio_Risk_Rating:4,Portfolio_Risk_Status:"Reported" as const};
 const fund:FundEntry={id:"iris-third-party",provider:"New Ireland",name,profile,version:1,custom:false};
 const holding={id:"iris-holding",provider:"New Ireland",owner:"Evidence Test Client",policyNumber:"IRIS-1",
  fundName:name,value:100000,mappedFundId:fund.id};
 const policy={id:"iris-policy",provider:"New Ireland",owner:holding.owner,policyNumber:holding.policyNumber,
  policyType:"Pension",startDate:"2020-01-01",invested:95000,withdrawn:0,currentValue:100000};
 const testPortfolio={...portfolio,holdings:[holding],policies:[policy]};
 for(const format of V3_REPORT_FORMATS){
  const buffer=await renderToBuffer(V3PerformancePdf({portfolio:{...testPortfolio,reportMode:format.id},funds:[fund]}));
  const task=getDocument({data:new Uint8Array(buffer),useSystemFonts:true});
  const pdf=await task.promise;
  const pages=await Promise.all(Array.from({length:pdf.numPages},(_,i)=>pdf.getPage(i+1).then(page=>page.getTextContent())));
  const content=pages.map(page=>page.items.map(item=>(item as {str?:string}).str??"").join(" ")).join(" ");
  assert.doesNotMatch(content,/Published Fund Data & Method Notes|Weighted portfolio risk: 3\.00 \/ 7|3\/7 third-party \(not provider verified\)|workbook reports 4\/7 and the conflict is retained for review|Third-party or workbook-reported rating; not provider verified/i,
   format.id+" omits the removed appendix details");
  await task.destroy();
 }
});

test("All report formats keep manual holdings separate and use only existing asset categories",async()=>{
 const name="Illustrative Manual Holding";
 const proxyFund:FundEntry={id:"proxy-fund",name,provider:"Illustrative Provider",version:1,custom:false,
  profile:{...emptyFundProfile(),Provider:"Illustrative Provider",Fund_Name:name,Factsheet_Date:"30/11/2026",
   Asset_Basis:"Client-Input",Region_Basis:"Exact",GICS_Basis:"Exact",Risk_Rating:4,
   Equity_Pct:60,Bonds_Pct:40,Property_Pct:0,Alts_Pct:0,Cash_Pct:0,Other_Pct:0,Unclassified_Pct:0,
   Reg_NorthAmerica_Pct:100,GICS_IT_Pct:100}};
 const h={id:"manual-holding",provider:proxyFund.provider,owner:"Evidence Test Client",policyNumber:"MANUAL-1",
  fundName:name,value:100000,mappedFundId:proxyFund.id};
 const policy={id:"manual-policy",provider:proxyFund.provider,owner:h.owner,policyNumber:h.policyNumber,
  policyType:"Pension",startDate:"2020-01-01",invested:100000,withdrawn:0,currentValue:100000};
 const p={...portfolio,holdings:[h],policies:[policy]};
 const look=computeLookThrough(p,[proxyFund]);
 assert.equal(look.equity,0);assert.equal(look.bonds,0);assert.equal(look.proxyAsset,100000);
 assert.equal(look.unclassified,0);assert.equal(look.confirmed,0);assert.equal(look.unsplit,100000);
 for(const format of V3_REPORT_FORMATS){
  const buffer=await renderToBuffer(V3PerformancePdf({portfolio:{...p,reportMode:format.id},funds:[proxyFund]}));
  const task=getDocument({data:new Uint8Array(buffer),useSystemFonts:true});
  const pdf=await task.promise;
  assert.ok(pdf.numPages>=format.pages,format.id+" keeps its standard sections with a separate manual holding");
  const pages=await Promise.all(Array.from({length:pdf.numPages},(_,i)=>pdf.getPage(i+1).then(page=>page.getTextContent())));
  const content=pages.map(page=>page.items.map(item=>(item as {str?:string}).str??"").join(" ")).join(" ");
  assert.match(content,/Unclassified/i,format.id+" uses the existing unclassified asset category");
  if(["dossier","sector_policy","performance"].includes(format.id))
   assert.match(content,/Manual holding/i,format.id+" identifies the manual position separately");
  assert.doesNotMatch(content,/MANUAL HOLDINGS|SHARES \/ UNCLASSIFIED/i,format.id+" removes redundant header labels");
  assert.doesNotMatch(content,/Proxy|Client.?Input|Client input/i,format.id+" removes proxy/client-input labels");
  await task.destroy();
 }
});

test("All report formats omit the fund-level proxy allocation schedule",async()=>{
 const names=["New Ireland PruFund Growth","Aviva AIMS Target Return Series B"];
 const selected:FundEntry[]=baseline.rows.filter((row:any)=>names.includes(row.name)).map((row:any)=>({
  id:row.fund_id,name:row.name,provider:row.provider,profile:profileFor(row.fund_id,row.payload),
  version:row.version,custom:false
 }));
 const holdings=selected.map((f,i)=>({id:`classified-${i}`,provider:f.provider,owner:"Evidence Test Client",
  policyNumber:`CLASS-${i}`,fundName:f.name,value:50000,mappedFundId:f.id}));
 const policies=holdings.map((h,i)=>({id:`classified-policy-${i}`,provider:h.provider,owner:h.owner,
  policyNumber:h.policyNumber,policyType:"Pension",startDate:"2020-01-01",
  invested:50000,withdrawn:0,currentValue:50000}));
 const p={...portfolio,holdings,policies};
 for(const format of V3_REPORT_FORMATS){
  const buffer=await renderToBuffer(V3PerformancePdf({portfolio:{...p,reportMode:format.id},funds:selected}));
  const task=getDocument({data:new Uint8Array(buffer),useSystemFonts:true});
  const pdf=await task.promise;
  const pages=await Promise.all(Array.from({length:pdf.numPages},(_,i)=>pdf.getPage(i+1).then(page=>page.getTextContent())));
  const content=pages.map(page=>page.items.map(item=>(item as {str?:string}).str??"").join(" ")).join(" ");
  assert.doesNotMatch(content,/Fund-Level Proxy Asset Allocations|FUND DATA BASIS|43\.5%|Mandate Disclosed; Numeric Mix Unavailable/i,
   format.id+" omits the removed fund-level allocation appendix");
  assert.doesNotMatch(content,/Proxy|Client.?Input|Client input/i,
   format.id+" removes proxy/client-input labels");
  await task.destroy();
 }
});

test("Workbook figures and risk ratings override legacy manual-input metadata, including 0% equity",async()=>{
 const name="New Ireland Reconciled Bond Fund";
 const profile={...emptyFundProfile(),Provider:"New Ireland",Fund_Name:name,Asset_Basis:"Client-Input" as const,
  Portfolio_Source_File:"Final Fund Lookup.xlsx",Portfolio_Asset_Status:"Reconciled" as const,
  Portfolio_Equity_Pct:0,Portfolio_Bonds_Pct:100,Portfolio_Property_Pct:0,Portfolio_Alternatives_Pct:0,
  Portfolio_Cash_Pct:0,Portfolio_Published_Other_Pct:0,Portfolio_Unclassified_Pct:0,
  Portfolio_Risk_Rating:3,Portfolio_Risk_Status:"Reconciled" as const};
 const fund:FundEntry={id:"final-bond",provider:"New Ireland",name,profile,version:1,custom:false};
 const h={id:"final-bond-holding",provider:fund.provider,owner:"Evidence Test Client",policyNumber:"BOND-1",
  fundName:name,value:100000,mappedFundId:fund.id};
 const policy={id:"final-bond-policy",provider:fund.provider,owner:h.owner,policyNumber:h.policyNumber,
  policyType:"Pension",startDate:"2020-01-01",invested:95000,withdrawn:0,currentValue:100000};
 const p={...portfolio,holdings:[h],policies:[policy]};
 const look=computeLookThrough(p,[fund]);
 assert.equal(look.equity,0);assert.equal(look.bonds,100000);assert.equal(look.rows[0].riskDisplay,"3");
 for(const format of V3_REPORT_FORMATS){
  const buffer=await renderToBuffer(V3PerformancePdf({portfolio:{...p,reportMode:format.id},funds:[fund]}));
  const task=getDocument({data:new Uint8Array(buffer),useSystemFonts:true});
  const pdf=await task.promise;
  const pages=await Promise.all(Array.from({length:pdf.numPages},(_,i)=>pdf.getPage(i+1).then(page=>page.getTextContent())));
  const content=pages.map(page=>page.items.map(item=>(item as {str?:string}).str??"").join(" ")).join(" ");
  assert.match(content,/3/,format.id+" shows the reconciled risk rating");
  assert.doesNotMatch(content,/Proxy|Client.?Input|Client input/i,format.id+" uses workbook data without legacy labels");
  if(["dossier","sector_policy","performance"].includes(format.id)){
   assert.match(content,/0\.00%/,format.id+" displays reconciled zero equity");
   if(format.id==="dossier"||format.id==="sector_policy")
    assert.match(content,/EQUITY VALUE \(€\)/,format.id+" uses the corrected holdings header");
  }
  await task.destroy();
 }
});

test("Dossier combines regions first, hides zero asset rows and weights risk by holding value",async()=>{
 const sample:FundEntry[]=[
  {id:"bonds",provider:"Example",name:"Example Bond",version:1,custom:false,
   profile:{...emptyFundProfile(),Provider:"Example",Fund_Name:"Example Bond",
    Portfolio_Asset_Status:"Reconciled",Portfolio_Bonds_Pct:100,Portfolio_Equity_Pct:0,
    Portfolio_Property_Pct:0,Portfolio_Alternatives_Pct:0,Portfolio_Cash_Pct:0,
    Portfolio_Published_Other_Pct:0,Portfolio_Unclassified_Pct:0,
    Portfolio_Risk_Rating:2,Portfolio_Risk_Status:"Reconciled"}},
  {id:"equity",provider:"Example",name:"Example Equity",version:1,custom:false,
   profile:{...emptyFundProfile(),Provider:"Example",Fund_Name:"Example Equity",
    Portfolio_Asset_Status:"Reconciled",Portfolio_Bonds_Pct:0,Portfolio_Equity_Pct:100,
    Portfolio_Property_Pct:0,Portfolio_Alternatives_Pct:0,Portfolio_Cash_Pct:0,
    Portfolio_Published_Other_Pct:0,Portfolio_Unclassified_Pct:0,
    Portfolio_Risk_Rating:6,Portfolio_Risk_Status:"Reconciled"}}
 ];
 const holdings=sample.map((f,i)=>({...portfolio.holdings[0],id:"weighted-"+i,
  provider:f.provider,fundName:f.name,mappedFundId:f.id,policyNumber:"WEIGHT-"+i,value:i?25000:75000}));
 const p={...portfolio,holdings,reportMode:"dossier" as const};
 assert.equal(computeLookThrough(p,sample).weightedPortfolioRisk,3);
 const task=getDocument({data:new Uint8Array(await renderToBuffer(V3PerformancePdf({portfolio:p,funds:sample}))),useSystemFonts:true});
 const pdf=await task.promise;
 const pages=await Promise.all(Array.from({length:pdf.numPages},(_,i)=>pdf.getPage(i+1).then(page=>page.getTextContent())));
 const text=pages.map(page=>page.items.map(item=>(item as {str?:string}).str??"").join(" ")).join(" ");
 const start=text.indexOf("Where Your Money Is Invested by Region and Asset Type");
 const region=text.indexOf("By Region",start), asset=text.indexOf("By Asset Type",region);
 const end=text.indexOf("Look-Through Equity Sector Exposure",asset);
 assert.ok(start>=0&&region>start&&asset>region&&end>asset,"region table precedes asset table");
 const assetText=text.slice(asset,end);
 assert.match(assetText,/Bonds \/ Fixed Income/);assert.match(assetText,/Equity/);
 assert.doesNotMatch(assetText,/Property|Alternatives|Cash \/ Money Market|Published Other|Unclassified/);
 assert.doesNotMatch(text,/SHARES \/ UNCLASSIFIED|MANUAL HOLDINGS \(SEPARATE FROM FUND HOLDINGS\)/i);
 assert.match(text,/Weighted portfolio risk:\s*3\.0\s*\/\s*7/);
 const policy=text.indexOf("Cumulative Policy Performance (Net of Withdrawals)");
 const product=text.indexOf("Performance by Product Group & Provider");
 assert.ok(policy>0&&product>policy,"policy section precedes product and provider section");
 await task.destroy();
});

test("Full Dossier retains every active fund in a 107-holding portfolio",async()=>{
 const allFunds:FundEntry[]=baseline.rows.map((row:any)=>{const profile=profileFor(row.fund_id,row.payload);
  return {id:row.fund_id,name:row.name,provider:row.provider,
   profile:workbookFields.has(row.fund_id)?{...profile,...workbookFields.get(row.fund_id)}:profile,
   version:row.version,custom:false};
 });
 const holdings=allFunds.map((f,i)=>({id:`all-${i}`,provider:f.provider,owner:"Evidence Test Client",
  policyNumber:`ALL-${i}`,fundName:f.name,value:1000,mappedFundId:f.id}));
 const policies=holdings.map((h,i)=>({id:`policy-${i}`,provider:h.provider,owner:h.owner,
  policyNumber:h.policyNumber,policyType:"Pension",startDate:"2020-01-01",
  invested:950,withdrawn:0,currentValue:1000}));
 const p={...portfolio,holdings,policies,reportMode:"dossier" as const};
 assert.equal(portfolioAnalysis(p).difference,0);
 const look=computeLookThrough(p,allFunds);
 assert.equal(look.rows.length,107);
 const missingRisk=look.rows.filter(row=>!/^\d(?:\.\d)?$/.test(row.riskDisplay??""));
 assert.deepEqual(missingRisk.map(row=>row.fundName),[],"each active fund displays its reconciled workbook risk rating");
 assert.ok(Math.abs(look.portfolioRegions.reduce((sum,r)=>sum+r.value,0)-look.total)<.01,
  "the four published regions reconcile without an extra region bucket");
 assert.ok(Math.abs(look.unclassifiedPortfolioRegion)<.01);
 const task=getDocument({data:new Uint8Array(await renderToBuffer(V3PerformancePdf({portfolio:p,funds:allFunds}))),useSystemFonts:true});
 const pdf=await task.promise;
 const pages=await Promise.all(Array.from({length:pdf.numPages},(_,i)=>pdf.getPage(i+1).then(page=>page.getTextContent())));
 const text=pages.map(page=>page.items.map(item=>(item as {str?:string}).str??"").join(" ")).join(" ");
 const compressed=text.toLowerCase().replace(/[^a-z0-9]/g,"");
 const missing=allFunds.filter(f=>!compressed.includes(f.name.toLowerCase().replace(/[^a-z0-9]/g,"")));
 assert.deepEqual(missing.map(f=>f.name),[],`${pdf.numPages} pages, missing holdings`);
 assert.match(text,/Where Your Money Is Invested by Region and Asset Type/);
  assert.ok(text.indexOf("By Region")<text.indexOf("By Asset Type"),"regions appear first");
  assert.match(text,/Region Totals/);
  assert.doesNotMatch(text,/Proxy|Client.?Input|Client input/i);
  assert.doesNotMatch(text,/Workbook Whole-Fund Regional Mix|Fund-Level Proxy Asset Allocations|These regional figures use the workbook's whole-fund denominator/i);
  const normalizedText=text.toUpperCase().replace(/[^A-Z0-9]/g,"");
  const sectionSequence=["SECTION01","SECTION02","SECTION03","SECTION04","SECTION05","SECTION06","SECTION07"];
  let position=-1;
  for(const section of sectionSequence){const next=normalizedText.indexOf(section,position+1);assert.ok(next>position,section+" appears in order");position=next;}
 assert.doesNotMatch(text,/Published Fund Data & Method Notes|Portfolio analysis & liquidity notes:|Sector breakdown detail:/i);
 await task.destroy();
});

