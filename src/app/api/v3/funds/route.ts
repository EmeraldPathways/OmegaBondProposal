import {NextResponse} from "next/server";
import {auth,ADMIN_EMAIL,isLoginConfigured} from "@/auth";
import {getNeonSql} from "@/lib/server/neon";
import {v2DatabaseGuard} from "@/lib/v2-investment-schema";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
export async function GET(){
  if(!isLoginConfigured()||(await auth())?.user?.email?.toLowerCase()!==ADMIN_EMAIL)
    return NextResponse.json({error:"Unauthorised"},{status:401,headers});
  if(!v2DatabaseGuard())return NextResponse.json({error:"Separate V2 database unavailable"},{status:503,headers});
  try{
    const sql=getNeonSql();
    const rows=await sql.query("SELECT fund_id AS id,provider,name FROM public.fund_active_names ORDER BY sort_order,provider,name");
    return NextResponse.json({funds:rows.map(r=>({id:String(r.id),provider:String(r.provider),name:String(r.name)}))},{headers});
  }catch{return NextResponse.json({error:"Could not load active Omega funds"},{status:500,headers});}
}
