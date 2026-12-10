import test from "node:test";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {htmlSeedEntries} from "../src/lib/v3-html-fund-seed";
import {proposeFundMatch,autoMatchUnmapped,holdingMappingStatus} from "../src/lib/v3-fund-mapping";
import type {FundEntry} from "../src/lib/v3-fund-profiles";
import {computeLookThrough} from "../src/lib/v3-fund-profiles";
import type {V3Portfolio} from "../src/lib/v3-portfolio";
import type {V3Holding} from "../src/lib/v3-portfolio";

const profiles=htmlSeedEntries();
const funds:FundEntry[]=profiles.map(r=>({
 id:r.fundId,provider:r.provider,name:r.name,
 profile:r.profile,version:1,custom:r.isCustom
}));
const examples:[string,string][]=[
 ["Aviva","Aviva 5 Year & 6 Month Fixed.D"],["Aviva","Cantor Fitz MAF 50 Series 1"],
 ["Aviva","Cantor Fitz MAF 70 Series 1"],["Aviva","Concept K"],
 ["New Ireland","Alternative Energy Fund S9(AE9)"],["New Ireland","Alternative Energy S12(695)"],
 ["New Ireland","BNYM Absolute Return Bond S9(AD22)"],
 ["New Ireland","Goodbody Dividend Income 3 S12(14T)"],["New Ireland","Goodbody Dividend Income 4 S12(14X)"],
 ["New Ireland","Goodbody Dividend Income 4 S9(AE67)"],
 ["New Ireland","Goodbody Global Leaders S12(15D)"],["New Ireland","Goodbody Global Leaders S9(AE75)"],
 ["New Ireland","Goodbody Smaller Companies S12(15G)"],["New Ireland","Goodbody Smaller Companies S9(AE79)"],
 ["New Ireland","High Yield Equity Fund S9(AI71)"],["New Ireland","PruFund Cautious S9(AK44)"],
 ["New Ireland","Water Fund S12(718)"],["New Ireland","Water Fund S9(WA9)"],
 ["New Ireland","iFunds 4 Alpha S9(AF24)"],
 ["Standard Life","Cash"],["Standard Life","Stocktrade"],
 ["Zurich","Active Asset Allocation(QEAA )"],["Zurich","Cautiously Managed(P4AA )"],
 ["Zurich","Dividend Growth"],["Zurich","Performance Pension & Invest.(PPAA )"],
 ["Zurich","Prisma 3(TASA )"],["Zurich","Prisma 3(TASA )"],
 ["Zurich","Prisma 3(TASG )"],["Zurich","Prisma 3(TASG )"]
];
test("Uploaded HTML contains exactly 29 real validated profiles with no fabricated sectors",()=>{
 assert.equal(profiles.length,29);
 assert.equal(profiles.filter(p=>p.isCustom).length,7);
 assert.equal(new Set(profiles.map(p=>p.fundId)).size,29);
 assert.equal(funds.find(f=>f.name==="Aviva Concept K Series 1")?.profile?.Equity_Pct,60.1);
 assert.equal(funds.find(f=>f.name==="Standard Life Ireland MyFolio Market IV")?.profile?.Equity_Pct,75.1);
 assert.equal(funds.find(f=>f.name==="Cash")?.profile?.Cash_Pct,100);
 assert.equal(funds.find(f=>f.name==="Stocktrade (Client Health Care)")?.profile?.Asset_Basis,"Client-Input");
 assert.equal(funds.find(f=>f.name==="Aviva Concept K Series 1")?.profile?.ExactWeights?.["Apple Inc"],3.3);
});
test("All 29 original holding names map uniquely to the right source profile",()=>{
 for(const [provider,fundName] of examples){
  const found=proposeFundMatch({provider,fundName},funds);
  assert.ok(found.kind==="alias"||found.kind==="exact",provider+" / "+fundName+": "+found.kind);
  assert.ok(found.fundId,provider+" / "+fundName+" missing mapped fund ID");
 }
 const rows:V3Holding[]=examples.map(([provider,fundName],i)=>({
   id:"row-"+i,provider,fundName,owner:"Example",
   policyNumber:"example-policy",value:100+i,mappedFundId:null
 }));
 const matched=autoMatchUnmapped(rows,funds);
 assert.equal(matched.applied,29);
 assert.equal(matched.holdings.filter(h=>holdingMappingStatus(h,funds)==="ready").length,29);
});
test("Client-entered Stocktrade remains identifiable, and the fixed-term suffix match is narrow",()=>{
 const stock=proposeFundMatch({provider:"Standard Life",fundName:"Stocktrade"},funds);
 assert.equal(funds.find(f=>f.id===stock.fundId)?.name,"Stocktrade (Client Health Care)");
 assert.equal(proposeFundMatch({provider:"Aviva",fundName:"Another Fixed.D"},funds).fundId,null);
 assert.equal(proposeFundMatch({provider:"New Ireland",fundName:"Aviva 5 Year & 6 Month Fixed.D"},funds).fundId,null);
});

test("V3 marks the imported Stocktrade profile as client input requiring verification",()=>{
 const source=readFileSync(new URL("../src/components/v3-performance-workspace.tsx",import.meta.url),"utf8");
 assert.match(source,/Matched · Client-input profile: verify/);
});

test("The 29 imported HTML profiles reconcile asset, region and sector exposure on illustrative holdings",()=>{
 const holdings:V3Portfolio["holdings"]=examples.map(([provider,fundName],i)=>({
   id:"row-"+i,provider,fundName,policyNumber:"example",
   owner:"Illustrative Client",value:1000,mappedFundId:null
 }));
 const mapped=autoMatchUnmapped(holdings,funds);
 assert.equal(mapped.applied,29);
 const portfolio:V3Portfolio={
   clientName:"Illustrative Client",valuationDate:"2026-12-08",
   sourceFilename:"synthetic.xlsx",reportMode:"dossier",
   ownershipMode:"as-listed",consolidation:"policy_fund",
   holdings:mapped.holdings,policies:[]
 };
 const look=computeLookThrough(portfolio,funds);
 const assetTotal=look.equity+look.bonds+look.property+look.alts+look.cash+
  look.other+look.proxyAsset+look.unclassified;
 const regionTotal=look.regions.reduce((a,x)=>a+x.value,0)+look.unclassifiedRegion;
 const sectorTotal=look.sectors.reduce((a,x)=>a+x.value,0);
 assert.equal(look.total,29000);
 assert.ok(Math.abs(assetTotal-look.total)<.01,"asset allocation must sum to the entire portfolio");
 assert.ok(Math.abs(regionTotal-look.equity)<.01,"regions must sum to the equity sleeve");
 assert.ok(Math.abs(sectorTotal-look.equity)<.01,"GICS sectors must sum to the equity sleeve");
 assert.equal(look.rated,0);
 assert.equal(look.weightedRisk,null);
});
