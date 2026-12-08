import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import {parseWorkbookSheets} from "../src/lib/v3-portfolio";

test("ExcelJS reads both client tabs and preserves Excel serial dates and decimal amounts",async()=>{
  const workbook=new ExcelJS.Workbook();
  const holdings=workbook.addWorksheet("Holdings");
  holdings.addRow(["Provider","Owner","Policy Number","Fund Name","Value"]);
  holdings.addRow(["Aviva","Illustrative Client","000045","Example Multi-Asset",1250.25]);
  const performance=workbook.addWorksheet("Performance");
  performance.addRow(["Provider","Owner","Policy Number","Policy Type","Start Date","Total Invested","Total Withdrawn","Current Value"]);
  performance.addRow(["Aviva","Illustrative Client","000045","ARF",42758,1000,25.50,1250.25]);
  const data=await workbook.xlsx.writeBuffer();
  const reloaded=new ExcelJS.Workbook();
  await reloaded.xlsx.load(data as unknown as Parameters<typeof reloaded.xlsx.load>[0]);
  const sheets:Record<string,unknown[][]>={};
  for(const sheet of reloaded.worksheets){
    const rows:unknown[][]=[];
    for(let i=1;i<=sheet.rowCount;i++){
      const values:unknown[]=[];
      for(let j=1;j<=sheet.columnCount;j++)values.push(sheet.getRow(i).getCell(j).value);
      rows.push(values);
    }
    sheets[sheet.name]=rows;
  }
  const parsed=parseWorkbookSheets(sheets);
  assert.equal(parsed.holdings.length,1);
  assert.equal(parsed.policies.length,1);
  assert.equal(parsed.holdings[0].policyNumber,"000045");
  assert.equal(parsed.policies[0].startDate,"2017-01-23");
  assert.equal(parsed.policies[0].withdrawn,25.50);
});
