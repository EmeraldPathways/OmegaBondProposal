
import {z} from "zod";
import type {V3Portfolio} from "@/lib/v3-portfolio";

export const ASSET=["Equity_Pct","Bonds_Pct","Property_Pct","Alts_Pct","Cash_Pct","Unclassified_Pct"] as const;
export const REGION=["Reg_NorthAmerica_Pct","Reg_Eurozone_Pct","Reg_UK_Pct","Reg_OtherEurope_Pct","Reg_APAC_EM_Pct","Reg_Unsplit_Other_Pct"] as const;
export const GICS=["GICS_IT_Pct","GICS_Financials_Pct","GICS_Industrials_Pct","GICS_HealthCare_Pct","GICS_ConsDisc_Pct","GICS_CommSvcs_Pct","GICS_ConsStaples_Pct","GICS_Materials_Pct","GICS_Energy_Pct","GICS_Utilities_Pct","GICS_RealEstate_Pct"] as const;
export const LABELS=["Equity","Bonds","Property","Alternatives","Cash","Unclassified","N. America","Eurozone","UK","Other Eur","APAC / EM","Un-split","Info Tech","Financials","Industrials","Health Care","Cons. Disc.","Comm. Svcs","Cons. Staples","Materials","Energy","Utilities","Real Estate"];
export const CSV_COLS=["Provider","Fund_Name","Factsheet_Date","Asset_Basis","Region_Basis","GICS_Basis","Risk_Rating",...ASSET,...REGION,...GICS];
const percent=z.number().finite().min(0).max(100);
type PercentKey=typeof ASSET[number]|typeof REGION[number]|typeof GICS[number];
const numberFields=Object.fromEntries([...ASSET,...REGION,...GICS].map(key=>[key,percent])) as Record<PercentKey,typeof percent>;
export const fundProfileSchema=z.object({
  id:z.string().max(120).optional(),version:z.number().int().positive().optional(),
  Provider:z.string().trim().min(1).max(120),Fund_Name:z.string().trim().min(1).max(240),
  Factsheet_Date:z.string().trim().max(40).default("N/A"),
  Asset_Basis:z.enum(["Exact","Proxy","Client-Input","Unsplit"]).default("Exact"),
  Region_Basis:z.enum(["Exact","Unsplit","N/A"]).default("Exact"),
  GICS_Basis:z.enum(["Exact","Exact+Split","Proxy","Client-Input","N/A"]).default("Exact"),
  Risk_Rating:z.number().int().min(1).max(7).nullable().default(null),
  ...numberFields,
  Unclassified_Pct:percent.default(0),
  Allocation_Source:z.string().trim().max(250).optional(),
  Allocation_Status:z.enum(["Asset sourced","Partial source","Unclassified"]).optional(),
  Allocation_Notes:z.string().trim().max(2000).optional(),
  Top10:z.array(z.string().trim().min(1).max(180)).max(25).default([]),
  ExactWeights:z.record(percent).optional()
});
export type FundProfile=z.infer<typeof fundProfileSchema>;
export type FundEntry={id:string;provider:string;name:string;profile:FundProfile|null;version:number|null;custom:boolean};
export function emptyFundProfile():FundProfile {
 const item:Record<string,unknown>={Provider:"",Fund_Name:"",Factsheet_Date:"N/A",Asset_Basis:"Exact",Region_Basis:"Exact",GICS_Basis:"Exact",Risk_Rating:null,Top10:[]};
 for(const key of [...ASSET,...REGION,...GICS])item[key]=0;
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
export function profileWarnings(f:FundProfile):string[] {
 const warnings:string[]=[];
 if(Math.abs(sumProfile(f,ASSET)-100)>.2)warnings.push("Asset mix does not equal 100%.");
 if(f.Equity_Pct>0&&f.Region_Basis==="Exact"&&Math.abs(sumProfile(f,REGION)-100)>.2)warnings.push("Regional equity mix does not equal 100%.");
 if(f.Equity_Pct>0&&f.GICS_Basis==="Exact"&&Math.abs(sumProfile(f,GICS)-100)>.2)warnings.push("GICS equity mix does not equal 100%.");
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
 for(const key of [...ASSET,...REGION,...GICS])if(obj[key]!=null)out[key]=Number(String(obj[key]).replace(/,/g,""));
 if(obj.Top10!=null)out.Top10=Array.isArray(obj.Top10)?obj.Top10.map(String):String(obj.Top10).split(",").map(x=>x.trim()).filter(Boolean);
 if(obj.ExactWeights&&typeof obj.ExactWeights==="object")out.ExactWeights=obj.ExactWeights;
 for(const field of ["Allocation_Source","Allocation_Status","Allocation_Notes"])if(obj[field]!=null)out[field]=String(obj[field]);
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
 ["United Kingdom Shares","Reg_UK_Pct"],["Rest of Europe & Global Shares","Reg_OtherEurope_Pct"],
 ["Asia-Pacific & Emerging Shares","Reg_APAC_EM_Pct"],["Thematic / Un-split Global Funds","Reg_Unsplit_Other_Pct"]
] as const;
const sectorFields=[
 ["Information Technology","GICS_IT_Pct"],["Financials","GICS_Financials_Pct"],["Industrials","GICS_Industrials_Pct"],
 ["Health Care","GICS_HealthCare_Pct"],["Consumer Discretionary","GICS_ConsDisc_Pct"],
 ["Communication Services","GICS_CommSvcs_Pct"],["Consumer Staples","GICS_ConsStaples_Pct"],
 ["Materials","GICS_Materials_Pct"],["Energy","GICS_Energy_Pct"],["Utilities","GICS_Utilities_Pct"],["Real Estate (Listed Equity)","GICS_RealEstate_Pct"]
] as const;
export function computeLookThrough(portfolio:V3Portfolio,funds:FundEntry[]){
 const profiles=new Map(funds.filter(f=>f.profile).map(f=>[f.id,f.profile!] as const));
 const regions=regionFields.map(([name,field])=>({name,field,value:0,contributors:new Map<string,number>()}));
 const sectors:Array<{name:string;field:string;value:number}>=sectorFields.map(([name,field])=>({name,field,value:0}));
 const top=new Map<string,{name:string,value:number,pool:number,funds:Set<string>}>();
 const riskBands={low:0,lowMed:0,medium:0,medHigh:0,high:0};
 let total=0,equity=0,bonds=0,property=0,alts=0,cash=0,unclassified=0,unclassifiedSector=0,confirmed=0,unsplit=0,rated=0,riskSum=0;
 const owners=new Map<string,number>();const providers=new Set<string>(),policies=new Set<string>(),uniqueFunds=new Set<string>();
 const rows=portfolio.holdings.map(h=>{
  total+=h.value;owners.set(h.owner,(owners.get(h.owner)??0)+h.value);
  providers.add(h.provider);policies.add(h.provider+"|"+h.policyNumber);
  const p=h.mappedFundId?profiles.get(h.mappedFundId):undefined;
  if(!p){unsplit+=h.value;unclassified+=h.value;return {...h,profile:null as FundProfile|null,risk:null as number|null,equityPct:0,equityValue:0};}
  uniqueFunds.add(p.Fund_Name);
  const risk=p.Risk_Rating==null?null:Number(p.Risk_Rating);
  if(risk!==null&&Number.isFinite(risk)&&risk>=1&&risk<=7){
   rated+=h.value;riskSum+=h.value*risk;
   if(risk<=2)riskBands.low+=h.value;else if(risk===3)riskBands.lowMed+=h.value;
   else if(risk===4)riskBands.medium+=h.value;else if(risk===5)riskBands.medHigh+=h.value;else riskBands.high+=h.value;
  }
  const eq=h.value*p.Equity_Pct/100;
  equity+=eq;bonds+=h.value*p.Bonds_Pct/100;property+=h.value*p.Property_Pct/100;
  alts+=h.value*p.Alts_Pct/100;cash+=h.value*p.Cash_Pct/100;
  const assetUnknown=Math.max(0,Math.min(100,Number(p.Unclassified_Pct??0)));
  unclassified+=h.value*assetUnknown/100;
  const regionTotal=sumProfile(p,REGION);
  const regionMissing=p.Region_Basis==="Unsplit"&&regionTotal===0?100:Number(p.Reg_Unsplit_Other_Pct??0);
  const unknownShare=Math.max(assetUnknown/100,p.Equity_Pct/100*Math.max(0,regionMissing)/100);
  unsplit+=h.value*unknownShare;confirmed+=h.value*(1-unknownShare);
  for(let i=0;i<regions.length;i++){
   const r=regions[i],weight=regionTotal===0&&i===5&&p.Equity_Pct>0?100:Number((p as unknown as Record<string,number>)[r.field]??0);
   const val=eq*weight/100;r.value+=val;
   r.contributors.set(p.Fund_Name,(r.contributors.get(p.Fund_Name)??0)+val);
  }
  for(const s of sectors)s.value+=eq*Number((p as unknown as Record<string,number>)[s.field]??0)/100;
  unclassifiedSector+=eq*Math.max(0,100-sumProfile(p,GICS))/100;
  for(const name of p.Top10){
   const item=top.get(name)??{name,value:0,pool:0,funds:new Set<string>()};
   item.funds.add(p.Fund_Name);item.pool+=eq;
   if(p.ExactWeights?.[name])item.value+=h.value*p.ExactWeights[name]/100;
   else if(p.Fund_Name.includes("Stocktrade"))item.value+=h.value;
   top.set(name,item);
  }
  return {...h,profile:p,risk,equityPct:p.Equity_Pct,equityValue:eq};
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
 return {total,equity,bonds,property,alts,cash,unclassified,nonEquity:total-equity,otherClassified:bonds+property+alts+cash,confirmed,unsplit,rated,unrated:total-rated,
  weightedRisk:rated?riskSum/rated:null,riskBands,providers:providers.size,policies:policies.size,funds:uniqueFunds.size,
  ownership:[...ownership].map(([owner,value])=>({owner,value,pct:total?value/total*100:0})).sort((a,b)=>b.value-a.value),
  regions:regions.filter(r=>r.value>.5).sort((a,b)=>b.value-a.value)
    .map(r=>({name:r.name,value:r.value,funds:[...r.contributors].sort((a,b)=>b[1]-a[1]).slice(0,4).map(([name,value])=>({name,value}))})),
  sectors:sectors.sort((a,b)=>b.value-a.value).map(r=>({name:r.name,value:r.value,pct:total?r.value/total*100:0,equityPct:equity?r.value/equity*100:0})),
  companies:[...top.values()].sort((a,b)=>b.value-a.value||b.pool-a.pool).slice(0,10).map(item=>({name:item.name,value:item.value,funds:[...item.funds]})),
  rows:portfolio.consolidation==="raw"?rows:[...consolidated.values()],
  warnings:funds.filter(f=>f.profile&&profileWarnings(f.profile).length).map(f=>f.name+": "+profileWarnings(f.profile!).join(" "))
 };
}
