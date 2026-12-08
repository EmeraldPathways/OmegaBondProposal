import {randomUUID} from "node:crypto";
import {NextResponse} from "next/server";
import {auth,ADMIN_EMAIL,isLoginConfigured} from "@/auth";
import {getNeonSql} from "@/lib/server/neon";
import {v2DatabaseGuard} from "@/lib/v2-investment-schema";
import {v3PortfolioSchema} from "@/lib/v3-portfolio";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const error=(message:string,status=400)=>NextResponse.json({error:message},{status,headers});
async function permitted(){return isLoginConfigured()&&(await auth())?.user?.email?.toLowerCase()===ADMIN_EMAIL;}

export async function GET(){
  if(!await permitted())return error("Unauthorised.",401);
  if(!v2DatabaseGuard())return error("Separate V2 database connection unavailable.",503);
  try{
    const sql=getNeonSql();
    const rows=await sql.query("SELECT id::text,version,payload,updated_at::text AS updated_at FROM public.v3_portfolio_imports ORDER BY updated_at DESC LIMIT 100");
    return NextResponse.json({records:rows.map(r=>({...r.payload as object,id:String(r.id),version:Number(r.version),updatedAt:String(r.updated_at)}))},{headers});
  }catch{return error("Could not retrieve saved client portfolios.",500);}
}
export async function POST(request:Request){
  if(!await permitted())return error("Unauthorised.",401);
  if(!v2DatabaseGuard())return error("Separate V2 database connection unavailable.",503);
  if(request.headers.get("origin")!==new URL(request.url).origin)return error("Invalid request origin.",403);
  if(Number(request.headers.get("content-length")||0)>750_000)return error("Portfolio exceeds the storage limit.",413);
  let data;
  try{
    const raw=await request.text();
    if(raw.length>750_000)return error("Portfolio exceeds the storage limit.",413);
    data=v3PortfolioSchema.parse(JSON.parse(raw));
  }catch{return error("Invalid portfolio, holdings or policy figures.",422);}
  if(!data.clientName.trim()||!data.holdings.length||!data.policies.length)
    return error("Client name and both workbook sections are required.",422);
  const {id,version,...payload}=data;
  try{
    const sql=getNeonSql();
    let rows;
    if(id){
      if(!version)return error("Record version required when updating.",409);
      rows=await sql.query(
        "UPDATE public.v3_portfolio_imports SET client_name=$1,payload=$2::jsonb,version=version+1,updated_at=now() WHERE id=$3::uuid AND version=$4 RETURNING id::text,version,updated_at::text",
        [data.clientName,JSON.stringify(payload),id,version]
      );
      if(!rows.length)return error("The portfolio changed after you opened it. Reload before saving.",409);
    }else{
      rows=await sql.query(
        "INSERT INTO public.v3_portfolio_imports(id,client_name,payload) VALUES ($1::uuid,$2,$3::jsonb) RETURNING id::text,version,updated_at::text",
        [randomUUID(),data.clientName,JSON.stringify(payload)]
      );
    }
    const row=rows[0];
    return NextResponse.json({record:{...payload,id:String(row.id),version:Number(row.version),updatedAt:String(row.updated_at)}},{headers});
  }catch{return error("Could not save the client portfolio to V2.",500);}
}
