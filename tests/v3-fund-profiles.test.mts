import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  ASSET,REGION,GICS,PORTFOLIO_ASSET,emptyFundProfile,sumProfile,normalizeProfile,profileWarnings,profileValidationErrors,
  parseFundPaste,fundProfileSchema,computeLookThrough,performanceSummary,productGroup,portfolioRiskEvidence,type FundEntry
} from "../src/lib/v3-fund-profiles";
import type {V3Portfolio} from "../src/lib/v3-portfolio";

const fund={...emptyFundProfile(),Provider:"Illustrative Provider",Fund_Name:"Illustrative Balanced Fund",
  Factsheet_Date:"31/10/2026",Equity_Pct:60,Bonds_Pct:40,
  Reg_NorthAmerica_Pct:100,GICS_IT_Pct:100,Risk_Rating:4,Risk_Rating_Status:"Verified",
  Risk_Rating_Source:"https://provider.example/risk",Risk_Rating_Provenance:"Exact provider 1–7 rating.",Risk_Rating_Verified_On:"2026-12-10",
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
test("Blank percentages stay unknown and default new profiles to unclassified bases",()=>{
 const blank=emptyFundProfile();
 assert.equal(blank.Equity_Pct,null);
 assert.equal(blank.Unclassified_Pct,null);
 assert.equal(blank.Asset_Basis,"Unsplit");
 assert.equal(blank.Region_Basis,"Unsplit");
 assert.equal(blank.GICS_Basis,"Unsplit");
 const parsed=fundProfileSchema.parse({Provider:"Example",Fund_Name:"Unknown Profile"});
 assert.equal(parsed.Equity_Pct,null);
 assert.equal(parsed.Other_Pct,null);
 assert.equal(parsed.Unclassified_Pct,null);
 assert.equal(parsed.GICS_Basis,"Unsplit");
 const csv=parseFundPaste("Provider,Fund_Name,Equity_Pct,Bonds_Pct,Property_Pct,Alts_Pct,Cash_Pct,Other_Pct,Unclassified_Pct,Factsheet_Date\nExample,Unknown Profile,,,,,,,100,31/10/2026");
 assert.equal(csv.Equity_Pct,null);
 assert.equal(csv.Bonds_Pct,null);
 assert.equal(csv.Unclassified_Pct,100);
});
test("Fund profile parsing preserves allocation, risk and holdings provenance",()=>{
 const evidence={...fund,Allocation_Source:"https://provider.example/factsheet.pdf",
  Allocation_Source_URL:"https://provider.example/factsheet.pdf",Allocation_Source_Import_ID:"import-123",
  Allocation_As_Of:"30 September 2026",Allocation_Notes:"Chart categories mapped without mixing reporting periods.",
  Top10_As_Of:"30 October 2026",Top10_Source:"https://provider.example/fund",
  Risk_Rating_Source:"https://provider.example/risk",Risk_Rating_Provenance:"Provider category 6; High Risk.",
  Risk_Rating_Verified_On:"2026-12-10"};
 const parsed=fundProfileSchema.parse(evidence);
 assert.equal(parsed.Allocation_Source,evidence.Allocation_Source);
 assert.equal(parsed.Allocation_Source_URL,evidence.Allocation_Source_URL);
 assert.equal(parsed.Allocation_Source_Import_ID,evidence.Allocation_Source_Import_ID);
 assert.equal(parsed.Allocation_As_Of,evidence.Allocation_As_Of);
 assert.equal(parsed.Allocation_Notes,evidence.Allocation_Notes);
 assert.equal(parsed.Top10_As_Of,evidence.Top10_As_Of);
 assert.equal(parsed.Top10_Source,evidence.Top10_Source);
 assert.equal(parsed.Risk_Rating_Source,evidence.Risk_Rating_Source);
 assert.equal(parsed.Risk_Rating_Status,"Verified");
 assert.equal(parsed.Risk_Rating_Provenance,evidence.Risk_Rating_Provenance);
 assert.equal(parsed.Risk_Rating_Verified_On,evidence.Risk_Rating_Verified_On);
 const pasted=parseFundPaste(JSON.stringify(evidence));
 assert.equal(pasted.Allocation_Source_URL,evidence.Allocation_Source_URL);
 assert.equal(pasted.Allocation_Source_Import_ID,evidence.Allocation_Source_Import_ID);
 assert.equal(pasted.Top10_As_Of,evidence.Top10_As_Of);
 assert.equal(pasted.Risk_Rating_Provenance,evidence.Risk_Rating_Provenance);
});
test("Proxy profiles can be saved while invalid exact totals remain blocked",()=>{
 const proxy={...fund,Asset_Basis:"Proxy" as const};
 assert.deepEqual(profileValidationErrors(proxy),[]);
 assert.ok(profileWarnings(proxy).some(w=>w.includes("proxy")));
 const bad={...fund,Equity_Pct:80};
 assert.ok(profileValidationErrors(bad).length>0);
 const falseVerified={...fund,Risk_Rating_Status:"Verified" as const,Risk_Rating_Source:undefined};
 assert.ok(profileValidationErrors(falseVerified).some(w=>w.includes("verified risk rating")));
});
test("Qualitative mandates retain evidence without becoming numeric allocation",()=>{
 const mandate={...emptyFundProfile(),Provider:"Aviva",Fund_Name:"AIMS Target Return Series B",
  Asset_Basis:"Unsplit" as const,Equity_Pct:0,Bonds_Pct:0,Property_Pct:0,Alts_Pct:0,Cash_Pct:0,
  Other_Pct:0,Unclassified_Pct:100,Risk_Rating:4,Mandate_Category:"Multi-strategy / absolute return (cross-asset)",
  Mandate_Assets:["Equities","Bonds","Money-market instruments","Deposits","Regulated funds"],
  Mandate_Source:"https://provider.example/aims.pdf",Mandate_As_Of:"30 September 2026",
  Mandate_Notes:"Irish feeder may hold additional cash; no reconciled numeric split published."};
 const parsed=fundProfileSchema.parse(mandate);
 const pasted=parseFundPaste(JSON.stringify(mandate));
 assert.deepEqual(parsed.Mandate_Assets,mandate.Mandate_Assets);
 assert.deepEqual(pasted.Mandate_Assets,mandate.Mandate_Assets);
 assert.equal(pasted.Mandate_Category,mandate.Mandate_Category);
 assert.ok(profileWarnings(parsed).some(w=>w.includes("Numeric asset allocation is unavailable")));
 const x=computeLookThrough(record,[{...entries[0],profile:parsed}]);
 assert.equal(x.unclassified,100000);
 assert.equal(x.equity,0);
 assert.equal(x.bonds,0);
 assert.equal(x.weightedRisk,null);
 assert.equal(x.rated,0);
});
test("only source-verified numeric risk ratings enter weighted portfolio risk",()=>{
 const unverified={...fund,Risk_Rating_Status:"Unverified" as const};
 const look=computeLookThrough(record,[{...entries[0],profile:unverified}]);
 assert.equal(look.weightedRisk,null);
 assert.equal(look.rated,0);
 assert.equal(look.rows[0].riskDisplay,"Unverified");
 const qualitative={...fund,Risk_Rating_Status:"Qualitative" as const,Risk_Qualitative_Label:"Medium to High Risk"};
 const qualitativeLook=computeLookThrough(record,[{...entries[0],profile:qualitative}]);
 assert.equal(qualitativeLook.weightedRisk,null);
 assert.equal(qualitativeLook.rows[0].riskDisplay,"Medium to High Risk");
});
test("Exact GICS must reconcile; an exact split with a remainder stays visibly partial",()=>{
 const incomplete={...fund,GICS_Basis:"Exact" as const,GICS_IT_Pct:80};
 assert.ok(profileWarnings(incomplete).includes("GICS equity mix does not equal 100%."));
 const split={...incomplete,GICS_Basis:"Exact+Split" as const};
 assert.deepEqual(profileWarnings(split),[]);
});
test("HTML look-through multiplies holding values by fund percentages",()=>{
 const x=computeLookThrough(record,entries);
 assert.equal(x.total,100000);
 assert.equal(x.equity,60000);
 assert.equal(x.bonds,40000);
 assert.equal(x.weightedRisk,4);
 assert.equal(x.rated,100000);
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
test("Provider statement suffixes resolve Zurich Prisma 3 to its active workbook record",()=>{
 const stale={...emptyFundProfile(),Provider:"Zurich",Fund_Name:"Prisma 3"};
 const workbook={...emptyFundProfile(),Provider:"Zurich",Fund_Name:"Zurich Prisma 3",
  Portfolio_Source_File:"Final Fund Lookup.xlsx",Portfolio_Asset_Status:"Reconciled" as const,
  Portfolio_Equity_Pct:23.5,Portfolio_Bonds_Pct:76.5,Portfolio_Property_Pct:0,
  Portfolio_Alternatives_Pct:0,Portfolio_Cash_Pct:0,Portfolio_Published_Other_Pct:0,
  Portfolio_Unclassified_Pct:0,Portfolio_Risk_Rating:3,Portfolio_Risk_Status:"Reconciled" as const};
 const staleEntry:FundEntry={id:"legacy-prisma",provider:"Zurich",name:"Prisma 3",profile:stale,version:1,custom:true};
 const activeEntry:FundEntry={id:"active-prisma",provider:"Zurich",name:"Zurich Prisma 3",profile:workbook,version:1,custom:false};
 for(const suffix of ["TASA","TASG"]){
  const holding={...record,holdings:[{...record.holdings[0],provider:"Zurich",
   fundName:`Prisma 3 (${suffix} )`,mappedFundId:staleEntry.id}]};
  const x=computeLookThrough(holding,[staleEntry,activeEntry]);
  assert.equal(x.rows[0].profile?.Fund_Name,"Zurich Prisma 3");
  assert.equal(x.rows[0].riskDisplay,"3");
  assert.equal(x.equity,23500);
  assert.equal(x.bonds,76500);
  assert.equal(x.weightedPortfolioRisk,3);
 }
});

test("Official provider ratings fill exact legacy holding names without altering their assets",()=>{
 const cases=[
  {provider:"Zurich",name:"Performance Pension & Invest.",rating:5},
  {provider:"New Ireland",name:"iFunds 4 Alpha",rating:4},
  {provider:"Standard Life",name:"Cash",rating:1}
 ];
 for(const item of cases){
  const profile={...emptyFundProfile(),Provider:item.provider,Fund_Name:item.name,
   Risk_Rating:item.rating,Risk_Rating_Status:"Unverified" as const};
  const entry:FundEntry={id:`legacy-${item.provider}-${item.name}`,provider:item.provider,name:item.name,
   profile,version:1,custom:true};
  const holding={...record,holdings:[{...record.holdings[0],provider:item.provider,
   fundName:item.name,mappedFundId:entry.id}]};
  const look=computeLookThrough(holding,[entry]);
  assert.equal(look.rows[0].riskDisplay,String(item.rating),item.name);
  assert.equal(look.rows[0].riskSource,"provider source",item.name);
  assert.equal(look.weightedPortfolioRisk,item.rating,item.name);
  assert.equal(look.rated,0,"legacy unverified values do not enter the provider-verified profile score");
  assert.equal(look.rows[0].profile?.Fund_Name,item.name,"risk lookup must not replace the imported asset profile");
 }
});
test("Proxy and client-input asset mixes never enter sourced exposure totals",()=>{
 const proxy={...fund,Asset_Basis:"Proxy" as const,GICS_Basis:"Exact" as const,
  Equity_Pct:60,Bonds_Pct:40,Unclassified_Pct:0};
 const x=computeLookThrough(record,[{...entries[0],profile:proxy}]);
 assert.equal(x.equity,0);
 assert.equal(x.bonds,0);
 assert.equal(x.otherClassified,0);
 assert.equal(x.proxyAsset,100000);
 assert.equal(x.unclassified,0);
 assert.equal(x.regions.length,0);
 assert.equal(x.sectors.find(s=>s.name==="Unclassified Equity Sectors"),undefined);
 assert.equal(x.confirmed,0);
 assert.equal(x.unsplit,100000);
 assert.ok(profileWarnings(proxy).some(w=>w.includes("proxy")));
 const clientInput={...proxy,Asset_Basis:"Client-Input" as const};
 const y=computeLookThrough(record,[{...entries[0],profile:clientInput}]);
 assert.equal(y.proxyAsset,100000);
 assert.equal(y.equity,0);
 assert.equal(y.confirmed,0);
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
test("Null disclosed asset categories flow only into an explicit unclassified bucket",()=>{
 const raw={...fund,Equity_Pct:null,Bonds_Pct:null,Property_Pct:null,Alts_Pct:null,Cash_Pct:null,
  Other_Pct:null,Unclassified_Pct:100,Risk_Rating:null,Region_Basis:"Unsplit" as const,GICS_Basis:"Unsplit" as const};
 const x=computeLookThrough(record,[{...entries[0],profile:raw}]);
 assert.equal(x.equity,0);
 assert.equal(x.bonds,0);
 assert.equal(x.otherClassified,0);
 assert.equal(x.unclassified,100000);
 assert.equal(x.weightedRisk,null);
});
test("Undisclosed sector split becomes unclassified equity, not invented GICS weights",()=>{
 const p={...fund,GICS_Basis:"N/A" as const,GICS_IT_Pct:0};
 const x=computeLookThrough(record,[{...entries[0],profile:p}]);
 assert.equal(x.sectors.find(s=>s.name==="Unclassified Equity Sectors")?.value,60000);
 assert.equal(x.equity,60000);
});
test("Published Other remains separate from unknown, and the valuation reconciles",()=>{
 const p={...fund,Equity_Pct:58.23,Bonds_Pct:38,Other_Pct:3.77,
  Unclassified_Pct:0,GICS_Basis:"N/A" as const,Reg_NorthAmerica_Pct:0,Region_Basis:"Unsplit" as const};
 const x=computeLookThrough(record,[{...entries[0],profile:p}]);
 assert.ok(Math.abs(sumProfile(p,ASSET)-100)<.01);
 assert.ok(Math.abs(x.other-3770)<.01);
 assert.ok(Math.abs(x.nonEquity-38000)<.01,"published Other is not classified as non-equity");
 assert.equal(x.unclassified,0);
 assert.ok(Math.abs(x.otherClassified-41770)<.01);
 assert.ok(Math.abs(x.unclassifiedRegion-58230)<.01);
 assert.equal(x.regions.length,0);
 assert.ok(Math.abs((x.sectors.find(s=>s.name==="Unclassified Equity Sectors")?.value??0)-58230)<.01);
 assert.ok(Math.abs(x.equity+x.otherClassified+x.unclassified-x.total)<.01);
});
test("Known region buckets never silently absorb an issuer's unsplit bucket",()=>{
 const p={...fund,Region_Basis:"Unsplit" as const,Reg_NorthAmerica_Pct:40,
  Reg_Unsplit_Other_Pct:60,GICS_Basis:"Proxy" as const};
 const x=computeLookThrough(record,[{...entries[0],profile:p}]);
 assert.equal(x.regions[0].value,24000);
 assert.equal(x.unclassifiedRegion,36000);
 assert.equal(x.sectors.find(s=>s.name==="Unclassified Equity Sectors")?.value,60000);
 assert.equal(x.weightedRisk,4);
 assert.equal(x.rated,100000);
});
test("Proxy regional splits are retained as evidence but excluded from sourced geography",()=>{
 const p={...fund,Region_Basis:"Proxy" as const,Reg_NorthAmerica_Pct:100};
 const x=computeLookThrough(record,[{...entries[0],profile:p}]);
 assert.equal(x.equity,60000);
 assert.equal(x.regions.length,0);
 assert.equal(x.unclassifiedRegion,60000);
 assert.ok(profileWarnings(p).some(w=>w.includes("Regional equity mix is a proxy")));
});
test("Issuer suffix variations consolidate confirmed constituent weights across funds",()=>{
 const first={...fund,Top10:["NVIDIA"],ExactWeights:{NVIDIA:2}};
 const second={...fund,Fund_Name:"Illustrative Second Fund",Top10:["NVIDIA Corporation"],ExactWeights:{"NVIDIA Corporation":3}};
 const two={...record,holdings:[
  {...record.holdings[0],value:60000},
  {...record.holdings[0],id:"h2",fundName:second.Fund_Name,mappedFundId:"f2",value:40000}
 ]};
 const x=computeLookThrough(two,[{...entries[0],profile:first},{...entries[0],id:"f2",name:second.Fund_Name,profile:second}]);
 assert.equal(x.companies.length,1);
 assert.equal(x.companies[0].value,2400);
 assert.equal(x.companies[0].funds.length,2);
});

test("Portfolio workbook asset values drive look-through without replacing approved profile values",()=>{
 const portfolioProfile={...fund,Portfolio_Source_File:"Fund_Lookup_Table Updated(2).xlsx",
  Portfolio_Equity_Pct:40,Portfolio_Bonds_Pct:50,Portfolio_Property_Pct:0,
  Portfolio_Alternatives_Pct:5,Portfolio_Cash_Pct:3,Portfolio_Published_Other_Pct:2,
  Portfolio_Unclassified_Pct:0,Portfolio_Asset_Total_Pct:100};
 const x=computeLookThrough(record,[{...entries[0],profile:portfolioProfile}]);
 assert.equal(x.equity,40000);
 assert.equal(x.bonds,50000);
 assert.equal(x.alts,5000);
 assert.equal(x.cash,3000);
 assert.equal(x.other,2000);
 assert.equal(portfolioProfile.Equity_Pct,60);
 assert.equal(portfolioProfile.Bonds_Pct,40);
});

test("All 102 workbook fund updates pass the profile schema and preserve their source totals",()=>{
 const source=JSON.parse(readFileSync(new URL("../audit/portfolio-lookup-changeset-2026-12-14.json",import.meta.url),"utf8"));
 assert.equal(source.updates.length,102);
 for(const update of source.updates){
  const parsed=fundProfileSchema.parse({...emptyFundProfile(),Provider:update.provider,Fund_Name:update.fund_name,...update.proposed_portfolio_fields});
  assert.equal(parsed.Portfolio_Source_Fund_Name,update.source_name);
  assert.ok(parsed.Portfolio_Risk_Rating!==null&&parsed.Portfolio_Risk_Rating!>=1&&parsed.Portfolio_Risk_Rating!<=7);
  assert.ok(parsed.Portfolio_Asset_Total_Pct!==null);
  const factor=parsed.Portfolio_Asset_Normalization_Factor??1;
  const operationalTotal=PORTFOLIO_ASSET.reduce((sum,key)=>sum+Number(parsed[key]??0),0)*factor;
  assert.ok(Math.abs(operationalTotal-100)<.21,update.fund_name+" effective percentage total");
 }
});

test("The five newly supplied workbook rows use four whole-fund regions and retain unverified data status",()=>{
 const source=JSON.parse(readFileSync(new URL("../audit/portfolio-lookup-update-2026-12-14-updated-workbook.json",import.meta.url),"utf8"));
 assert.equal(source.updates.length,5);
 const aims=source.updates.find((item:{fund_id:string})=>item.fund_id==="aviva-6fc0579359efc77f");
 assert.ok(aims);
 const aimsProfile=fundProfileSchema.parse({...emptyFundProfile(),Provider:aims.provider,Fund_Name:aims.fund_name,...aims.portfolio_fields_only_patch});
 assert.equal(aimsProfile.Portfolio_Asset_Status,"Unverified");
 assert.equal(aimsProfile.Portfolio_Unclassified_Pct,100);
 assert.equal(aimsProfile.Portfolio_Region_Unclassified_Pct,100);
 assert.ok(aimsProfile.Portfolio_Region_Europe_Pct===null&&aimsProfile.Portfolio_Region_US_Pct===null&&aimsProfile.Portfolio_Region_Asia_Pct===null&&aimsProfile.Portfolio_Region_Other_Pct===null);
 assert.equal(aimsProfile.Portfolio_Regional_Breakdown_Detail,undefined);
 for(const update of source.updates){
  const parsed=fundProfileSchema.parse({...emptyFundProfile(),Provider:update.provider,Fund_Name:update.fund_name,...update.portfolio_fields_only_patch});
  const effectiveTotal=PORTFOLIO_ASSET.reduce((sum,key)=>sum+Number(parsed[key]??0),0)*(parsed.Portfolio_Asset_Normalization_Factor??1);
  assert.ok(Math.abs(effectiveTotal-100)<.21,update.fund_name+" effective percentage total");
  const regions=[parsed.Portfolio_Region_Europe_Pct,parsed.Portfolio_Region_US_Pct,parsed.Portfolio_Region_Asia_Pct,parsed.Portfolio_Region_Other_Pct];
  if(regions.every(value=>value!==null))assert.ok(Math.abs(regions.reduce((sum,value)=>sum+Number(value),0)-100)<.21,update.fund_name+" four-region total");
 }
 const conflicted=source.updates.find((item:{fund_id:string})=>item.fund_id==="aviva-204f484ddbad034e");
 const conflictingProfile=fundProfileSchema.parse({...fund,Risk_Rating:conflicted.existing_verified_risk,Portfolio_Risk_Rating:conflicted.portfolio_fields_only_patch.Portfolio_Risk_Rating});
 assert.equal(conflictingProfile.Risk_Rating,conflicted.existing_verified_risk);
 assert.equal(portfolioRiskEvidence(conflictingProfile).selectedRating,conflicted.existing_verified_risk);
});

test("Workbook risk is used only as fallback and a conflict never overwrites a verified rating",()=>{
 const portfolioProfile={...fund,Risk_Rating:5,Portfolio_Source_File:"Fund_Lookup_Table Updated(2).xlsx",Portfolio_Risk_Rating:4};
 const verified=computeLookThrough(record,[{...entries[0],profile:portfolioProfile}]);
 assert.equal(verified.weightedPortfolioRisk,5);
 assert.equal(verified.workbookRiskCovered,0);
 assert.equal(verified.rows[0].riskDisplay,"5");
 const noVerified={...portfolioProfile,Risk_Rating_Status:"Unverified" as const};
 const fallback=computeLookThrough(record,[{...entries[0],profile:noVerified}]);
 assert.equal(fallback.weightedPortfolioRisk,4);
 assert.equal(fallback.workbookRiskCovered,100000);
 assert.equal(fallback.rows[0].riskDisplay,"4*");
});

test("Reconciled workbook risk drives portfolio reports without replacing the approved fund rating",()=>{
 const reconciled={...fund,Risk_Rating:5,Portfolio_Risk_Rating:4,Portfolio_Risk_Status:"Reconciled" as const};
 const evidence=portfolioRiskEvidence(reconciled);
 assert.equal(evidence.verifiedRating,5);
 assert.equal(evidence.selectedRating,4);
 assert.equal(evidence.selectedSource,"reconciled workbook (not provider verified)");
 assert.equal(evidence.display,"4");
 const look=computeLookThrough(record,[{...entries[0],profile:reconciled}]);
 assert.equal(look.weightedRisk,5);
 assert.equal(look.weightedPortfolioRisk,4);
 assert.equal(look.workbookRiskCovered,100000);
 assert.equal(look.portfolioRiskBands.medium,100000);
 assert.equal(look.rows[0].riskDisplay,"4");
 assert.equal(look.rows[0].riskSource,"reconciled workbook (not provider verified)");
 assert.equal(reconciled.Risk_Rating,5);
});
test("The requested third-party 3/7 rating takes precedence over the workbook 4/7 for IRIS 2033",()=>{
 const iris={...fund,Provider:"New Ireland",Fund_Name:"New Ireland Passive IRIS 2033",
  Risk_Rating:3,Risk_Rating_Status:"Unverified" as const,
  Portfolio_Source_File:"Fund_Lookup_Table Updated(2).xlsx",Portfolio_Risk_Rating:4};
 const evidence=portfolioRiskEvidence(iris);
 assert.equal(evidence.verifiedRating,null);
 assert.equal(evidence.thirdPartyRating,3);
 assert.equal(evidence.workbookRating,4);
 assert.equal(evidence.selectedRating,3);
 const entry={...entries[0],id:"iris-2033",name:iris.Fund_Name,provider:iris.Provider,profile:iris};
 const irisPortfolio={...record,holdings:record.holdings.map(h=>({...h,provider:iris.Provider,fundName:iris.Fund_Name,mappedFundId:entry.id}))};
 const look=computeLookThrough(irisPortfolio,[entry]);
 assert.equal(look.weightedRisk,null);
 assert.equal(look.weightedPortfolioRisk,3);
 assert.equal(look.thirdPartyRiskCovered,100000);
 assert.equal(look.workbookRiskCovered,0);
 assert.equal(look.rows[0].riskDisplay,"3*");
 assert.equal(look.rows[0].riskSource,"Third-party source (not provider verified)");
});

test("Negative workbook residual is not treated as an asset and is normalized only for arithmetic",()=>{
 const factor=100/100.6;
 const portfolioProfile={...fund,Portfolio_Source_File:"Fund_Lookup_Table Updated(2).xlsx",
  Portfolio_Equity_Pct:70,Portfolio_Bonds_Pct:30.5,Portfolio_Property_Pct:0,
  Portfolio_Alternatives_Pct:0,Portfolio_Cash_Pct:0,Portfolio_Published_Other_Pct:.1,
  Portfolio_Unclassified_Pct:0,Portfolio_Raw_Unclassified_Pct:-.6,
  Portfolio_Asset_Total_Pct:100,Portfolio_Asset_Normalization_Factor:factor};
 const x=computeLookThrough(record,[{...entries[0],profile:portfolioProfile}]);
 assert.ok(Math.abs(x.equity-70000*factor)<.001);
 assert.ok(Math.abs(x.bonds-30500*factor)<.001);
 assert.ok(Math.abs(x.other-100*factor)<.001);
 assert.equal(x.unclassified,0);
 assert.ok(Math.abs(x.equity+x.bonds+x.other-x.total)<.001);
 assert.equal(portfolioProfile.Portfolio_Raw_Unclassified_Pct,-.6);
});

test("Whole-fund workbook regions and annualised returns retain separate denominators and missing coverage",()=>{
 const second={...fund,Fund_Name:"Second Fund",Equity_Pct:60,Bonds_Pct:40,
  Portfolio_Source_File:"Fund_Lookup_Table Updated(2).xlsx",Portfolio_Equity_Pct:60,
  Portfolio_Bonds_Pct:40,Portfolio_Property_Pct:0,Portfolio_Alternatives_Pct:0,
  Portfolio_Cash_Pct:0,Portfolio_Published_Other_Pct:0,Portfolio_Unclassified_Pct:0,
  Portfolio_Region_Europe_Pct:20,Portfolio_Region_US_Pct:30,Portfolio_Region_Asia_Pct:30,Portfolio_Region_Other_Pct:20,
  Portfolio_Return_1Y_Pct:5,Portfolio_Return_3Y_Ann_Pct:4,Portfolio_Return_5Y_Ann_Pct:null,
  Portfolio_Return_Quote_Basis:"Net of fees"};
 const first={...fund,Portfolio_Source_File:"Fund_Lookup_Table Updated(2).xlsx",Portfolio_Equity_Pct:50,
  Portfolio_Bonds_Pct:40,Portfolio_Property_Pct:0,Portfolio_Alternatives_Pct:0,
  Portfolio_Cash_Pct:0,Portfolio_Published_Other_Pct:0,Portfolio_Unclassified_Pct:10,
  Portfolio_Region_Europe_Pct:50,Portfolio_Region_US_Pct:30,Portfolio_Region_Asia_Pct:10,Portfolio_Region_Other_Pct:5,
  Portfolio_Return_1Y_Pct:10,Portfolio_Return_3Y_Ann_Pct:8,Portfolio_Return_5Y_Ann_Pct:8,
  Portfolio_Return_Quote_Basis:"Gross of AMC"};
 const two={...record,holdings:[
  {...record.holdings[0],value:60000},
  {...record.holdings[0],id:"h2",fundName:second.Fund_Name,mappedFundId:"f2",value:40000}
 ]};
 const entries2=[{...entries[0],profile:first},{...entries[0],id:"f2",name:second.Fund_Name,profile:second}];
 const x=computeLookThrough(two,entries2);
 assert.equal(x.portfolioRegions.find(r=>r.name==="Europe")?.value,38000);
 assert.equal(x.portfolioRegions.find(r=>r.name==="US")?.value,30000);
 assert.equal(x.portfolioRegions.find(r=>r.name==="Asia")?.value,18000);
 assert.equal(x.portfolioRegions.find(r=>r.name==="Region Other")?.value,11000);
 assert.equal(x.unclassifiedPortfolioRegion,3000);
 assert.equal(x.publishedReturns.find(r=>r.period==="1-year")?.returnPct,8);
 assert.equal(x.publishedReturns.find(r=>r.period==="3-year annualised")?.returnPct,6.4);
 assert.equal(x.publishedReturns.find(r=>r.period==="5-year annualised")?.returnPct,null);
 assert.equal(x.publishedReturns.find(r=>r.period==="5-year annualised")?.coveragePct,60);
 assert.equal(x.portfolioReturnBasisStatus,"Mixed return bases");
});

