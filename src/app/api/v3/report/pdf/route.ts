import {renderToBuffer} from "@react-pdf/renderer";
import {auth,ADMIN_EMAIL,isLoginConfigured} from "@/auth";
import {v3PortfolioSchema} from "@/lib/v3-portfolio";
import V3PerformancePdf from "@/lib/pdf/v3-performance-report";
import {reportFilename} from "@/lib/v3-report-formats";
import {listV3FundEntries} from "@/lib/server/v3-fund-library";
import {v2DatabaseGuard} from "@/lib/v2-investment-schema";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const error=(message:string,status=400)=>Response.json({error:message},{status,headers});
export async function POST(request:Request){
  if(!isLoginConfigured()||(await auth())?.user?.email?.toLowerCase()!==ADMIN_EMAIL)
    return error("Unauthorised.",401);
  if(request.headers.get("origin")!==new URL(request.url).origin)return error("Invalid request origin.",403);
  if(Number(request.headers.get("content-length")||0)>750_000)return error("Report exceeds the size limit.",413);
  let portfolio;
  try{
    const body=await request.text();
    if(body.length>750_000)return error("Report exceeds the size limit.",413);
    portfolio=v3PortfolioSchema.parse(JSON.parse(body));
  }catch{return error("Enter valid client, holding and policy figures.",422);}
  if(!v2DatabaseGuard())return error("Separate V2 database unavailable.",503);
  if(!portfolio.clientName||!portfolio.holdings.length||!portfolio.policies.length)
    return error("Client details and both workbook tabs are required.",422);
  try{
    const funds=await listV3FundEntries();
    const result=await renderToBuffer(V3PerformancePdf({portfolio,funds}));
    return new Response(new Uint8Array(result),{status:200,headers:{
      ...headers,"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="'+reportFilename(portfolio.reportMode,portfolio.valuationDate)+'"',
      "Content-Length":String(result.byteLength)
    }});
  }catch{
    console.error("[omega-v3-pdf] Report rendering failed.");
    return error("Could not generate the portfolio PDF.",500);
  }
}
