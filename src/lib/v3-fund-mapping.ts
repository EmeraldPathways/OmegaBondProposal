import type {V3Holding} from "@/lib/v3-portfolio";
import type {FundEntry} from "@/lib/v3-fund-profiles";

export type HoldingMappingStatus="unmapped"|"mapped-unprofiled"|"ready"|"missing-from-library";

export function holdingMappingStatus(
  holding:Pick<V3Holding,"mappedFundId">,
  funds:readonly FundEntry[]
):HoldingMappingStatus {
  if(!holding.mappedFundId)return "unmapped";
  const match=funds.find(f=>f.id===holding.mappedFundId);
  if(!match)return "missing-from-library";
  return match.profile?"ready":"mapped-unprofiled";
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
    if(match&&h.provider.trim().toLowerCase()!==match.provider.trim().toLowerCase())
      throw new Error("Fund provider does not match the client holding provider.");
    return {...h,mappedFundId:fundId||null};
  });
}
