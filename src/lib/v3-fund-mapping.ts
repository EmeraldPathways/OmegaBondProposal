import type {V3Holding} from "@/lib/v3-portfolio";
import type {FundEntry} from "@/lib/v3-fund-profiles";

export type HoldingMappingStatus="unmapped"|"mapped-unprofiled"|"ready"|"missing-from-library";
export type MatchKind="exact"|"alias"|"suggested"|"ambiguous"|"none";
export type FundCandidate={fundId:string;fundName:string;score:number};
export type FundProposal={kind:MatchKind;fundId:string|null;reason:string;suggestions:FundCandidate[]};
type Item=Pick<V3Holding,"id"|"provider"|"fundName"|"mappedFundId">;

const normal=(s:string)=>s.toLowerCase().replace(/&/g," and ").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim().replace(/\s+/g," ");
const normalizedProvider=(s:string)=>normal(s).replace(/^standard life ireland$/,"standard life");
function trimShareCode(name:string){
  // Workbook codes such as S9(AE67), S12(14T), (TASA) and (QEAA) are not fund identities.
  // Strip only known Zurich code suffixes, never descriptive classes such as (USD)/(Hedged) or .D.
  return name.trim()
    .replace(/\s+s(?:eries\s*)?(?:9|12)\s*\(\s*[a-z0-9]{2,6}\s*\)\s*$/i,"")
    .replace(/\s*\(\s*(?:QEAA|P4AA|PPAA|TASA|TASG)\s*\)\s*$/i,"")
    .trim();
}
function canonical(name:string,provider:string){
  let x=trimShareCode(name);
  // One explicit Aviva fixed-term suffix from the uploaded HTML's matching table.
  // Never strip .D for unrelated products or currencies.
  if(normalizedProvider(provider)==="aviva"&&/^aviva\s+5\s+year\s*&\s*6\s+month\s+fixed\.d$/i.test(x))
    x=x.replace(/\.d$/i,"");
  // The original HTML includes a client-entered, health-care-specific Stocktrade
  // profile. The profile remains visibly labelled Client-Input for adviser review.
  if(normalizedProvider(provider)==="standard life"&&/^stocktrade\s*\(client health care\)$/i.test(x))
    x="Stocktrade";
  // Strip only the matching provider's prefix (not a different provider's name).
  const p=normalizedProvider(provider);
  const words=normal(x);
  if(p&&words.startsWith(p+" "))x=words.slice(p.length+1);else x=words;
  x=x.replace(/\bcantor (?:fitzgerald|fitz)\b/g,"cantor fitzgerald")
    .replace(/\bmaf\b/g,"multi asset")
    .replace(/\bprufund\b/g,"pru")
    .replace(/\bsmaller companies\b/g,"small companies")
    .replace(/\babsolute ret bond\b/g,"absolute return bond")
    .replace(/\btoptech\b/g,"top tech")
    .replace(/\band\b/g,"and")
    .replace(/\bi funds\b/g,"ifunds")
    .replace(/\bfunds\b/g,"fund")
    .replace(/\bfund\b$/,"")
    .replace(/\s+/g," ").trim();
  return x;
}
// Exact product aliases supplied by adviser workbook nomenclature.
// No blanket removal of "alpha", "growth", numeric risk bands or share classes.
const acceptedAliases:Record<string,Record<string,string>>={
 "aviva":{
   "concept k":"concept k series 1",
   "cantor fitzgerald multi asset 50 series 1":"cantor fitzgerald multi asset 50",
   "cantor fitzgerald multi asset 70 series 1":"cantor fitzgerald multi asset 70",
   "cantor fitzgerald multi asset 50":"cantor fitzgerald multi asset 50",
   "cantor fitzgerald multi asset 70":"cantor fitzgerald multi asset 70"
 },
 "zurich":{
   "performance pension and invest":"performance"
 }
};
function identity(name:string,provider:string){
  const k=canonical(name,provider);
  return acceptedAliases[normalizedProvider(provider)]?.[k]??k;
}
function dice(a:string,b:string){
  const grams=(x:string)=>{const arr:string[]=[];for(let i=0;i<x.length-1;i++)arr.push(x.slice(i,i+2));return arr;};
  if(a===b)return 1;
  if(a.length<2||b.length<2)return 0;
  const aa=grams(a),bb=grams(b);
  let common=0;
  for(const g of aa){const i=bb.indexOf(g);if(i>=0){common++;bb.splice(i,1);}}
  return 2*common/(aa.length+grams(b).length);
}
function similarity(a:string,b:string){
  if(!a||!b)return 0;
  const at=new Set(a.split(" ")),bt=new Set(b.split(" "));
  const intersection=[...at].filter(x=>bt.has(x)).length;
  const union=new Set([...at,...bt]).size;
  return .62*intersection/union+.38*dice(a,b);
}
export function proposeFundMatch(holding:Pick<V3Holding,"provider"|"fundName">,funds:readonly FundEntry[]):FundProposal{
  const provider=normalizedProvider(holding.provider);
  const sameProvider=funds.filter(f=>normalizedProvider(f.provider)===provider);
  const key=identity(holding.fundName,holding.provider);
  if(!key||!sameProvider.length)return {kind:"none",fundId:null,reason:"No funds from this provider are in the library.",suggestions:[]};
  const match=sameProvider.filter(f=>identity(f.name,f.provider)===key);
  if(match.length===1){
    const target=match[0];
    const raw=normal(holding.fundName)===normal(target.name);
    const kind:MatchKind=raw?"exact":"alias";
    return {kind,fundId:target.id,
      reason:raw?"Exact fund name and provider":"Recognised naming variation: provider prefix, workbook code or reviewed fund alias",
      suggestions:[]};
  }
  if(match.length>1)return {kind:"ambiguous",fundId:null,reason:"Multiple library entries share this name. Select manually.",
    suggestions:match.slice(0,5).map(f=>({fundId:f.id,fundName:f.name,score:1}))};
  const candidates=sameProvider.map(f=>({fundId:f.id,fundName:f.name,
    score:similarity(key,identity(f.name,f.provider))}))
    .filter(x=>x.score>=.40).sort((a,b)=>b.score-a.score).slice(0,3);
  return candidates.length
    ?{kind:"suggested",fundId:null,reason:"Similar names require adviser confirmation.",suggestions:candidates}
    :{kind:"none",fundId:null,reason:"No reliable library match.",suggestions:[]};
}
export function autoMatchUnmapped(holdings:readonly V3Holding[],funds:readonly FundEntry[]){
  let applied=0;
  const next=holdings.map(h=>{
    // Preserve all manual decisions and never overwrite an already selected ID.
    if(h.mappedFundId)return h;
    const match=proposeFundMatch(h,funds);
    if(match.fundId&&(match.kind==="exact"||match.kind==="alias")){
      applied++;
      return {...h,mappedFundId:match.fundId};
    }
    return h;
  });
  return {holdings:next,applied};
}
export function preserveImportedMappings(oldHoldings:readonly V3Holding[],newHoldings:readonly V3Holding[],funds:readonly FundEntry[]){
  const buckets=new Map<string,(string|null)[]>();
  const rowKey=(h:V3Holding)=>[normalizedProvider(h.provider),normal(h.policyNumber),normal(h.fundName)].join("|");
  for(const h of oldHoldings){const k=rowKey(h);buckets.set(k,[...(buckets.get(k)??[]),h.mappedFundId]);}
  const restored=newHoldings.map(h=>{
    const candidates=buckets.get(rowKey(h))??[];
    const chosen=candidates.shift()??null;
    const valid=chosen&&funds.some(f=>f.id===chosen&&normalizedProvider(f.provider)===normalizedProvider(h.provider));
    return {...h,mappedFundId:valid?chosen:null};
  });
  return autoMatchUnmapped(restored,funds);
}
export function holdingMappingStatus(
  holding:Pick<V3Holding,"mappedFundId">,
  funds:readonly FundEntry[]
):HoldingMappingStatus {
  if(!holding.mappedFundId)return "unmapped";
  const match=funds.find(f=>f.id===holding.mappedFundId);
  if(!match)return "missing-from-library";
  return match.profile?"ready":"mapped-unprofiled";
}
/** Show only holdings that still need an approved library match.
 * A mapped fund with no allocation profile is matched, not unmatched;
 * an ID that is no longer in the library must be reviewed again.
 */
export function requiresHoldingMatch(
  holding:Pick<V3Holding,"mappedFundId">,
  funds:readonly FundEntry[]
):boolean {
  const status=holdingMappingStatus(holding,funds);
  return status==="unmapped"||status==="missing-from-library";
}
export function assignHoldingFund(
  holdings:readonly V3Holding[],holdingId:string,fundId:string|null,
  funds:readonly FundEntry[]
):V3Holding[] {
  const match=fundId?funds.find(f=>f.id===fundId):undefined;
  if(fundId&&!match)throw new Error("The selected fund is no longer available. Reload the library.");
  if(!holdings.some(h=>h.id===holdingId))throw new Error("The selected holding no longer exists.");
  return holdings.map(h=>{
    if(h.id!==holdingId)return h;
    if(match&&normalizedProvider(h.provider)!==normalizedProvider(match.provider))
      throw new Error("Fund provider does not match the client holding provider.");
    return {...h,mappedFundId:fundId||null};
  });
}
