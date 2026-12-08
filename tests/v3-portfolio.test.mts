import test from "node:test";
import assert from "node:assert/strict";
import {
  parseHoldingsRows,parsePerformanceRows,parseWorkbookSheets,normalizeExcelDate,
  portfolioAnalysis,v3PortfolioSchema
} from "../src/lib/v3-portfolio";

const holdings=[
  ["Provider","Owner","Policy Number","Fund Name","Value"],
  ["Aviva","Example Client","001234","Example Multi-Asset Fund",1000.25],
  ["Aviva","Example Client","001234","Example Bond Fund",2000.50],
  ["Zurich","Example Client","009999","Example Equity Fund",4000],
  ["Grand Total","","","",""]
];
const performance=[
  ["Provider","Owner","Policy Number","Policy Type","Start Date","Total Invested","Total Withdrawn","Current Value"],
  ["Aviva","Example Client","001234","ARF",42758,2600,100,3000.75],
  ["Zurich","Example Client","009999","PRSA",new Date("2024-01-03T00:00:00Z"),3000,500,3950],
  ["TOTAL","","","","",5600,600,6950.75]
];
test("Excel's serial and Date values are normalised correctly",()=>{
  assert.equal(normalizeExcelDate(42758),"2017-01-23");
  assert.equal(normalizeExcelDate(new Date("2024-01-03T00:00:00Z")),"2024-01-03");
  assert.equal(normalizeExcelDate("03/01/2024"),"2024-01-03");
  assert.equal(normalizeExcelDate("31/02/2024"),null);
});
test("Two-sheet import preserves policy numbers, cents and withdrawal totals",()=>{
  const parsed=parseWorkbookSheets({Holdings:holdings,Performance:performance});
  assert.equal(parsed.holdings.length,3);
  assert.equal(parsed.policies.length,2);
  assert.equal(parsed.holdings[0].policyNumber,"001234");
  assert.equal(parsed.holdings[0].value,1000.25);
  assert.equal(parsed.policies[0].withdrawn,100);
  assert.equal(parsed.policies[0].startDate,"2017-01-23");
  const valid=v3PortfolioSchema.parse({
    clientName:"Illustrative Client",valuationDate:"2026-12-03",sourceFilename:"Example.xlsx",
    holdings:parsed.holdings,policies:parsed.policies
  });
  assert.equal(valid.policies.length,2);
});
test("The portfolio separates balance discrepancies from cashflow-adjusted returns",()=>{
  const parsed=parseWorkbookSheets({Holdings:holdings,Performance:performance});
  const result=portfolioAnalysis({holdings:parsed.holdings,policies:parsed.policies});
  assert.equal(result.holdingsTotal,7000.75);
  assert.equal(result.portfolioValue,6950.75);
  assert.equal(result.difference,50);
  assert.equal(result.netInvested,5000);
  assert.equal(result.gain,1950.75);
  assert.equal(result.conflicts.length,1);
});
test("Row validation does not infer a missing amount as zero",()=>{
  const r=parsePerformanceRows([
    performance[0],["Aviva","Example Client","001234","ARF",42758,100,undefined,125]
  ]);
  assert.equal(r.policies.length,0);
  assert.ok(r.warnings.some(x=>x.includes("invalid")));
});
test("Missing source sheets fail closed",()=>{
  assert.throws(()=>parseWorkbookSheets({Holdings:holdings}),/both Holdings and Performance/);
});
test("Unmatched/blank identifiers are preserved and warned, never silently conflated",()=>{
  const r=parseHoldingsRows([
    holdings[0],["Aviva","Example Client","TBC","Unmatched Example Fund",100]
  ]);
  assert.equal(r.holdings.length,1);
  assert.equal(r.holdings[0].policyNumber,"TBC");
  assert.ok(r.warnings.some(w=>w.includes("confirmation")));
});
