import test from "node:test";
import assert from "node:assert/strict";
import {assignHoldingFund,holdingMappingStatus,autoMatchUnmapped,preserveImportedMappings,proposeFundMatch,requiresHoldingMatch} from "../src/lib/v3-fund-mapping";
import type {V3Holding} from "../src/lib/v3-portfolio";
import type {FundEntry} from "../src/lib/v3-fund-profiles";

const h:V3Holding={id:"holding-7",provider:"Aviva",owner:"Example Customer",policyNumber:"001234",fundName:"Concept K",value:88034,mappedFundId:null};
const funds:FundEntry[]=[
 {id:"fund-1",name:"Aviva Concept K Series 1",provider:"Aviva",profile:null,version:null,custom:false},
 {id:"fund-2",name:"Aviva Balanced Series 1",provider:"Aviva",profile:{Provider:"Aviva",Fund_Name:"Aviva Balanced Series 1"} as FundEntry["profile"],version:1,custom:false}
];

test("Selecting a valid fund maps the holding even when its profile is absent",()=>{
 const rows=assignHoldingFund([h],"holding-7","fund-1",funds);
 assert.equal(rows[0].mappedFundId,"fund-1");
 assert.equal(holdingMappingStatus(rows[0],funds),"mapped-unprofiled");
 assert.equal(holdingMappingStatus(h,funds),"unmapped");
});
test("A completed profile changes mapped status without changing saved fund ID",()=>{
 const rows=assignHoldingFund([h],"holding-7","fund-2",funds);
 assert.equal(rows[0].mappedFundId,"fund-2");
 assert.equal(holdingMappingStatus(rows[0],funds),"ready");
 assert.equal(holdingMappingStatus({...h,mappedFundId:"removed"},funds),"missing-from-library");
});
test("Clearing the dropdown unmaps only the selected holding",()=>{
 const other={...h,id:"holding-8",mappedFundId:"fund-2"};
 const rows=assignHoldingFund([{...h,mappedFundId:"fund-1"},other],"holding-7",null,funds);
 assert.equal(rows[0].mappedFundId,null);
 assert.equal(rows[1].mappedFundId,"fund-2");
});
test("Unknown library funds and provider mismatches cannot be selected silently",()=>{
 assert.throws(()=>assignHoldingFund([h],h.id,"unknown",funds),/no longer available/);
 assert.throws(()=>assignHoldingFund([h],h.id,"fund-1",[{...funds[0],provider:"Zurich"}]),/provider does not match/);
});
test("Matching persists through the same portfolio payload format used by Neon",()=>{
 const updated=assignHoldingFund([h],h.id,"fund-1",funds);
 const reloaded=JSON.parse(JSON.stringify({holdings:updated}));
 assert.equal(reloaded.holdings[0].mappedFundId,"fund-1");
});


// Anonymised fund nomenclature; no client names, policy numbers or amounts.
const approved=[
  ["Aviva","Aviva Concept K Series 1"],
  ["Aviva","Aviva Cantor Fitzgerald Multi Asset 50"],
  ["Aviva","Aviva Cantor Fitzgerald Multi Asset 70"],
  ["New Ireland","New Ireland Pru Cautious"],
  ["New Ireland","New Ireland Goodbody Dividend Income 3"],
  ["New Ireland","New Ireland Goodbody Global Leaders"],
  ["New Ireland","New Ireland Goodbody Small Companies"],
  ["New Ireland","New Ireland iFunds 4"],
  ["New Ireland","New Ireland Alternative Energy Fund"],
  ["New Ireland","New Ireland KBI Alternate Energy"],
  ["New Ireland","New Ireland Water"],
  ["New Ireland","New Ireland KBI Water"],
  ["New Ireland","New Ireland BNYM Absolute Ret Bond"],
  ["Zurich","Zurich Prisma 3"],
  ["Zurich","Zurich Active Asset Allocation"],
  ["Zurich","Zurich Performance"],
  ["Zurich","Zurich Cautiously Managed"],
  ["Standard Life","Standard Life Euro Global Liquidity"]
].map(([provider,name],i)=>({id:"approved-"+i,provider,name,profile:null,version:null,custom:false})) as FundEntry[];

test("Provider-aware matching recognises code variants, aliases and provider prefixes",()=>{
  const examples=[
    ["Aviva","Concept K","Aviva Concept K Series 1"],
    ["Aviva","Cantor Fitz MAF 50 Series 1","Aviva Cantor Fitzgerald Multi Asset 50"],
    ["Aviva","Cantor Fitz MAF 70 Series 1","Aviva Cantor Fitzgerald Multi Asset 70"],
    ["New Ireland","PruFund Cautious S9(AK44)","New Ireland Pru Cautious"],
    ["New Ireland","Goodbody Dividend Income 3 S12(14T)","New Ireland Goodbody Dividend Income 3"],
    ["New Ireland","Goodbody Global Leaders S9(AE75)","New Ireland Goodbody Global Leaders"],
    ["New Ireland","Goodbody Smaller Companies S12(15G)","New Ireland Goodbody Small Companies"],
    ["New Ireland","Alternative Energy Fund S9(AE9)","New Ireland Alternative Energy Fund"],
    ["New Ireland","Water Fund S9(WA9)","New Ireland Water"],
    ["New Ireland","BNYM Absolute Return Bond S9(AD22)","New Ireland BNYM Absolute Ret Bond"],
    ["Zurich","Prisma 3(TASG )","Zurich Prisma 3"],
    ["Zurich","Active Asset Allocation(QEAA )","Zurich Active Asset Allocation"],
    ["Zurich","Cautiously Managed(P4AA )","Zurich Cautiously Managed"],
    ["Zurich","Performance Pension & Invest.(PPAA )","Zurich Performance"]
  ];
  for(const [provider,fundName,target] of examples){
    const proposal=proposeFundMatch({provider,fundName},approved);
    assert.ok(proposal.kind==="exact"||proposal.kind==="alias",fundName+": "+proposal.kind);
    assert.equal(approved.find(f=>f.id===proposal.fundId)?.name,target,fundName+" -> "+target);
  }
});
test("Cash, Stocktrade, differently named products and wrong providers are not auto-selected",()=>{
  for(const [provider,fundName] of [
    ["Standard Life","Cash"],["Standard Life","Stocktrade"],
    ["Aviva","Aviva 5 Year & 6 Month Fixed.D"],["New Ireland","iFunds 4 Alpha S9(AF24)"],
    ["Zurich","Prisma 5 (TASG)"]
  ]){
    const proposal=proposeFundMatch({provider,fundName},approved);
    assert.equal(proposal.fundId,null,fundName+" should need review");
  }
  assert.equal(proposeFundMatch({provider:"Aviva",fundName:"Prisma 3(TASA)"},approved).fundId,null);
});
test("Bulk matching fills only verified empty IDs and never overwrites manual selections",()=>{
  const rows=[
    {...h,id:"a",fundName:"Concept K"},
    {...h,id:"b",fundName:"Cantor Fitz MAF 50 Series 1"},
    {...h,id:"c",fundName:"Cash",provider:"Standard Life"},
    {...h,id:"d",fundName:"Concept K",mappedFundId:"fund-1"}
  ];
  const matched=autoMatchUnmapped(rows,approved);
  assert.equal(matched.applied,2);
  assert.equal(matched.holdings[0].mappedFundId,approved[0].id);
  assert.equal(matched.holdings[1].mappedFundId,approved[1].id);
  assert.equal(matched.holdings[2].mappedFundId,null);
  assert.equal(matched.holdings[3].mappedFundId,"fund-1");
});
test("Workbook re-import preserves explicit mapping based on provider/policy/fund identity",()=>{
  const previous=[{...h,id:"old-1",mappedFundId:approved[0].id}];
  const incoming=[{...h,id:"new-4",value:90000},{...h,id:"another",fundName:"Cantor Fitz MAF 70 Series 1"}];
  const merged=preserveImportedMappings(previous,incoming,approved);
  assert.equal(merged.holdings[0].mappedFundId,approved[0].id);
  assert.equal(merged.holdings[0].value,90000);
  assert.equal(merged.holdings[1].mappedFundId,approved[2].id);
});
test("Duplicate normalised names are left for review rather than guessed",()=>{
  const dupe={...approved[0],id:"second-copy"};
  const proposal=proposeFundMatch({provider:"Aviva",fundName:"Concept K"},[...approved,dupe]);
  assert.equal(proposal.kind,"ambiguous");
  assert.equal(proposal.fundId,null);
});

test("Currency, hedging and class suffixes are not removed as if they were workbook codes",()=>{
  for(const name of ["Prisma 3 (USD)","Prisma 3 (HEDGED)","Prisma 3 (DIST)"]){
    const proposal=proposeFundMatch({provider:"Zurich",fundName:name},approved);
    assert.equal(proposal.fundId,null,name+" must not silently match the unsuffixed fund");
  }
});
test("An unreviewed series number cannot map to another share class",()=>{
 const candidate:FundEntry={id:"esg80",provider:"Aviva",name:"Aviva Fixed ESG 80",profile:null,version:1,custom:false};
 assert.equal(proposeFundMatch({provider:"Aviva",fundName:"Aviva Fixed ESG 80 Series 1"},[candidate]).fundId,null);
});

test("Only unmatched or no-longer-available library fund IDs remain in matching queue",()=>{
 assert.equal(requiresHoldingMatch(h,funds),true);
 assert.equal(requiresHoldingMatch({...h,mappedFundId:"fund-1"},funds),false);
 assert.equal(requiresHoldingMatch({...h,mappedFundId:"fund-2"},funds),false);
 assert.equal(requiresHoldingMatch({...h,mappedFundId:"deleted"},funds),true);
});
