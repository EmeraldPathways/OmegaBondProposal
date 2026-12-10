import test from "node:test";
import assert from "node:assert/strict";
import {
  ASSET,REGION,GICS,emptyFundProfile,sumProfile,normalizeProfile,profileWarnings,
  parseFundPaste,computeLookThrough,performanceSummary,productGroup,type FundEntry
} from "../src/lib/v3-fund-profiles";
import type {V3Portfolio} from "../src/lib/v3-portfolio";

const fund={...emptyFundProfile(),Provider:"Illustrative Provider",Fund_Name:"Illustrative Balanced Fund",
  Factsheet_Date:"31/10/2026",Equity_Pct:60,Bonds_Pct:40,
  Reg_NorthAmerica_Pct:100,GICS_IT_Pct:100,Risk_Rating:4,
  Top10:["Apple Inc"],ExactWeights:{"Apple Inc":2}};
const entries:FundEntry[]=[{id:"f1",name:fund.Fund_Name,provider:fund.Provider,profile:fund,version:1,custom:false}];
const record:V3Portfolio={
 clientName:"Illustrative Client",valuationDate:"2026-12-03",sourceFilename:"Example.xlsx",
 ownershipMode:"split-joint",consolidation:"policy_fund",reportMode:"dossier",
 holdings:[{id:"h1",provider:fund.Provider,owner:"Client A & Client B",policyNumber:"00123",
  fundName:fund.Fund_Name,value:100000,mappedFundId:"f1"}],
 policies:[{id:"p1",provider:fund.Provider,owner:"Client A & Client B",policyNumber:"00123",
  policyType:"ARF",startDate:"2023-01-01",invested:100000,withdrawn:10000,currentValue:120000}]
};
test("Screen's asset, region and GICS sums support normalization to exactly 100%",()=>{
 assert.equal(sumProfile(fund,ASSET),100);
 assert.equal(sumProfile(fund,REGION),100);
 assert.equal(sumProfile(fund,GICS),100);
 const changed={...fund,Equity_Pct:70,Bonds_Pct:40};
 const repaired=normalizeProfile(changed,ASSET);
 assert.ok(Math.abs(sumProfile(repaired,ASSET)-100)<.01);
 assert.deepEqual(profileWarnings(fund),[]);
 assert.ok(profileWarnings({...fund,Equity_Pct:80}).length>0);
});
test("Screenshot quick-paste JSON and CSV populate the fund form",()=>{
 const json=parseFundPaste(JSON.stringify(fund));
 assert.equal(json.Fund_Name,"Illustrative Balanced Fund");
 assert.equal(json.Equity_Pct,60);
 const csv=parseFundPaste("Provider,Fund_Name,Factsheet_Date,Asset_Basis,Region_Basis,GICS_Basis,Risk_Rating,Equity_Pct,Bonds_Pct,Property_Pct,Alts_Pct,Cash_Pct\nIllustrative Provider,Example Fund,31/10/2026,Exact,Exact,Exact,4,60,40,0,0,0");
 assert.equal(csv.Fund_Name,"Example Fund");
 assert.equal(csv.Equity_Pct,60);
});
test("HTML look-through multiplies holding values by fund percentages",()=>{
 const x=computeLookThrough(record,entries);
 assert.equal(x.total,100000);
 assert.equal(x.equity,60000);
 assert.equal(x.bonds,40000);
 assert.equal(x.weightedRisk,4);
 assert.equal(x.regions[0].value,60000);
 assert.equal(x.sectors[0].value,60000);
 assert.equal(x.companies[0].value,2000);
 assert.equal(x.ownership.length,2);
 assert.equal(x.ownership[0].value,50000);
});
test("HTML net-capital return is gain divided by net investment, not annualized",()=>{
 const p=performanceSummary(record);
 assert.equal(p.net,90000);
 assert.equal(p.gain,30000);
 assert.ok(Math.abs(p.returnPct!-33.333333333)<1e-6);
 assert.equal(p.rows[0].returnPct,p.returnPct);
});
test("No invented look-through when fund profile is absent",()=>{
 const x=computeLookThrough(record,[{...entries[0],profile:null}]);
 assert.equal(x.unsplit,100000);
 assert.equal(x.weightedRisk,null);
 assert.equal(x.equity,0);
 assert.equal(x.companies.length,0);
});

test("Missing allocations and risk stay unknown, not safer assets or medium risk",()=>{
 const raw={...fund,Risk_Rating:null,Equity_Pct:0,Bonds_Pct:0,Unclassified_Pct:100,Region_Basis:"Unsplit" as const,GICS_Basis:"N/A" as const};
 const x=computeLookThrough(record,[{...entries[0],profile:raw}]);
 assert.equal(sumProfile(raw,ASSET),100);
 assert.equal(x.unclassified,100000);
 assert.equal(x.equity,0);
 assert.equal(x.bonds,0);
 assert.equal(x.weightedRisk,null);
 assert.equal(x.unrated,100000);
});
test("Undisclosed sector split becomes unclassified equity, not invented GICS weights",()=>{
 const p={...fund,GICS_Basis:"N/A" as const,GICS_IT_Pct:0};
 const x=computeLookThrough(record,[{...entries[0],profile:p}]);
 assert.equal(x.sectors.find(s=>s.name==="Unclassified Equity Sectors")?.value,60000);
 assert.equal(x.equity,60000);
});
