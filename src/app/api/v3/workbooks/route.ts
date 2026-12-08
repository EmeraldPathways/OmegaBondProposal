import ExcelJS from "exceljs";
import {NextResponse} from "next/server";
import {auth,ADMIN_EMAIL,isLoginConfigured} from "@/auth";
import {parseWorkbookSheets} from "@/lib/v3-portfolio";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const error=(message:string,status=400)=>NextResponse.json({error:message},{status,headers});
async function permitted(){return isLoginConfigured()&&(await auth())?.user?.email?.toLowerCase()===ADMIN_EMAIL;}

export async function POST(request:Request){
  if(!await permitted())return error("Unauthorised",401);
  if(request.headers.get("origin")!==new URL(request.url).origin)return error("Invalid request origin.",403);
  if(Number(request.headers.get("content-length")||0)>3_000_000)return error("Workbook is too large.",413);
  let file:File;
  try{
    const form=await request.formData();
    const candidate=form.get("file");
    if(!(candidate instanceof File))return error("Select a two-sheet Excel workbook.");
    file=candidate;
  }catch{return error("Could not read the uploaded workbook.");}
  if(!/\.xlsx$/i.test(file.name)||file.size<100||file.size>2_500_000)
    return error("Upload a valid XLSX file no larger than 2.5 MB.",422);
  try{
    const buffer=Buffer.from(await file.arrayBuffer());
    if(buffer[0]!==0x50||buffer[1]!==0x4b)return error("The selected file is not an XLSX workbook.",422);
    const book=new ExcelJS.Workbook();
    await book.xlsx.load(buffer as unknown as Parameters<typeof book.xlsx.load>[0]);
    const sheets:Record<string,unknown[][]>={};
    for(const ws of book.worksheets){
      if(!["holdings","performance"].includes(ws.name.trim().toLowerCase()))continue;
      if(ws.rowCount>5001||ws.columnCount>40)return error("Workbook exceeds supported row/column limits.",422);
      const rows:unknown[][]=[];
      for(let r=1;r<=ws.rowCount;r++){
        const row=ws.getRow(r),values:unknown[]=[];
        for(let col=1;col<=Math.min(ws.columnCount,40);col++)values.push(row.getCell(col).value);
        rows.push(values);
      }
      sheets[ws.name]=rows;
    }
    const result=parseWorkbookSheets(sheets);
    if(result.holdings.length>3000||result.policies.length>1000)return error("Workbook contains too many records.",422);
    // The source binary is not stored by the preview endpoint.
    return NextResponse.json({...result,sourceFilename:file.name.replace(/[^\w .()-]/g,"").slice(0,200)}, {headers});
  }catch(err){
    const reason=err instanceof Error?err.message:"Could not parse the XLSX workbook.";
    if(/No usable|must contain both/.test(reason))return error(reason,422);
    return error("Could not read the workbook. Check that it is not damaged or password-protected.",422);
  }
}
