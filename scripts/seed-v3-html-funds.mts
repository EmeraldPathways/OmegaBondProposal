/**
 * V2-only additive HTML fund profile import.
 * Dry run: node --import tsx scripts/seed-v3-html-funds.mts
 * Apply:   VERCEL_PROJECT_ID=<V2 project> V2_NEON_NEW_URL=<V2-only URI> node --import tsx scripts/seed-v3-html-funds.mts --apply
 *
 * Never run automatically during build; customer-edited profiles are authoritative.
 */
import {neon} from "@neondatabase/serverless";
import {htmlSeedEntries} from "../src/lib/v3-html-fund-seed";
import {verifiedV2NeonUrl,V2_VERCEL_PROJECT_ID} from "../src/lib/server/v2-neon-config";

const entries=htmlSeedEntries();
if(!process.argv.includes("--apply")){
 console.log("Dry run:",entries.length,"HTML profiles,",entries.filter(x=>x.isCustom).length,
  "custom profiles, all percentage totals validated. No database changes.");
 process.exit(0);
}
if(process.env.VERCEL_PROJECT_ID!==V2_VERCEL_PROJECT_ID)
 throw Error("Refusing to seed: V2 deployment project identity is not set.");
const sql=neon(verifiedV2NeonUrl());
let inserted=0,skipped=0;
for(const item of entries){
 const rows=await sql.query(
  "INSERT INTO public.v3_fund_profiles (fund_id,provider,fund_name,payload,is_custom) VALUES ($1,$2,$3,$4::jsonb,$5) ON CONFLICT(fund_id) DO NOTHING RETURNING fund_id",
  [item.fundId,item.provider,item.name,JSON.stringify(item.profile),item.isCustom]
 );
 if(rows.length)inserted++;else skipped++;
}
console.log("Imported",inserted,"HTML fund profiles; skipped",skipped,
 "existing adviser-edited rows. V1 and historical client reports are untouched.");
