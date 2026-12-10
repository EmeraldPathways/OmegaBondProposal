/**
 * Omega V2: source-evidenced allocation backfill for all active funds.
 *
 * Dry run: node --import tsx scripts/backfill-v3-source-allocations.mjs
 * Apply:   VERCEL_PROJECT_ID=<V2 project> V2_NEON_NEW_URL=<V2-only URI> node --import tsx scripts/backfill-v3-source-allocations.mjs --apply
 *
 * Does not invent category weights. Missing disclosures are explicit Unclassified.
 * Does not overwrite adviser-edited or previously imported fund profiles.
 * Does not run during Vercel builds.
 */
import {neon} from "@neondatabase/serverless";
import {verifiedV2NeonUrl,V2_VERCEL_PROJECT_ID} from "../src/lib/server/v2-neon-config";
import {parseOmegaSourceAllocation} from "./v3-source-allocation.mjs";

const normal=s=>String(s||"").toLowerCase().replace(/\.pdf$/i,"").replace(/&/g,"and").replace(/[’'.,\-()]/g," ").replace(/\b(series|ser|fund)\b/g,"").replace(/\s+/g," ").trim();
if(process.env.VERCEL_PROJECT_ID!==V2_VERCEL_PROJECT_ID)
 throw Error("Refusing to query: this script is restricted to the isolated Omega V2 Vercel project.");
const sql=neon(verifiedV2NeonUrl());
const active=await sql.query([
 "SELECT a.fund_id,a.provider,a.name,p.fund_id AS existing",
 "FROM public.fund_active_names a LEFT JOIN public.v3_fund_profiles p ON a.fund_id=p.fund_id",
 "ORDER BY a.provider,a.name"
].join(" "));
const sheets=await sql.query([
 "SELECT i.filename,f.data->>'sourceText' AS text,",
 "f.data->>'riskRating' AS risk,f.data->>'asOf' AS asof",
 "FROM public.fund_source_factsheets f JOIN public.imports i ON i.id=f.import_id",
 "WHERE f.status='parsed'"
].join(" "));
if(active.length!==107||sheets.length!==107)
 throw Error("Expected exactly 107 active funds and 107 parsed fact sheets; nothing modified.");
const planned=[];
for(const fund of active){
 const matches=sheets.filter(sheet=>normal(sheet.filename)===normal(fund.name));
 if(matches.length!==1)throw Error("Ambiguous factsheet identity: "+fund.name);
 if(fund.existing)continue;
 const profile=parseOmegaSourceAllocation(fund,matches[0]).profile;
 const keys=["Equity_Pct","Bonds_Pct","Property_Pct","Alts_Pct","Cash_Pct","Unclassified_Pct"];
 const total=keys.reduce((s,k)=>s+Number(profile[k]??0),0);
 if(!Number.isFinite(total)||Math.abs(total-100)>.15)
   throw Error("Allocation coverage does not reconcile to 100%: "+fund.name+" "+total);
 if(keys.some(k=>profile[k]<0||profile[k]>100))
   throw Error("Invalid negative/over-100 allocation: "+fund.name);
 planned.push({fund,profile});
}
const byProvider=Object.fromEntries(["Aviva","New Ireland","Standard Life","Zurich"].map(p=>{
 const rows=planned.filter(v=>v.fund.provider===p);
 return[p,{newProfiles:rows.length,classified:rows.filter(v=>v.profile.Unclassified_Pct<=.35).length,
  partial:rows.filter(v=>v.profile.Unclassified_Pct>.35&&v.profile.Unclassified_Pct<100).length,
  unclassified:rows.filter(v=>v.profile.Unclassified_Pct===100).length}];
}));
console.log("Prepared",planned.length,"new source-linked allocation profiles.",JSON.stringify(byProvider));
if(!process.argv.includes("--apply")){console.log("DRY RUN ONLY: no database changes.");process.exit(0);}
let inserted=0,skipped=0;
for(const {fund,profile} of planned){
 const result=await sql.query([
  "INSERT INTO public.v3_fund_profiles(fund_id,provider,fund_name,payload,is_custom)",
  "SELECT $1,$2,$3,$4::jsonb,false WHERE EXISTS",
  "(SELECT 1 FROM public.fund_active_names WHERE fund_id=$1)",
  "ON CONFLICT (fund_id) DO NOTHING RETURNING fund_id"
 ].join(" "),[fund.fund_id,fund.provider,fund.name,JSON.stringify(profile)]);
 if(result.length)inserted++;else skipped++;
}
console.log("Inserted",inserted,"profiles; skipped",skipped,"concurrently edited or removed. Existing 22 preserved.");
