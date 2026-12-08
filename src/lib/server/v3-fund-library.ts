import "server-only";
import {getNeonSql} from "@/lib/server/neon";
import type {FundEntry} from "@/lib/v3-fund-profiles";

/** Returns active Omega funds plus custom funds, with V3 look-through overrides. */
export async function listV3FundEntries():Promise<FundEntry[]>{
 const sql=getNeonSql();
 const rows=await sql.query([
  "SELECT a.fund_id AS id,COALESCE(p.provider,a.provider) AS provider,",
  "COALESCE(p.fund_name,a.name) AS name,p.payload AS profile,p.version,",
  "COALESCE(p.is_custom,false) AS custom",
  "FROM public.fund_active_names a LEFT JOIN public.v3_fund_profiles p ON p.fund_id=a.fund_id",
  "UNION ALL",
  "SELECT p.fund_id AS id,p.provider,p.fund_name,p.payload,p.version,p.is_custom AS custom",
  "FROM public.v3_fund_profiles p WHERE p.is_custom AND NOT EXISTS",
  "(SELECT 1 FROM public.fund_active_names a WHERE a.fund_id=p.fund_id)",
  "ORDER BY provider,name"
 ].join(" "));
 return rows.map(r=>({
  id:String(r.id),provider:String(r.provider),name:String(r.name),
  profile:r.profile??null,version:r.version==null?null:Number(r.version),custom:Boolean(r.custom)
 })) as FundEntry[];
}
