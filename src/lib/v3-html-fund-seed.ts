import rawProfiles from "@/data/omega-html-fund-profiles.json";
import destinations from "@/data/omega-html-profile-mappings.json";
import {ASSET,fundProfileSchema,sumProfile,type FundProfile} from "@/lib/v3-fund-profiles";

/**
 * Original user-authored Omega_App_Clean(1).html DEFAULT_FUNDS source data.
 * Mapping retains approved-fund IDs where available, and assigns deterministic
 * custom IDs to genuinely new fund profiles. Never update adviser-edited rows.
 */
export type HtmlSeedEntry={
 fundId:string;provider:string;name:string;sourceName:string;
 profile:FundProfile;isCustom:boolean;
};
export function htmlSeedEntries():HtmlSeedEntry[]{
 if(rawProfiles.length!==29||destinations.length!==29)throw Error("The 29 HTML source profiles are incomplete.");
 const result:HtmlSeedEntry[]=[];
 const used=new Set<string>();
 for(const record of rawProfiles){
  const mapping=destinations.filter(item=>item.source_provider===record.Provider&&item.source_name===record.Fund_Name);
  if(mapping.length!==1)throw Error("HTML source mapping is ambiguous for "+record.Fund_Name);
  const item=mapping[0];
  if(used.has(item.fund_id))throw Error("Duplicate target fund ID "+item.fund_id);
  used.add(item.fund_id);
  const profile=fundProfileSchema.parse({...record,Fund_Name:item.library_name});
  if(Math.abs(sumProfile(profile,ASSET)-100)>.2)
   throw Error(item.library_name+": Asset mix does not reconcile to 100%.");
  result.push({fundId:item.fund_id,provider:item.source_provider,name:item.library_name,
   sourceName:item.source_name,profile,isCustom:item.is_custom});
 }
 return result;
}
