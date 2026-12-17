import test from "node:test";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {renderToBuffer} from "@react-pdf/renderer";
import {V3_REPORT_FORMATS,reportFormat,reportFilename} from "../src/lib/v3-report-formats";
import {v3PortfolioSchema,type V3Portfolio} from "../src/lib/v3-portfolio";
import V3PerformancePdf,{riskCell} from "../src/lib/pdf/v3-performance-report";
import {htmlSeedEntries} from "../src/lib/v3-html-fund-seed";

const providers=["Aviva","Zurich","New Ireland","Standard Life"];
const portfolio:V3Portfolio={
 clientName:"Illustrative Client",valuationDate:"2026-12-08",sourceFilename:"Example-Portfolio.xlsx",
 ownershipMode:"as-listed",consolidation:"policy_fund",
 holdings:Array.from({length:29},(_,i)=>({
   id:"hold-"+i,provider:providers[i%4],owner:"Illustrative Client",
   policyNumber:"POL-"+String(i%11).padStart(3,"0"),fundName:"Example Fund "+String(i+1),
   value:10000+i,mappedFundId:null
 })),
 policies:Array.from({length:11},(_,i)=>({
   id:"policy-"+i,provider:providers[i%4],owner:"Illustrative Client",
   policyNumber:"POL-"+String(i).padStart(3,"0"),policyType:i%2?"PRSA":"ARF",
   startDate:"2022-01-01",invested:20000,withdrawn:1000,currentValue:23000
 }))
};
test("Unverified legacy values are not printed as a made-up risk category",()=>{
 assert.equal(riskCell("3"),"3");
 assert.equal(riskCell("4*"),"4");
 assert.equal(riskCell("Unverified"),"—");
 assert.equal(riskCell(undefined),"—");
});
test("Exactly five Omega report formats have unique IDs, names, filenames and valid saved modes",()=>{
 assert.equal(V3_REPORT_FORMATS.length,5);
 assert.equal(new Set(V3_REPORT_FORMATS.map(f=>f.id)).size,5);
 for(const format of V3_REPORT_FORMATS){
   assert.ok(format.label.includes("A4"));
   assert.ok(reportFilename(format.id,"2026-12-08").startsWith("Omega-"));
   assert.equal(v3PortfolioSchema.parse({...portfolio,reportMode:format.id}).reportMode,format.id);
   assert.equal(reportFormat(format.id).short,format.short);
 }
 assert.equal(v3PortfolioSchema.parse({...portfolio,reportMode:undefined}).reportMode,undefined);
 assert.equal(reportFormat(undefined).id,"dossier");
});
test("All five layouts render a distinct valid A4 PDF, including a 29-holding workbook",async()=>{
 const outputs:string[]=[];
 for(const format of V3_REPORT_FORMATS){
   const buffer=await renderToBuffer(V3PerformancePdf({portfolio:{...portfolio,reportMode:format.id},funds:[]}));
   assert.equal(buffer.subarray(0,5).toString("ascii"),"%PDF-",format.id+" PDF signature");
   assert.ok(buffer.length>1500,format.id+" must include full body content");
   const pages=buffer.toString("latin1").match(/\/Type\s*\/Page\b/g)??[];
   assert.ok(pages.length>=format.pages,format.id+" minimum A4 sections");
   outputs.push(buffer.toString("base64"));
 }
 assert.equal(new Set(outputs).size,5,"Each report format must produce a unique PDF, not the same layout under another label");
});
test("All five formats appear in the client dropdown, PDF renderer and saved-report API",()=>{
 const ui=readFileSync(new URL("../src/components/v3-performance-workspace.tsx",import.meta.url),"utf8");
 const pdf=readFileSync(new URL("../src/lib/pdf/v3-performance-report.tsx",import.meta.url),"utf8");
 const archive=readFileSync(new URL("../src/app/api/v3/reports/route.ts",import.meta.url),"utf8");
 assert.match(ui,/V3_REPORT_FORMATS\.map/);
 assert.match(ui,/reportFilename/);
 assert.match(pdf,/format\.id==="combined"/);
 assert.match(pdf,/format\.id==="sector_policy"/);
 assert.match(pdf,/format\.id==="region_top10"/);
 assert.match(archive,/reportFilename/);
 assert.match(archive,/sector_policy/);
});

test("The Omega PDF matches the visual language of the four-page reference and numbers report sections sequentially",()=>{
 const pdf=readFileSync(new URL("../src/lib/pdf/v3-performance-report.tsx",import.meta.url),"utf8");
 assert.match(pdf,/backgroundColor:C\.wine/,"maroon branded banner and headers");
 assert.match(pdf,/barColumn=\{1\}/,"in-cell horizontal percentage charts");
 assert.match(pdf,/barPct:r\.pct/,"GICS bars based on real fund allocations");
 assert.match(pdf,/>Portfolio Risk Rating<\/Text>/,"portfolio risk rating label");
 assert.match(pdf,/#77777B.*#3879B9.*#727D34.*#008B79.*#703094.*#B6602D.*#E41E2B/,"all seven proposal risk colors");
 assert.match(pdf,/stroke="#101010"/,"selected risk outlined in black");
 assert.match(pdf,/Weighted portfolio risk:/,"weighted portfolio risk label");
 assert.match(pdf,/title:\{fontFamily:"Times-Roman"/);
 assert.match(pdf,/sectionTitle:\{color:C\.wine,fontFamily:"Times-Roman"/);
 assert.doesNotMatch(pdf,/Prepared for "\+portfolio\.clientName/,"no repeating client/source metadata");
 assert.match(pdf,/barColor:C\.green/,"product/provider gain bars use the reference green");
 const groupStart=pdf.indexOf('title="Performance by Product Group & Provider"');
 const policyStart=pdf.indexOf('title="Cumulative Policy Performance (Net of Withdrawals)"');
 assert.ok(groupStart>0&&policyStart>0&&policyStart<groupStart,
   "Section 06 shows policy performance before Section 07 product and provider performance");
 assert.match(pdf,/n=\{compact\?"01":"06"\} title="Cumulative Policy Performance/);
 assert.match(pdf,/n=\{compact\?"02":"07"\} title="Performance by Product Group/);
 assert.doesNotMatch(pdf,/Performance Methodology & Risk Warning|Net investment equals|cumulative percentage return divides|Past performance is not a reliable guide/,"requested methodology and risk-warning note is absent");
 assert.doesNotMatch(pdf,/Top-10 holdings may include|Unweighted names are alphabetical|not an exposure ranking|proxy and client-input asset allocations are retained/,"requested holdings and proxy notes are absent");
});

test("The 29 source fund profiles and real Top-10 constituent lists still fit all five target page counts",async()=>{
 const source=htmlSeedEntries();
 assert.equal(source.length,29);
 const funds=source.map(p=>({id:p.fundId,provider:p.provider,name:p.name,profile:p.profile,version:1,custom:p.isCustom}));
 const holdings=source.map((f,i)=>({...portfolio.holdings[i],provider:f.provider,
   fundName:f.name,mappedFundId:f.fundId}));
 const withProfiles={...portfolio,holdings};
 for(const format of V3_REPORT_FORMATS){
   const buffer=await renderToBuffer(V3PerformancePdf({portfolio:{...withProfiles,reportMode:format.id},funds}));
   const pages=buffer.toString("latin1").match(/\/Type\s*\/Page\b/g)??[];
   assert.ok(pages.length>=format.pages,format.id+" with complete fund profiles");
 }
});

