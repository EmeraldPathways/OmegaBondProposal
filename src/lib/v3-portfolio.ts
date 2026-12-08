import {z} from "zod";

export const euroAmount=z.number().finite().min(0).max(1_000_000_000_000);
const label=z.string().trim().max(180);
export const v3HoldingSchema=z.object({
  id:z.string().min(1).max(80),
  provider:label,owner:label,policyNumber:label,
  fundName:z.string().trim().min(1).max(250),
  value:euroAmount,
  mappedFundId:z.string().max(100).nullable().default(null)
});
export const v3PolicySchema=z.object({
  id:z.string().min(1).max(80),
  provider:label,owner:label,policyNumber:label,
  policyType:label,startDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  invested:euroAmount,withdrawn:euroAmount,
  currentValue:euroAmount
});
export const v3PortfolioSchema=z.object({
  id:z.string().uuid().optional(),
  version:z.number().int().positive().optional(),
  clientName:z.string().trim().max(140),
  valuationDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sourceFilename:z.string().max(220),
  importedAt:z.string().optional(),
  reportMode:z.enum(["performance","combined","sector_policy","region_top10","dossier"]).optional(),
  ownershipMode:z.enum(["as-listed","split-joint"]).optional(),
  consolidation:z.enum(["policy_fund","raw"]).optional(),
  holdings:z.array(v3HoldingSchema).max(3000),
  policies:z.array(v3PolicySchema).max(1000)
});
export type V3Holding=z.infer<typeof v3HoldingSchema>;
export type V3Policy=z.infer<typeof v3PolicySchema>;
export type V3Portfolio=z.infer<typeof v3PortfolioSchema>;
export type V3PortfolioSaved=V3Portfolio&{id:string;version:number;updatedAt?:string};
export type WorkbookReadResult={holdings:V3Holding[];policies:V3Policy[];warnings:string[];sheets:string[]};

const aliases={
  provider:["provider","broker"],
  owner:["owner","owner(s)","owners"],
  policyNumber:["policy number","policy no.","policy no","policy","policy number / account"],
  fundName:["fund name","fund","fund mandate"],
  value:["value","fund holding","holding","valuation"],
  policyType:["policy type","type","product","plan"],
  startDate:["start date","policy start date","date"],
  invested:["total invested","invested","total contributions","contributions"],
  withdrawn:["total withdrawn","withdrawn","withdrawals","total drawdowns","drawdowns"],
  currentValue:["current value","current balance","balance","value","valuation"]
} as const;
const slug=(s:string)=>s.toLowerCase().trim().replace(/\s+/g," ");
const text=(v:unknown):string=>{
  if(v===null||v===undefined)return "";
  if(v instanceof Date)return v.toISOString().slice(0,10);
  if(typeof v==="object"){
    if("result" in v)return text((v as {result:unknown}).result);
    if("text" in v)return text((v as {text:unknown}).text);
    if("richText" in v&&Array.isArray((v as {richText:unknown}).richText))
      return ((v as {richText:Array<{text?:string}>}).richText).map(x=>x.text??"").join("");
    return "";
  }
  return String(v).trim();
};
function money(v:unknown):number|null{
  const raw=text(v).replace(/[€£\s]/g,"");
  if(!raw)return null;
  if(!/^-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?$/.test(raw))return null;
  const n=Number(raw.replace(/,/g,""));
  return Number.isFinite(n)&&n>=0&&n<=1e12?n:null;
}
export function normalizeExcelDate(v:unknown):string|null{
  if(v instanceof Date&&!Number.isNaN(v.getTime()))return v.toISOString().slice(0,10);
  const x=text(v);
  if(!x)return null;
  if(/^\d{4}-\d{2}-\d{2}$/.test(x)){
    const d=new Date(x+"T00:00:00Z");
    return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===x?x:null;
  }
  const m=x.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
  if(m){
    const val=m[3]+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0");
    return normalizeExcelDate(val);
  }
  if(/^\d{5}(?:\.0+)?$/.test(x)&&Number(x)>20000&&Number(x)<90000){
    return new Date(Date.UTC(1899,11,30)+Number(x)*86400000).toISOString().slice(0,10);
  }
  return null;
}
function mappedHeader(headers:unknown[],kind:"holdings"|"performance"){
  const normalized=headers.map(v=>slug(text(v)));
  const find=(field:keyof typeof aliases)=>normalized.findIndex(h=>(aliases[field] as readonly string[]).includes(h));
  const map={
    provider:find("provider"),owner:find("owner"),policyNumber:find("policyNumber"),
    fundName:find("fundName"),value:find("value"),
    policyType:find("policyType"),startDate:find("startDate"),invested:find("invested"),
    withdrawn:find("withdrawn"),currentValue:find("currentValue")
  };
  if(kind==="holdings"&&map.fundName>=0&&map.value>=0)return map;
  if(kind==="performance"&&map.invested>=0&&map.currentValue>=0&&map.policyNumber>=0)return map;
  return null;
}
function c(row:unknown[],index:number):unknown{return index<0?undefined:row[index];}
function optionalText(row:unknown[],index:number):string{return text(c(row,index));}
function invalidNumber(warnings:string[],name:string,line:number,what:string){
  warnings.push(name+" row "+line+": invalid "+what+"; row omitted.");
}
const isTotal=(s:string)=>/^(?:grand\s+)?totals?$/i.test(s.trim());
export function parseHoldingsRows(rows:unknown[][],name="Holdings"):WorkbookReadResult{
  const warnings:string[]=[];
  const hIdx=rows.slice(0,12).findIndex(row=>mappedHeader(row,"holdings")!==null);
  if(hIdx<0)return {holdings:[],policies:[],warnings:[name+": no Fund Name / Value header found."],sheets:[]};
  const map=mappedHeader(rows[hIdx],"holdings")!;
  const holdings:V3Holding[]=[];
  for(let i=hIdx+1;i<rows.length;i++){
    const row=rows[i];
    const fundName=optionalText(row,map.fundName);
    const provider=optionalText(row,map.provider);
    if((!fundName&&!provider)||isTotal(fundName)||isTotal(provider))continue;
    if(!fundName){warnings.push(name+" row "+(i+1)+": missing fund name; row omitted.");continue;}
    const v=money(c(row,map.value));
    if(v===null){invalidNumber(warnings,name,i+1,"holding value");continue;}
    if(v===0)continue;
    const pn=optionalText(row,map.policyNumber);
    if(!pn||/^(?:tbc|n\/a|[-—])$/i.test(pn))warnings.push(name+" row "+(i+1)+": policy number needs confirmation.");
    holdings.push({id:"holding-"+(i+1),provider,owner:optionalText(row,map.owner),
      policyNumber:pn,fundName,value:v,mappedFundId:null});
  }
  return {holdings,policies:[],warnings,sheets:[name]};
}
export function parsePerformanceRows(rows:unknown[][],name="Performance"):WorkbookReadResult{
  const warnings:string[]=[];
  const hIdx=rows.slice(0,12).findIndex(row=>mappedHeader(row,"performance")!==null);
  if(hIdx<0)return {holdings:[],policies:[],warnings:[name+": no Policy Number / Total Invested / Current Value header found."],sheets:[]};
  const map=mappedHeader(rows[hIdx],"performance")!;
  const policies:V3Policy[]=[];
  for(let i=hIdx+1;i<rows.length;i++){
    const row=rows[i];
    const provider=optionalText(row,map.provider),policyNumber=optionalText(row,map.policyNumber);
    const policyType=optionalText(row,map.policyType);
    if((!provider&&!policyNumber&&!policyType)||isTotal(provider)||isTotal(policyNumber)||isTotal(policyType))continue;
    const invested=money(c(row,map.invested));
    const withdrawn=map.withdrawn<0?0:money(c(row,map.withdrawn));
    const currentValue=money(c(row,map.currentValue));
    if(invested===null||withdrawn===null||currentValue===null){
      invalidNumber(warnings,name,i+1,"invested/withdrawn/current value");continue;
    }
    const rawDate=c(row,map.startDate);
    const startDate=normalizeExcelDate(rawDate);
    if(text(rawDate)&&!startDate)warnings.push(name+" row "+(i+1)+": start date not recognised.");
    if(!policyNumber||/^(?:tbc|n\/a|[-—])$/i.test(policyNumber))
      warnings.push(name+" row "+(i+1)+": policy number needs confirmation.");
    policies.push({id:"policy-"+(i+1),provider,owner:optionalText(row,map.owner),
      policyNumber,policyType,startDate,invested,withdrawn,currentValue});
  }
  return {holdings:[],policies,warnings,sheets:[name]};
}
export function parseWorkbookSheets(sheets:Record<string,unknown[][]>):WorkbookReadResult{
  const names=Object.keys(sheets);
  const h=names.find(n=>slug(n)==="holdings");
  const p=names.find(n=>slug(n)==="performance");
  if(!h||!p)throw new Error("The Excel workbook must contain both Holdings and Performance sheets.");
  const a=parseHoldingsRows(sheets[h],h),b=parsePerformanceRows(sheets[p],p);
  if(!a.holdings.length||!b.policies.length)throw new Error("No usable holdings or performance rows found.");
  return {holdings:a.holdings,policies:b.policies,warnings:[...a.warnings,...b.warnings],sheets:[h,p]};
}
export const cash=(n:number)=>Math.round((n+Number.EPSILON)*100)/100;
export function policyKey(provider:string,policyNumber:string){
  return slug(provider)+"|"+slug(policyNumber);
}
export function portfolioAnalysis(data:Pick<V3Portfolio,"holdings"|"policies">){
  const holdingsTotal=cash(data.holdings.reduce((n,h)=>n+h.value,0));
  const portfolioValue=cash(data.policies.reduce((n,p)=>n+p.currentValue,0));
  const invested=cash(data.policies.reduce((n,p)=>n+p.invested,0));
  const withdrawn=cash(data.policies.reduce((n,p)=>n+p.withdrawn,0));
  const netInvested=cash(invested-withdrawn);
  const gain=cash(portfolioValue-netInvested);
  const valuesByPolicy=new Map<string,number>();
  for(const h of data.holdings){
    const key=policyKey(h.provider,h.policyNumber);
    valuesByPolicy.set(key,cash((valuesByPolicy.get(key)??0)+h.value));
  }
  const policyRows=data.policies.map(p=>{
    const key=policyKey(p.provider,p.policyNumber);
    const holdingValue=valuesByPolicy.get(key)??null;
    const difference=holdingValue===null?null:cash(holdingValue-p.currentValue);
    return {...p,holdingValue,difference,gain:cash(p.currentValue-p.invested+p.withdrawn)};
  });
  const conflicts=policyRows.filter(p=>p.difference!==null&&Math.abs(p.difference)>.02);
  const covered=new Set(data.policies.map(p=>policyKey(p.provider,p.policyNumber)));
  const orphanHoldings=data.holdings.filter(h=>!covered.has(policyKey(h.provider,h.policyNumber)));
  return {holdingsTotal,portfolioValue,invested,withdrawn,netInvested,gain,
    difference:cash(holdingsTotal-portfolioValue),policyRows,conflicts,orphanHoldings};
}
export function canClaimDietzFromSummary():false{return false;}
