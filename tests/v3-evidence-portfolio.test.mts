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
const workbookChanges=JSON.parse(readFileSync(new URL("../audit/portfolio-lookup-changeset-2026-12-14.json",import.meta.url),"utf8"));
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

test("All five PDF formats render evidence-backed funds and disclose incomplete allocation",async()=>{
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
  const content=pages.map(p=>p.items.map(item=>(item as {str?:string}).str??"").join(" ")).join(" ");
  if(format.id!=="performance"){
   assert.match(content,/240,000/,format.id+" portfolio valuation");
   assert.match(content,/Aviva Fix Alloc ESG 80|Aviva Fixed ESG 80/,format.id+" mapped holding");
  }
  assert.match(content,/Numeric Asset Allocation Unavailable/,format.id+" names the unsplit fund data clearly");
  assert.match(content,/Aviva AIMS Target Return Series B/,format.id+" retains the unsplit fund in the disclosure");
  if(format.id==="dossier"){
   assert.match(content,/Unclassified \/ Not Disclosed/);
   assert.match(content,/Other \(Published\)/);
   assert.match(content,/Risk Rating/);
  }
  assert.match(content,/Published Fund Data & Method Notes/,format.id+" includes the workbook-only portfolio data section");
  await task.destroy();
 }
});

test("All five PDF formats retain the workbook sector detail, liquidity notes, source total and risk conflict",async()=>{
 const name="Illustrative Workbook Balanced Fund";
 const sourceProfile={...emptyFundProfile(),Provider:"Aviva",Fund_Name:name,
  Risk_Rating:5,Risk_Rating_Status:"Verified" as const,
  Portfolio_Source_File:"Fund_Lookup_Table 14.12.26.xlsx",Portfolio_Source_Row:12,
  Portfolio_Data_Received_On:"2026-12-14",Portfolio_Asset_Status:"Reported" as const,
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
  assert.match(content,/99\.50%/,format.id+" shows the workbook asset total");
  assert.match(content,/Risk rating: 5\/7 verified profile/i,format.id+" preserves the verified profile rating");
  assert.match(content,/workbook reports 4\/7 and the conflict is retained for review/i,format.id+" keeps verified rating precedence and discloses a conflict");
  assert.match(content,/Financials 17%; Corporate bonds 39\.5%; Other 43\.5%/i,format.id+" retains source sector text without GICS conversion");
  assert.match(content,/Daily dealing; settlement generally T\+3/i,format.id+" retains liquidity notes");
  assert.match(content,/30 September 2026/i,format.id+" retains the return reporting date");
  await task.destroy();
 }
});

test("All five PDF formats use the requested third-party IRIS rating and retain the workbook conflict",async()=>{
 const name="New Ireland Passive IRIS 2033";
 const profile={...emptyFundProfile(),Provider:"New Ireland",Fund_Name:name,
  Risk_Rating:3,Risk_Rating_Status:"Unverified" as const,
  Portfolio_Source_File:"Fund_Lookup_Table 14.12.26.xlsx",Portfolio_Source_Row:31,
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
  assert.match(content,/Weighted portfolio risk: 3\.00 \/ 7/i,format.id+" weights the third-party rating");
  assert.match(content,/3\/7 third-party \(not provider verified\)/i,format.id+" labels the source rating");
  assert.match(content,/workbook reports 4\/7 and the conflict is retained for review/i,format.id+" preserves the workbook value");
  await task.destroy();
 }
});

test("All report formats keep proxy asset allocations separate from sourced exposures",async()=>{
 const name="Illustrative Mandate Proxy";
 const proxyFund:FundEntry={id:"proxy-fund",name,provider:"Illustrative Provider",version:1,custom:false,
  profile:{...emptyFundProfile(),Provider:"Illustrative Provider",Fund_Name:name,Factsheet_Date:"30/11/2026",
   Asset_Basis:"Proxy",Region_Basis:"Exact",GICS_Basis:"Exact",Risk_Rating:4,
   Equity_Pct:60,Bonds_Pct:40,Property_Pct:0,Alts_Pct:0,Cash_Pct:0,Other_Pct:0,Unclassified_Pct:0,
   Reg_NorthAmerica_Pct:100,GICS_IT_Pct:100}};
 const h={id:"proxy-holding",provider:proxyFund.provider,owner:"Evidence Test Client",policyNumber:"PROXY-1",
  fundName:name,value:100000,mappedFundId:proxyFund.id};
 const policy={id:"proxy-policy",provider:proxyFund.provider,owner:h.owner,policyNumber:h.policyNumber,
  policyType:"Pension",startDate:"2020-01-01",invested:100000,withdrawn:0,currentValue:100000};
 const p={...portfolio,holdings:[h],policies:[policy]};
 const look=computeLookThrough(p,[proxyFund]);
 assert.equal(look.equity,0);assert.equal(look.bonds,0);assert.equal(look.proxyAsset,100000);
 assert.equal(look.unclassified,0);assert.equal(look.confirmed,0);assert.equal(look.unsplit,100000);
 for(const format of V3_REPORT_FORMATS){
  const buffer=await renderToBuffer(V3PerformancePdf({portfolio:{...p,reportMode:format.id},funds:[proxyFund]}));
  const task=getDocument({data:new Uint8Array(buffer),useSystemFonts:true});
  const pdf=await task.promise;
  assert.ok(pdf.numPages>=format.pages,format.id+" keeps its standard sections with proxy disclosure");
  const pages=await Promise.all(Array.from({length:pdf.numPages},(_,i)=>pdf.getPage(i+1).then(page=>page.getTextContent())));
  const content=pages.map(page=>page.items.map(item=>(item as {str?:string}).str??"").join(" ")).join(" ");
  assert.match(content,/Proxy/i,format.id+" labels the unverified proxy basis");
  if(format.id!=="performance")assert.match(content,/Proxy \/ Client-Input Allocation/,format.id+" separates proxy allocation from sourced totals");
  await task.destroy();
 }
});

test("All report formats show sourced proxy percentages and qualitative-only mandate classification",async()=>{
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
 const look=computeLookThrough(p,selected);
 assert.equal(look.total,100000);
 assert.equal(look.proxyAsset,50000);
 assert.equal(look.unclassified,50000);
 assert.equal(look.equity,0);
 assert.equal(look.bonds,0);
 for(const format of V3_REPORT_FORMATS){
  const buffer=await renderToBuffer(V3PerformancePdf({portfolio:{...p,reportMode:format.id},funds:selected}));
  const task=getDocument({data:new Uint8Array(buffer),useSystemFonts:true});
  const pdf=await task.promise;
  assert.ok(pdf.numPages>=format.pages,format.id+" keeps its standard sections with remaining data notes");
  const pages=await Promise.all(Array.from({length:pdf.numPages},(_,i)=>pdf.getPage(i+1).then(page=>page.getTextContent())));
  const content=pages.map(page=>page.items.map(item=>(item as {str?:string}).str??"").join(" ")).join(" ");
  assert.match(content,/Fund-Level Proxy Asset Allocations/,format.id+" publishes proxy percentages by fund");
  assert.match(content,/43\.5%/,format.id+" retains the published equity weight");
  assert.match(content,/Mandate Disclosed; Numeric Mix Unavailable/,format.id+" shows the mandate without substituting weights");
  assert.match(content,/Multi-strategy \/ absolute return/,format.id+" identifies the AIMS mandate");
  assert.match(content,/(100\.00% un-split|100\.0% unclassified|unclassified 100\.0%)/,format.id+" preserves the AIMS numeric unknown");
  assert.match(content,/(Numeric weights not disclosed|No reconciled current numeric Irish feeder allocation)/,
   format.id+" does not infer weights from the mandate");
  await task.destroy();
 }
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
 const task=getDocument({data:new Uint8Array(await renderToBuffer(V3PerformancePdf({portfolio:p,funds:allFunds}))),useSystemFonts:true});
 const pdf=await task.promise;
 const pages=await Promise.all(Array.from({length:pdf.numPages},(_,i)=>pdf.getPage(i+1).then(page=>page.getTextContent())));
 const text=pages.map(page=>page.items.map(item=>(item as {str?:string}).str??"").join(" ")).join(" ");
 const compressed=text.toLowerCase().replace(/[^a-z0-9]/g,"");
 const missing=allFunds.filter(f=>!compressed.includes(f.name.toLowerCase().replace(/[^a-z0-9]/g,"")));
 assert.deepEqual(missing.map(f=>f.name),[],`${pdf.numPages} pages, missing holdings`);
 assert.match(text,/Workbook Whole-Fund Regional Mix|Workbook whole-fund regional figures/i);
 assert.match(text,/Portfolio analysis & liquidity notes:/i);
 assert.match(text,/Sector breakdown detail:/i);
 await task.destroy();
});
