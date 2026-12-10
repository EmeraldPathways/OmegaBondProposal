import {randomUUID} from "node:crypto";
import {NextResponse} from "next/server";
import {auth,ADMIN_EMAIL,isLoginConfigured} from "@/auth";
import {getNeonSql} from "@/lib/server/neon";
import {v2DatabaseGuard} from "@/lib/v2-investment-schema";
import {fundProfileSchema,profileValidationErrors} from "@/lib/v3-fund-profiles";
import {listV3FundEntries} from "@/lib/server/v3-fund-library";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const error=(message:string,status=400)=>NextResponse.json({error:message},{status,headers});
async function permitted(){return isLoginConfigured()&&(await auth())?.user?.email?.toLowerCase()===ADMIN_EMAIL;}

export async function GET(){
  if(!await permitted())return error("Unauthorised",401);
  if(!v2DatabaseGuard())return error("Separate V2 database unavailable",503);
  try{
    return NextResponse.json({funds:await listV3FundEntries()},{headers});
  }catch{
    console.error("[v3-funds] Failed reading active Omega library.");
    return error("Could not load the fund library.",500);
  }
}
export async function POST(request:Request){
  if(!await permitted())return error("Unauthorised",401);
  if(!v2DatabaseGuard())return error("Separate V2 database unavailable",503);
  if(request.headers.get("origin")!==new URL(request.url).origin)return error("Invalid request origin.",403);
  if(Number(request.headers.get("content-length")||0)>35_000)return error("Fund profile is too large.",413);
  let profile;
  try{
    const body=await request.text();
    if(body.length>35_000)return error("Fund profile is too large.",413);
    profile=fundProfileSchema.parse(JSON.parse(body));
  }catch{return error("Enter valid fund details and percentages.",422);}
  const {id,version,...data}=profile;
  const issues=profileValidationErrors(data);
  if(issues.length)return error(issues.join(" ")+" Use Unclassified for undisclosed assets and Unsplit for undisclosed equity regions.",422);
  try{
    const sql=getNeonSql();
    if(id){
      const active=await sql.query("SELECT provider,name FROM public.fund_active_names WHERE fund_id=$1 LIMIT 1",[id]);
      if(active.length&&(active[0].provider!==data.Provider||active[0].name!==data.Fund_Name))
        return error("The provider and registered fund name cannot be changed for an active fund.",422);
    }
    const payload=JSON.stringify(data);
    let rows;
    if(id&&version){
      rows=await sql.query([
        "UPDATE public.v3_fund_profiles SET provider=$1,fund_name=$2,payload=$3::jsonb,",
        "version=version+1,updated_at=now() WHERE fund_id=$4 AND version=$5",
        "RETURNING fund_id AS id,version,is_custom AS custom"
      ].join(" "),[data.Provider,data.Fund_Name,payload,id,version]);
      if(!rows.length)return error("This fund was changed after you opened it. Reload before saving.",409);
    }else if(id){
      const active=await sql.query("SELECT 1 FROM public.fund_active_names WHERE fund_id=$1 LIMIT 1",[id]);
      if(!active.length)return error("This fund is not present in the active fund library.",404);
      rows=await sql.query([
        "INSERT INTO public.v3_fund_profiles(fund_id,provider,fund_name,payload,is_custom)",
        "VALUES ($1,$2,$3,$4::jsonb,false) ON CONFLICT(fund_id) DO NOTHING",
        "RETURNING fund_id AS id,version,is_custom AS custom"
      ].join(" "),[id,data.Provider,data.Fund_Name,payload]);
      if(!rows.length)return error("This fund was edited elsewhere. Reload before saving.",409);
    }else{
      const duplicate=await sql.query(
        "SELECT 1 FROM public.fund_active_names WHERE lower(provider)=lower($1) AND lower(name)=lower($2) LIMIT 1",
        [data.Provider,data.Fund_Name]
      );
      if(duplicate.length)return error("This fund already exists in the Omega library. Select it to edit.",409);
      const newId="custom-"+randomUUID();
      rows=await sql.query([
        "INSERT INTO public.v3_fund_profiles(fund_id,provider,fund_name,payload,is_custom)",
        "VALUES ($1,$2,$3,$4::jsonb,true)",
        "RETURNING fund_id AS id,version,is_custom AS custom"
      ].join(" "),[newId,data.Provider,data.Fund_Name,payload]);
    }
    const row=rows[0];
    return NextResponse.json({fund:{
      id:String(row.id),provider:data.Provider,name:data.Fund_Name,
      profile:{...data,id:String(row.id),version:Number(row.version)},
      version:Number(row.version),custom:Boolean(row.custom)
    }},{headers});
  }catch{
    // Do not leak database details in the response.
    return error("Could not save this fund. Check for duplicate names, then retry.",409);
  }
}
