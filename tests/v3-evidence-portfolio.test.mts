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
  assert.equal(pdf.numPages,format.pages,format.id);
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
  assert.equal(pdf.numPages,format.pages,format.id+" keeps its standard page count with proxy disclosure");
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
  assert.equal(pdf.numPages,format.pages,format.id+" keeps its standard page count with remaining data notes");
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
 const allFunds:FundEntry[]=baseline.rows.map((row:any)=>({id:row.fund_id,name:row.name,provider:row.provider,
  profile:profileFor(row.fund_id,row.payload),version:row.version,custom:false}));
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
 await task.destroy();
});
