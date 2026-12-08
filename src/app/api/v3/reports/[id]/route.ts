import {z} from "zod";
import {auth,ADMIN_EMAIL,isLoginConfigured} from "@/auth";
import {getNeonSql} from "@/lib/server/neon";
import {v2DatabaseGuard} from "@/lib/v2-investment-schema";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
const base={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const error=(message:string,status=400)=>Response.json({error:message},{status,headers:base});
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 if(!isLoginConfigured()||(await auth())?.user?.email?.toLowerCase()!==ADMIN_EMAIL)return error("Unauthorised.",401);
 if(!v2DatabaseGuard())return error("Separate V2 database unavailable.",503);
 const id=z.string().uuid().safeParse((await params).id);
 if(!id.success)return error("Invalid saved report identifier.",422);
 try{
  const sql=getNeonSql();
  const rows=await sql.query([
   "SELECT filename,encode(pdf_bytes,'base64') AS pdf FROM public.v3_report_snapshots",
   "WHERE id=$1::uuid LIMIT 1"
  ].join(" "),[id.data]);
  if(!rows.length)return error("Saved report not found.",404);
  const buffer=Buffer.from(String(rows[0].pdf),"base64");
  if(buffer.subarray(0,5).toString("ascii")!=="%PDF-")return error("Saved report data is invalid.",500);
  const name=String(rows[0].filename??"Omega-Saved-Report.pdf").replace(/[^a-zA-Z0-9._-]/g,"_").slice(0,180);
  return new Response(new Uint8Array(buffer),{status:200,headers:{
   ...base,"Content-Type":"application/pdf",
   "Content-Disposition":'inline; filename="'+name+'"',
   "Content-Length":String(buffer.byteLength)
  }});
 }catch{return error("Could not retrieve the saved PDF.",500);}
}
