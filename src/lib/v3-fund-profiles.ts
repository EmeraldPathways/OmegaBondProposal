
import {z} from "zod";
import type {V3Portfolio} from "@/lib/v3-portfolio";
import {getFundRiskRating} from "@/lib/fund-risk-ratings";

export const ASSET=["Equity_Pct","Bonds_Pct","Property_Pct","Alts_Pct","Cash_Pct","Other_Pct","Unclassified_Pct"] as const;
export const REGION=["Reg_NorthAmerica_Pct","Reg_Eurozone_Pct","Reg_UK_Pct","Reg_OtherEurope_Pct","Reg_APAC_EM_Pct","Reg_Unsplit_Other_Pct"] as const;
export const GICS=["GICS_IT_Pct","GICS_Financials_Pct","GICS_Industrials_Pct","GICS_HealthCare_Pct","GICS_ConsDisc_Pct","GICS_CommSvcs_Pct","GICS_ConsStaples_Pct","GICS_Materials_Pct","GICS_Energy_Pct","GICS_Utilities_Pct","GICS_RealEstate_Pct"] as const;
/** Final user-reviewed whole-fund lookup values are kept in a portfolio-only namespace.
 * They do not overwrite the approved fund profile or its equity-only regions/GICS. */
export const PORTFOLIO_ASSET=["Portfolio_Equity_Pct","Portfolio_Bonds_Pct","Portfolio_Property_Pct","Portfolio_Alternatives_Pct","Portfolio_Cash_Pct","Portfolio_Published_Other_Pct","Portfolio_Unclassified_Pct"] as const;
export const PORTFOLIO_REGION=["Portfolio_Region_Europe_Pct","Portfolio_Region_US_Pct","Portfolio_Region_Asia_Pct","Portfolio_Region_Other_Pct"] as const;
export const LABELS=["Equity","Bonds","Property","Alternatives","Cash","Published Other","Unclassified","N. America","Eurozone","UK","Other Eur","APAC / EM","Un-split","Info Tech","Financials","Industrials","Health Care","Cons. Disc.","Comm. Svcs","Cons. Staples","Materials","Energy","Utilities","Real Estate"];
export const CSV_COLS=["Provider","Fund_Name","Factsheet_Date","Asset_Basis","Region_Basis","GICS_Basis","Risk_Rating",...ASSET,...REGION,...GICS];
const percentValue=z.number().finite().min(0).max(100);
const nullablePercent=percentValue.nullable().default(null);
const nullableReturn=z.number().finite().min(-100).max(1000).nullable().optional();
type PercentKey=typeof ASSET[number]|typeof REGION[number]|typeof GICS[number];
const numberFields=Object.fromEntries([...ASSET,...REGION,...GICS].map(key=>[key,nullablePercent])) as Record<PercentKey,typeof nullablePercent>;
export const fundProfileSchema=z.object({
  id:z.string().max(120).optional(),version:z.number().int().positive().optional(),
  Provider:z.string().trim().min(1).max(120),Fund_Name:z.string().trim().min(1).max(240),
  Factsheet_Date:z.string().trim().max(40).default("N/A"),
  Asset_Basis:z.enum(["Exact","Proxy","Client-Input","Unsplit"]).default("Unsplit"),
  Region_Basis:z.enum(["Exact","Proxy","Unsplit","N/A"]).default("Unsplit"),
  GICS_Basis:z.enum(["Exact","Exact+Split","Proxy","Client-Input","Unsplit","N/A"]).default("Unsplit"),
  Risk_Rating:z.number().int().min(1).max(7).nullable().default(null),
  Risk_Rating_Status:z.enum(["Verified","Unverified","Qualitative"]).default("Unverified"),
  Risk_Qualitative_Label:z.string().trim().max(160).optional(),
  ...numberFields,
  Other_Pct:nullablePercent,
  Unclassified_Pct:nullablePercent,
  Portfolio_Source_Fund_Name:z.string().trim().max(240).optional(),
  Portfolio_Source_Row:z.number().int().positive().optional(),
  Portfolio_Source_File:z.string().trim().max(240).optional(),
  Portfolio_Data_Received_On:z.string().trim().max(40).optional(),
  Portfolio_Asset_Status:z.enum(["Reported","Reconciled","Unverified"]).optional(),
  Portfolio_Asset_Total_Pct:nullablePercent,
  Portfolio_Raw_Unclassified_Pct:z.number().finite().min(-100).max(100).nullable().optional(),
  Portfolio_Asset_Normalization_Factor:z.number().finite().positive().max(2).optional(),
  Portfolio_Equity_Pct:nullablePercent,Portfolio_Bonds_Pct:nullablePercent,
  Portfolio_Property_Pct:nullablePercent,Portfolio_Alternatives_Pct:nullablePercent,
  Portfolio_Cash_Pct:nullablePercent,Portfolio_Published_Other_Pct:nullablePercent,
  Portfolio_Unclassified_Pct:nullablePercent,
  Portfolio_Region_Europe_Pct:nullablePercent,Portfolio_Region_US_Pct:nullablePercent,
  Portfolio_Region_Asia_Pct:nullablePercent,Portfolio_Region_Other_Pct:nullablePercent,
  Portfolio_Region_Unclassified_Pct:nullablePercent,
  Portfolio_Regional_Breakdown_Detail:z.string().trim().max(3000).optional(),
  Portfolio_Sector_Breakdown_Detail:z.string().trim().max(3000).optional(),
  Portfolio_Analysis_Liquidity_Notes:z.string().trim().max(3000).optional(),
  Portfolio_Risk_Rating:z.number().int().min(1).max(7).nullable().optional(),
  Portfolio_Risk_Status:z.enum(["Reported","Reconciled"]).optional(),
  Portfolio_Return_1Y_Pct:nullableReturn,
  Portfolio_Return_3Y_Ann_Pct:nullableReturn,
  Portfolio_Return_5Y_Ann_Pct:nullableReturn,
  Portfolio_Return_10Y_Ann_Pct:nullableReturn,
  Portfolio_Return_Quote_Basis:z.string().trim().max(300).optional(),
  Portfolio_Return_Reporting_Date:z.string().trim().max(80).optional(),
  Portfolio_Asset_Adjustment_Notes:z.string().trim().max(1000).optional(),
  Allocation_Source:z.string().trim().max(1000).optional(),
  Allocation_Source_URL:z.string().trim().url().max(1000).optional().or(z.literal("")),
  Allocation_Source_Import_ID:z.string().trim().max(160).optional(),
  Allocation_As_Of:z.string().trim().max(40).optional(),
  Allocation_Status:z.enum(["Asset sourced","Partial source","Unclassified"]).optional(),
  Allocation_Notes:z.string().trim().max(2000).optional(),
  Mandate_Category:z.string().trim().max(160).optional(),
  Mandate_Assets:z.array(z.string().trim().min(1).max(120)).max(15).default([]),
  Mandate_Source:z.string().trim().max(1000).optional(),
  Mandate_As_Of:z.string().trim().max(40).optional(),
  Mandate_Notes:z.string().trim().max(2000).optional(),
  Top10:z.array(z.string().trim().min(1).max(180)).max(25).default([]),
  Top10_As_Of:z.string().trim().max(40).optional(),
  Top10_Source:z.string().trim().max(1000).optional(),
  Risk_Rating_Source:z.string().trim().max(1000).optional(),
  Risk_Rating_Provenance:z.string().trim().max(2000).optional(),
  Risk_Rating_Verified_On:z.string().trim().max(40).optional(),
  ExactWeights:z.record(percentValue).optional()
});
export type FundProfile=z.infer<typeof fundProfileSchema>;
export type FundEntry={id:string;provider:string;name:string;profile:FundProfile|null;version:number|null;custom:boolean};
export function portfolioRiskEvidence(profile:FundProfile){
 const stored=profile.Risk_Rating==null?null:Number(profile.Risk_Rating);
 const verifiedRating=profile.Risk_Rating_Status==="Verified"&&stored!==null&&Number.isFinite(stored)&&stored>=1&&stored<=7?stored:null;
 const sourceEntry=getFundRiskRating({provider:profile.Provider,name:profile.Fund_Name});
 const providerRating=sourceEntry?.verification!=="Third-party"&&sourceEntry?.rating!=null&&sourceEntry.rating>=1&&sourceEntry.rating<=7?sourceEntry.rating:null;
 const thirdPartyRating=sourceEntry?.verification==="Third-party"&&sourceEntry.rating!==null&&sourceEntry.rating>=1&&sourceEntry.rating<=7?sourceEntry.rating:null;
 const source=profile as unknown as Record<string,unknown>;
 const sourceRisk=source.Portfolio_Risk_Rating==null?null:Number(source.Portfolio_Risk_Rating);
 const workbookRating=sourceRisk!==null&&Number.isFinite(sourceRisk)&&sourceRisk>=1&&sourceRisk<=7?sourceRisk:null;
 const reconciledWorkbookRating=profile.Portfolio_Risk_Status==="Reconciled"?workbookRating:null;
 const selectedRating=reconciledWorkbookRating??verifiedRating??providerRating??thirdPartyRating??workbookRating;
 const selectedSource=reconciledWorkbookRating!==null?"reconciled workbook (not provider verified)":verifiedRating!==null?"verified profile":providerRating!==null?"provider source":thirdPartyRating!==null?"Third-party source (not provider verified)":workbookRating!==null?"workbook-reported (not independently reverified)":stored!==null?"unverified":"not available";
 const display=reconciledWorkbookRating!==null?String(reconciledWorkbookRating):verifiedRating!==null?String(verifiedRating):providerRating!==null?String(providerRating):thirdPartyRating!==null?String(thirdPartyRating)+"*":workbookRating!==null?String(workbookRating)+"*":profile.Risk_Rating_Status==="Qualitative"?(profile.Risk_Qualitative_Label||"Qualitative"):stored!==null?"Unverified":"—";
 return {verifiedRating,providerRating,thirdPartyRating,workbookRating,reconciledWorkbookRating,selectedRating,selectedSource,display};
 }
export function emptyFundProfile():FundProfile {
 const item:Record<string,unknown>={Provider:"",Fund_Name:"",Factsheet_Date:"N/A",Asset_Basis:"Unsplit",Region_Basis:"Unsplit",GICS_Basis:"Unsplit",Risk_Rating:null,Risk_Rating_Status:"Unverified",Top10:[],Mandate_Assets:[]};
 for(const key of [...ASSET,...REGION,...GICS])item[key]=null;
 for(const key of [...PORTFOLIO_ASSET,...PORTFOLIO_REGION])item[key]=null;
 item.Portfolio_Region_Unclassified_Pct=null;item.Portfolio_Asset_Total_Pct=null;
 return item as FundProfile;
}
export function sumProfile(f:FundProfile,keys:readonly string[]):number {
 return keys.reduce((a,key)=>a+Number((f as unknown as Record<string,number>)[key]??0),0);
}
export function normalizeProfile(f:FundProfile,keys:readonly string[]):FundProfile {
 const total=sumProfile(f,keys);if(total<=0)return f;
 const parts=keys.map(k=>Number((f as unknown as Record<string,number>)[k]??0));
 const scaled=parts.map(v=>Math.round(v/total*1000)/10);
 const largest=parts.indexOf(Math.max(...parts));
 scaled[largest]=Math.round((scaled[largest]+100-scaled.reduce((a,b)=>a+b,0))*10)/10;
 return {...f,...Object.fromEntries(keys.map((k,i)=>[k,scaled[i]]))};
}
export function profileValidationErrors(f:FundProfile):string[] {
 const errors:string[]=[];
 if(Math.abs(sumProfile(f,ASSET)-100)>.2)errors.push("Asset mix does not equal 100%.");
 if(Number(f.Equity_Pct??0)>0&&f.Region_Basis==="Exact"&&Math.abs(sumProfile(f,REGION)-100)>.2)errors.push("Regional equity mix does not equal 100%.");
 if(Number(f.Equity_Pct??0)>0&&f.GICS_Basis==="Exact"&&Math.abs(sumProfile(f,GICS)-100)>.2)errors.push("GICS equity mix does not equal 100%.");
 if(Number(f.Equity_Pct??0)>0&&f.GICS_Basis==="Exact+Split"&&sumProfile(f,GICS)>100.2)errors.push("GICS equity mix exceeds 100%.");
 if(f.Risk_Rating_Status==="Verified"&&(!f.Risk_Rating||!f.Risk_Rating_Source||!f.Risk_Rating_Provenance||!f.Risk_Rating_Verified_On))
  errors.push("A verified risk rating requires a numeric value, source, verification date and provenance.");
 return errors;
}
export function profileWarnings(f:FundProfile):string[] {
 const warnings=[...profileValidationErrors(f)];
 if(f.Asset_Basis==="Proxy")warnings.push("Asset mix is a proxy and is excluded from sourced look-through totals.");
 if(f.Asset_Basis==="Client-Input")warnings.push("Asset mix is client input and is excluded from sourced look-through totals.");
 if(f.Asset_Basis==="Unsplit"&&sumProfile(f,ASSET.slice(0,-1))===0)warnings.push("Numeric asset allocation is unavailable; exposure remains unclassified in look-through totals.");
 if(f.Allocation_Status==="Partial source")warnings.push("The published asset allocation is partial or proxy-based; review its source notes before relying on it.");
 if(f.Region_Basis==="Proxy")warnings.push("Regional equity mix is a proxy and is excluded from sourced look-through totals.");
 if(f.Risk_Rating!=null&&f.Risk_Rating_Status==="Unverified")warnings.push("Stored numeric risk is unverified and is excluded from weighted risk.");
 if(f.Risk_Rating_Status==="Qualitative")warnings.push("Qualitative risk labels are shown as text and are excluded from weighted risk.");
 return warnings;
}
function csvRows(raw:string):string[][] {
 const rows:string[][]=[];let row:string[]=[],part="",quoted=false;
 for(let i=0;i<raw.length;i++){
  const c=raw[i];if(c==='"'&&quoted&&raw[i+1]==='"'){part+='"';i++;continue;}
  if(c==='"'){quoted=!quoted;continue;}
  if(c===","&&!quoted){row.push(part.trim());part="";continue;}
  if((c==="\n"||c==="\r")&&!quoted){if(c==="\r"&&raw[i+1]==="\n")i++;row.push(part.trim());if(row.some(Boolean))rows.push(row);row=[];part="";continue;}
  part+=c;
 }if(quoted)throw Error("Unclosed CSV quote");
 row.push(part.trim());if(row.some(Boolean))rows.push(row);return rows;
}
export function parseFundPaste(value:string):Partial<FundProfile>{
 const raw=value.trim().replace(/^\x60{3}(?:json|csv)?\s*/i,"").replace(/\s*\x60{3}$/,"");
 let obj:Record<string,unknown>;
 if(raw.startsWith("{")){const parsed=JSON.parse(raw);if(!parsed||Array.isArray(parsed)||typeof parsed!=="object")throw Error("Expected JSON object.");obj=parsed;}
 else{
  const rows=csvRows(raw);if(!rows.length)throw Error("Empty CSV.");
  const hdr=rows.length>1&&rows[0][0].toLowerCase()==="provider";
  const names=hdr?rows[0]:(rows[0].length>=CSV_COLS.length?CSV_COLS:CSV_COLS.filter(k=>k!=="Risk_Rating"));
  const values=hdr?rows[1]:rows[0];if(!values||values.length<10)throw Error("Incomplete CSV row.");
  obj=Object.fromEntries(names.map((k,i)=>[k,values[i]]));
 }
 const out:Record<string,unknown>={};
 for(const key of ["Provider","Fund_Name","Factsheet_Date","Asset_Basis","Region_Basis","GICS_Basis"])
  if(obj[key]!=null)out[key]=String(obj[key]);
 if(obj.Risk_Rating===null||obj.Risk_Rating==="")out.Risk_Rating=null;
 else if(obj.Risk_Rating!=null)out.Risk_Rating=Number(obj.Risk_Rating);
 if(obj.Risk_Rating_Status!=null&&String(obj.Risk_Rating_Status).trim())out.Risk_Rating_Status=String(obj.Risk_Rating_Status).trim();
 for(const key of [...ASSET,...REGION,...GICS])if(obj[key]!=null)out[key]=String(obj[key]).trim()===""?null:Number(String(obj[key]).replace(/,/g,""));
 for(const key of [...PORTFOLIO_ASSET,...PORTFOLIO_REGION,"Portfolio_Region_Unclassified_Pct","Portfolio_Asset_Total_Pct"])
  if(obj[key]!=null)out[key]=String(obj[key]).trim()===""?null:Number(String(obj[key]).replace(/,/g,""));
 for(const key of ["Portfolio_Risk_Rating","Portfolio_Raw_Unclassified_Pct","Portfolio_Return_1Y_Pct","Portfolio_Return_3Y_Ann_Pct","Portfolio_Return_5Y_Ann_Pct","Portfolio_Return_10Y_Ann_Pct"])
  if(obj[key]!=null)out[key]=String(obj[key]).trim()===""?null:Number(String(obj[key]).replace(/,/g,""));
 if(obj.Portfolio_Asset_Normalization_Factor!=null)out.Portfolio_Asset_Normalization_Factor=Number(obj.Portfolio_Asset_Normalization_Factor);
 if(obj.Portfolio_Source_Row!=null)out.Portfolio_Source_Row=Number(obj.Portfolio_Source_Row);
 if(obj.Top10!=null)out.Top10=Array.isArray(obj.Top10)?obj.Top10.map(String):String(obj.Top10).split(",").map(x=>x.trim()).filter(Boolean);
 if(obj.Mandate_Assets!=null)out.Mandate_Assets=Array.isArray(obj.Mandate_Assets)?obj.Mandate_Assets.map(String):String(obj.Mandate_Assets).split(",").map(x=>x.trim()).filter(Boolean);
 if(obj.ExactWeights&&typeof obj.ExactWeights==="object")out.ExactWeights=obj.ExactWeights;
 for(const field of ["Portfolio_Source_Fund_Name","Portfolio_Source_File","Portfolio_Data_Received_On","Portfolio_Asset_Status","Portfolio_Regional_Breakdown_Detail","Portfolio_Sector_Breakdown_Detail","Portfolio_Analysis_Liquidity_Notes","Portfolio_Risk_Status","Portfolio_Return_Quote_Basis","Portfolio_Return_Reporting_Date","Portfolio_Asset_Adjustment_Notes",
  "Allocation_Source","Allocation_Source_URL","Allocation_Source_Import_ID","Allocation_As_Of","Allocation_Status","Allocation_Notes",
  "Mandate_Category","Mandate_Source","Mandate_As_Of","Mandate_Notes",
  "Top10_As_Of","Top10_Source","Risk_Rating_Source","Risk_Rating_Provenance","Risk_Rating_Verified_On"])
  if(obj[field]!=null)out[field]=String(obj[field]);
 if(obj.Risk_Qualitative_Label!=null)out.Risk_Qualitative_Label=String(obj.Risk_Qualitative_Label);
 return out as Partial<FundProfile>;
}
export function riskLabel(n:number){return n<1.5?"Very Low":n<2.5?"Low":n<3.5?"Low–Medium":n<4.5?"Medium":n<5.5?"Medium–High":n<6.5?"High":"Very High";}
export function productGroup(type:string):string {
 const s=type.toLowerCase();
 if(s.includes("arf")||s.includes("approved retirement"))return "Approved Retirement Funds (ARFs)";
 if(["prsa","master trust","pension","prb"].some(x=>s.includes(x)))return "Pensions / PRSAs & Master Trusts";
 if(["bond","smart","fixed","savings"].some(x=>s.includes(x)))return "Investment Bonds & Savings";
 return "Other Policies";
}
export const simpleReturn=(balance:number,net:number)=>net>0?(balance-net)/net*100:null;
export function performanceSummary(portfolio:V3Portfolio){
 const rows=portfolio.policies.map(p=>{const net=p.invested-p.withdrawn;return {...p,net,gain:p.currentValue-net,returnPct:simpleReturn(p.currentValue,net),group:productGroup(p.policyType)};});
 const invested=rows.reduce((n,r)=>n+r.invested,0),withdrawn=rows.reduce((n,r)=>n+r.withdrawn,0);
 const net=invested-withdrawn,balance=rows.reduce((n,r)=>n+r.currentValue,0),gain=balance-net;
 const group=(key:"provider"|"group")=>{
  const result=new Map<string,{name:string;count:number;net:number;balance:number;gain:number;returnPct:number|null}>();
  for(const row of rows){const name=row[key],g=result.get(name)??{name,count:0,net:0,balance:0,gain:0,returnPct:null};
   g.count++;g.net+=row.net;g.balance+=row.currentValue;g.gain+=row.gain;
   g.returnPct=simpleReturn(g.balance,g.net);result.set(name,g);
  }return [...result.values()].sort((a,b)=>b.gain-a.gain);
 };
 return {rows,invested,withdrawn,net,balance,gain,returnPct:simpleReturn(balance,net),byProvider:group("provider"),byProduct:group("group")};
}
const regionFields=[
 ["North America / US Shares","Reg_NorthAmerica_Pct"],["Eurozone Shares (incl. Ireland)","Reg_Eurozone_Pct"],
 ["United Kingdom Shares","Reg_UK_Pct"],["Rest of Europe Shares","Reg_OtherEurope_Pct"],
 ["Asia-Pacific & Emerging Shares","Reg_APAC_EM_Pct"]
] as const;
const sectorFields=[
 ["Information Technology","GICS_IT_Pct"],["Financials","GICS_Financials_Pct"],["Industrials","GICS_Industrials_Pct"],
 ["Health Care","GICS_HealthCare_Pct"],["Consumer Discretionary","GICS_ConsDisc_Pct"],
 ["Communication Services","GICS_CommSvcs_Pct"],["Consumer Staples","GICS_ConsStaples_Pct"],
 ["Materials","GICS_Materials_Pct"],["Energy","GICS_Energy_Pct"],["Utilities","GICS_Utilities_Pct"],["Real Estate (Listed Equity)","GICS_RealEstate_Pct"]
] as const;
function constituentKey(name:string){
 // Equivalent issuer naming used by the provider PDFs. Keep share classes intact.
 return name.normalize("NFKD").toUpperCase().replace(/[^A-Z0-9]+/g," ").trim()
  .replace(/\s+(?:INC|CORPORATION|CORP)\.?$/," ").trim();
}
function normalizedFundIdentity(provider:string,name:string){
 const normalize=(value:string)=>value.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim();
 const providerName=normalize(provider);
 let fundName=normalize(name);
 // Zurich statement exports append these plan codes to the registered Prisma fund name.
 // Strip only these known terminal codes; never remove arbitrary parenthetical share classes.
 if(providerName==="zurich")fundName=fundName.replace(/\\s+(?:tasa|tasg)$/,"").trim();
 return fundName.startsWith(providerName+" ")?fundName.slice(providerName.length+1):fundName;
}
function resolveHoldingProfile(holding:V3Portfolio["holdings"][number],funds:FundEntry[],profiles:Map<string,FundProfile>){
 const mapped=holding.mappedFundId?profiles.get(holding.mappedFundId):undefined;
 if(mapped?.Portfolio_Asset_Status==="Reconciled")return mapped;
 const identity=normalizedFundIdentity(holding.provider,holding.fundName);
 const providerName=holding.provider.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim();
 const candidates=funds.filter(f=>{
  if(f.custom||!f.profile||f.profile.Portfolio_Asset_Status!=="Reconciled")return false;
  const candidateProvider=f.provider.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim();
  return candidateProvider===providerName&&normalizedFundIdentity(f.provider,f.name)===identity&&
   normalizedFundIdentity(f.provider,f.profile.Fund_Name)===identity;
 });
 return candidates.length===1?candidates[0].profile!:mapped;
}
export function computeLookThrough(portfolio:V3Portfolio,funds:FundEntry[]){
 const profiles=new Map(funds.filter(f=>f.profile).map(f=>[f.id,f.profile!] as const));
 const regions=regionFields.map(([name,field])=>({name,field,value:0,contributors:new Map<string,number>()}));
 const portfolioRegionFields=[
  ["Europe","Portfolio_Region_Europe_Pct"],
  ["US","Portfolio_Region_US_Pct"],
  ["Asia","Portfolio_Region_Asia_Pct"],
  ["Region Other","Portfolio_Region_Other_Pct"]
 ] as const;
 const portfolioRegions=portfolioRegionFields.map(([name])=>({name,value:0}));
 let unclassifiedPortfolioRegion=0;
 const returnPeriods=[
  ["1-year","Portfolio_Return_1Y_Pct"],
  ["3-year annualised","Portfolio_Return_3Y_Ann_Pct"],
  ["5-year annualised","Portfolio_Return_5Y_Ann_Pct"],
  ["10-year annualised","Portfolio_Return_10Y_Ann_Pct"]
 ] as const;
 const publishedReturns=returnPeriods.map(([period,field])=>({period,field,weighted:0,coveredValue:0,returnPct:null as number|null,coveragePct:0}));
 const portfolioReturnBases=new Set<string>();
 const sectors:Array<{name:string;field:string;value:number}>=sectorFields.map(([name,field])=>({name,field,value:0}));
 const top=new Map<string,{name:string,value:number,pool:number,funds:Set<string>}>();
 const riskBands={low:0,lowMed:0,medium:0,medHigh:0,high:0};
 const portfolioRiskBands={low:0,lowMed:0,medium:0,medHigh:0,high:0};
 let total=0,equity=0,bonds=0,property=0,alts=0,cash=0,other=0,proxyAsset=0,unclassified=0,unclassifiedSector=0,unclassifiedRegion=0,confirmed=0,unsplit=0,rated=0,riskSum=0,portfolioRiskValue=0,portfolioRiskSum=0,thirdPartyRiskValue=0,workbookRiskValue=0;
 const owners=new Map<string,number>();const providers=new Set<string>(),policies=new Set<string>(),uniqueFunds=new Set<string>();
 const rows=portfolio.holdings.map(h=>{
  total+=h.value;owners.set(h.owner,(owners.get(h.owner)??0)+h.value);
  providers.add(h.provider);policies.add(h.provider+"|"+h.policyNumber);
  const p=resolveHoldingProfile(h,funds,profiles);
  if(!p){unsplit+=h.value;unclassified+=h.value;unclassifiedPortfolioRegion+=h.value;return {...h,profile:null as FundProfile|null,risk:null as number|null,riskDisplay:"—",riskSource:"Not available",equityPct:0,equityValue:0};}
  uniqueFunds.add(p.Fund_Name);
  const source=(p as unknown as Record<string,unknown>);
   const riskEvidence=portfolioRiskEvidence(p);
   const risk=riskEvidence.verifiedRating;
   const workbookRisk=riskEvidence.workbookRating;
   const thirdPartyRisk=riskEvidence.thirdPartyRating;
   const selectedRisk=riskEvidence.selectedRating;
   const riskDisplay=riskEvidence.display;
   const riskSource=selectedRisk!==null?riskEvidence.selectedSource:p.Risk_Rating!=null?"Unverified":"Not available";
   if(risk!==null){
    rated+=h.value;riskSum+=h.value*risk;
    if(risk<=2)riskBands.low+=h.value;else if(risk===3)riskBands.lowMed+=h.value;
    else if(risk===4)riskBands.medium+=h.value;else if(risk===5)riskBands.medHigh+=h.value;else riskBands.high+=h.value;
   }
   if(selectedRisk!==null){
    portfolioRiskValue+=h.value;portfolioRiskSum+=h.value*selectedRisk;
    if(selectedRisk<=2)portfolioRiskBands.low+=h.value;else if(selectedRisk===3)portfolioRiskBands.lowMed+=h.value;
    else if(selectedRisk===4)portfolioRiskBands.medium+=h.value;else if(selectedRisk===5)portfolioRiskBands.medHigh+=h.value;else portfolioRiskBands.high+=h.value;
    if(riskEvidence.reconciledWorkbookRating!==null||(risk===null&&thirdPartyRisk===null&&workbookRisk!==null))workbookRiskValue+=h.value;
    else if(risk===null&&thirdPartyRisk!==null)thirdPartyRiskValue+=h.value;
   }
   // Preserve published percentages in the profile. For arithmetic only, offset
   // minor published rounding so that euro exposures reconcile to the holding.
  const usesPortfolioAsset=PORTFOLIO_ASSET.slice(0,6).some(key=>source[key]!=null);
  const assetValue=(portfolioKey:string,profileKey:string)=>Number((usesPortfolioAsset?source[portfolioKey]:source[profileKey])??0);
  const equityPct=assetValue("Portfolio_Equity_Pct","Equity_Pct"),
   bondsPct=assetValue("Portfolio_Bonds_Pct","Bonds_Pct"),
   propertyPct=assetValue("Portfolio_Property_Pct","Property_Pct"),
   altsPct=assetValue("Portfolio_Alternatives_Pct","Alts_Pct"),
   cashPct=assetValue("Portfolio_Cash_Pct","Cash_Pct"),
   otherPct=assetValue("Portfolio_Published_Other_Pct","Other_Pct");
  const knownAsset=equityPct+bondsPct+propertyPct+altsPct+cashPct+otherPct;
  const unclassifiedInput=assetValue("Portfolio_Unclassified_Pct","Unclassified_Pct");
  const remainder=100-knownAsset;
  const assetUnknown=Math.max(0,Math.min(100,Math.max(unclassifiedInput,remainder<1e-9?0:remainder)));
  const statedTotal=knownAsset+assetUnknown;
  const recordedNormalization=Number(source.Portfolio_Asset_Normalization_Factor??0);
  const scale=usesPortfolioAsset&&recordedNormalization>0?recordedNormalization:
   statedTotal>0&&Math.abs(statedTotal-100)<=.2?100/statedTotal:1;
  const proxyBasis=!usesPortfolioAsset&&(p.Asset_Basis==="Proxy"||p.Asset_Basis==="Client-Input");
  const eq=proxyBasis?0:h.value*equityPct*scale/100;
  if(proxyBasis)proxyAsset+=h.value*knownAsset*scale/100;
  else{
   equity+=eq;bonds+=h.value*bondsPct*scale/100;property+=h.value*propertyPct*scale/100;
   alts+=h.value*altsPct*scale/100;cash+=h.value*cashPct*scale/100;
   other+=h.value*otherPct*scale/100;
  }
  unclassified+=h.value*assetUnknown*scale/100;
  const workbookRegionValues=PORTFOLIO_REGION.map(key=>source[key]==null?null:Number(source[key]));
  if(workbookRegionValues.every((value):value is number=>value!==null&&Number.isFinite(value))){
   const regionTotal=workbookRegionValues.reduce((sum,value)=>sum+value,0);
   if(regionTotal>0&&regionTotal<=100.2){
    const regionScale=regionTotal>100?100/regionTotal:1;
    portfolioRegions.forEach((region,index)=>{region.value+=h.value*workbookRegionValues[index]*regionScale/100;});
    unclassifiedPortfolioRegion+=h.value*Math.max(0,100-regionTotal)/100;
   }else unclassifiedPortfolioRegion+=h.value;
  }else unclassifiedPortfolioRegion+=h.value;
  for(const item of publishedReturns){
   const value=source[item.field]==null?null:Number(source[item.field]);
   if(value===null||!Number.isFinite(value))continue;
   item.coveredValue+=h.value;item.weighted+=h.value*value;
   const basis=String(source.Portfolio_Return_Quote_Basis??"").trim();if(basis)portfolioReturnBases.add(basis);
  }
  const regionTotal=sumProfile(p,REGION);
  const proxyRegion=p.Region_Basis==="Proxy";
  const regionMissing=proxyRegion?100:regionTotal===0?100:Math.max(0,100-regionTotal)+Number(p.Reg_Unsplit_Other_Pct??0);
  if(!proxyBasis)unclassifiedRegion+=eq*Math.min(100,regionMissing)/100;
  const unknownShare=proxyBasis?1:Math.max(assetUnknown*scale/100,equityPct*scale/100*Math.min(100,regionMissing)/100);
  unsplit+=h.value*unknownShare;confirmed+=h.value*(1-unknownShare);
  for(let i=0;i<regions.length&&!proxyBasis&&!proxyRegion;i++){
   const r=regions[i],weight=Number((p as unknown as Record<string,number>)[r.field]??0);
   const val=eq*weight/100;r.value+=val;
   r.contributors.set(p.Fund_Name,(r.contributors.get(p.Fund_Name)??0)+val);
  }
  if(p.GICS_Basis==="Exact"||p.GICS_Basis==="Exact+Split"){
   for(const s of sectors)s.value+=eq*Number((p as unknown as Record<string,number>)[s.field]??0)/100;
   unclassifiedSector+=eq*Math.max(0,100-sumProfile(p,GICS))/100;
  }else unclassifiedSector+=eq;
  for(const name of p.Top10){
   const key=constituentKey(name);
   const item=top.get(key)??{name,value:0,pool:0,funds:new Set<string>()};
   item.funds.add(p.Fund_Name);item.pool+=eq;
   if(p.ExactWeights?.[name]!=null)item.value+=h.value*p.ExactWeights[name]/100;
   else if(p.Fund_Name.includes("Stocktrade"))item.value+=h.value;
   top.set(key,item);
  }
  return {...h,profile:p,risk,riskDisplay,riskSource,portfolioRiskRating:workbookRisk,equityPct,equityValue:eq,
   portfolioAssetSource:usesPortfolioAsset?String(source.Portfolio_Source_File??"Portfolio workbook"):"Existing fund profile"};
 });
 const consolidated=new Map<string,(typeof rows)[number]>();
 for(const h of rows){const key=[h.provider,h.policyNumber,h.mappedFundId||h.fundName,h.owner].join("|"),old=consolidated.get(key);
  consolidated.set(key,old?{...old,value:old.value+h.value,equityValue:old.equityValue+h.equityValue}:h);
 }
 const ownership=new Map<string,number>();
 for(const [name,value] of owners){const keys=portfolio.ownershipMode==="split-joint"&&name.includes("&")?name.split("&").map(s=>s.trim()).filter(Boolean):[name];
  for(const key of keys)ownership.set(key,(ownership.get(key)??0)+value/keys.length);
 }
 if(unclassifiedSector>.01)sectors.push({name:"Unclassified Equity Sectors",field:"Unclassified",value:unclassifiedSector});
 for(const item of publishedReturns){
  item.coveragePct=total>0?item.coveredValue/total*100:0;
  item.returnPct=total>0&&Math.abs(item.coveredValue-total)<.01?item.weighted/total:null;
 }
 return {total,equity,bonds,property,alts,cash,other,proxyAsset,unclassified,unclassifiedRegion,nonEquity:bonds+property+alts+cash,otherClassified:bonds+property+alts+cash+other,confirmed,unsplit,rated,unrated:total-rated,
  weightedRisk:rated?riskSum/rated:null,weightedPortfolioRisk:portfolioRiskValue?portfolioRiskSum/portfolioRiskValue:null,
  portfolioRiskCovered:portfolioRiskValue,portfolioRiskCoveragePct:total?portfolioRiskValue/total*100:0,
  thirdPartyRiskCovered:thirdPartyRiskValue,workbookRiskCovered:workbookRiskValue,riskBands,portfolioRiskBands,providers:providers.size,policies:policies.size,funds:uniqueFunds.size,
  portfolioRegions:portfolioRegions.map(region=>({...region,pct:total?region.value/total*100:0})),
  unclassifiedPortfolioRegion,portfolioRegionCoveragePct:total?Math.max(0,(total-unclassifiedPortfolioRegion)/total*100):0,
  publishedReturns,portfolioReturnBases:[...portfolioReturnBases],portfolioReturnBasisStatus:portfolioReturnBases.size>1?"Mixed return bases":portfolioReturnBases.values().next().value??"Not stated",
  ownership:[...ownership].map(([owner,value])=>({owner,value,pct:total?value/total*100:0})).sort((a,b)=>b.value-a.value),
  regions:regions.filter(r=>r.value>.5).sort((a,b)=>b.value-a.value)
    .map(r=>({name:r.name,value:r.value,funds:[...r.contributors].sort((a,b)=>b[1]-a[1]).slice(0,4).map(([name,value])=>({name,value}))})),
  sectors:sectors.sort((a,b)=>b.value-a.value).map(r=>({name:r.name,value:r.value,pct:total?r.value/total*100:0,equityPct:equity?r.value/equity*100:0})),
  companies:[...top.values()].sort((a,b)=>b.value-a.value||a.name.localeCompare(b.name)).slice(0,10).map(item=>({name:item.name,value:item.value,funds:[...item.funds]})),
  rows:portfolio.consolidation==="raw"?rows:[...consolidated.values()],
  warnings:funds.filter(f=>f.profile&&profileWarnings(f.profile).length).map(f=>f.name+": "+profileWarnings(f.profile!).join(" "))
 };
}

