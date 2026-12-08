import test from "node:test";
import assert from "node:assert/strict";
import {renderToBuffer} from "@react-pdf/renderer";
import V3PerformancePdf from "../src/lib/pdf/v3-performance-report";
import type {V3Portfolio} from "../src/lib/v3-portfolio";

const sample:V3Portfolio={
  clientName:"Illustrative Client",valuationDate:"2026-12-03",sourceFilename:"Example.xlsx",
  holdings:[
    {id:"h1",provider:"Aviva",owner:"Example Client",policyNumber:"001234",fundName:"Example Multi-Asset Fund",value:40000,mappedFundId:null},
    {id:"h2",provider:"Aviva",owner:"Example Client",policyNumber:"001234",fundName:"Example Bond Fund",value:30000,mappedFundId:null}
  ],
  policies:[
    {id:"p1",provider:"Aviva",owner:"Example Client",policyNumber:"001234",policyType:"ARF",
      startDate:"2022-01-01",invested:60000,withdrawn:3000,currentValue:70000}
  ]
};
test("Omega's compact V3 performance and holdings PDF renders valid PDF bytes",async()=>{
  const data=await renderToBuffer(V3PerformancePdf({portfolio:sample}));
  assert.ok(data.byteLength>1500);
  assert.equal(data.subarray(0,5).toString("ascii"),"%PDF-");
});
