import {randomUUID} from "node:crypto";
import {renderToBuffer} from "@react-pdf/renderer";
import {NextResponse} from "next/server";
import {z} from "zod";
import {auth,ADMIN_EMAIL,isLoginConfigured} from "@/auth";
import {getNeonSql} from "@/lib/server/neon";
import {v2DatabaseGuard} from "@/lib/v2-investment-schema";
import {v3PortfolioSchema} from "@/lib/v3-portfolio";
import {listV3FundEntries} from "@/lib/server/v3-fund-library";
import V3PerformancePdf from "@/lib/pdf/v3-performance-report";
import {reportFilename} from "@/lib/v3-report-formats";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const error=(message:string,status=400)=>NextResponse.json({error:message},{status,headers});
async function permitted(){return isLoginConfigured()&&(await auth())?.user?.email?.toLowerCase()===ADMIN_EMAIL;}
const uuid=z.string().uuid();
const inputSchema=z.object({portfolioId:uuid,reportMode:z.enum(["performance","combined","sector_policy","region_top10","dossier"]).optional()});

export async function GET(request:Request){
 if(!await permitted())return error("Unauthorised",401);
 if(!v2DatabaseGuard())return error("Separate V2 database unavailable",503);
 const raw=new URL(request.url).searchParams.get("portfolioId");
 const id=uuid.safeParse(raw);
 if(!id.success)return error("Choose a saved client portfolio.",422);
 try{
  const sql=getNeonSql();
  const rows=await sql.query([
   "SELECT id::text,portfolio_id::text AS portfolio_id,client_name,report_type,filename,",
   "valuation_date::text AS valuation_date,created_at::text AS created_at",
   "FROM public.v3_report_snapshots WHERE portfolio_id=$1::uuid",
   "ORDER BY created_at DESC LIMIT 100"
  ].join(" "),[id.data]);
  return NextResponse.json({reports:rows.map(r=>({
   id:String(r.id),portfolioId:String(r.portfolio_id),clientName:String(r.client_name),
   reportType:String(r.report_type),filename:String(r.filename),
   valuationDate:String(r.valuation_date).slice(0,10),createdAt:String(r.created_at)
  }))},{headers});
 }catch{return error("Could not retrieve saved reports.",500);}
}
export async function POST(request:Request){
 if(!await permitted())return error("Unauthorised",401);
 if(!v2DatabaseGuard())return error("Separate V2 database unavailable",503);
 if(request.headers.get("origin")!==new URL(request.url).origin)return error("Invalid request origin.",403);
 if(Number(request.headers.get("content-length")||0)>10_000)return error("Request is too large.",413);
 let input:z.infer<typeof inputSchema>;
 try{const body=await request.text();if(body.length>10_000)return error("Request is too large.",413);
  input=inputSchema.parse(JSON.parse(body));
 }catch{return error("Select a saved client portfolio and report format.",422);}
 try{
  const sql=getNeonSql();
  const saved=await sql.query("SELECT payload FROM public.v3_portfolio_imports WHERE id=$1::uuid LIMIT 1",[input.portfolioId]);
  if(!saved.length)return error("Save the client portfolio before saving a report.",404);
  const portfolio=v3PortfolioSchema.parse({...saved[0].payload as object,reportMode:input.reportMode??(saved[0].payload as {reportMode?:string}).reportMode??"dossier"});
  if(!portfolio.clientName||!portfolio.holdings.length||!portfolio.policies.length)return error("Client portfolio is incomplete.",422);
  const funds=await listV3FundEntries();
  const pdf=await renderToBuffer(V3PerformancePdf({portfolio,funds}));
  if(pdf.byteLength<1000||pdf.byteLength>2_000_000||pdf.subarray(0,5).toString("ascii")!=="%PDF-")
   return error("The PDF could not be saved because its output is invalid or too large.",422);
  const id=randomUUID();
  const filename=reportFilename(portfolio.reportMode,portfolio.valuationDate);
  await sql.query([
   "INSERT INTO public.v3_report_snapshots",
   "(id,portfolio_id,client_name,report_type,source_filename,valuation_date,filename,payload,profile_snapshot,pdf_bytes)",
   "VALUES ($1::uuid,$2::uuid,$3,$4,$5,$6::date,$7,$8::jsonb,$9::jsonb,decode($10,'base64'))"
  ].join(" "),[id,input.portfolioId,portfolio.clientName,portfolio.reportMode??"dossier",portfolio.sourceFilename,
   portfolio.valuationDate,filename,JSON.stringify(portfolio),JSON.stringify(funds.filter(f=>f.profile)),pdf.toString("base64")]);
  return NextResponse.json({report:{id,portfolioId:input.portfolioId,clientName:portfolio.clientName,
   reportType:portfolio.reportMode??"dossier",filename,valuationDate:portfolio.valuationDate,createdAt:new Date().toISOString(),
   url:"/api/v3/reports/"+id}},{status:201,headers});
 }catch{
  console.error("[omega-v3-reports] Could not create immutable saved report.");
  return error("Could not save this report. Verify the client portfolio and fund profiles.",500);
 }
}
