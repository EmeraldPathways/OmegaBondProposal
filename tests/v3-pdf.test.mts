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

test("Omega's compact PDF handles a full 29-holding workbook with variable source detail pages",async()=>{
  const holdings=Array.from({length:29},(_,i)=>({
    id:"holding-"+i,provider:"Aviva",owner:"Illustrative Client",policyNumber:"001234",
    fundName:"Illustrative Balanced Fund Option "+String(i+1),
    value:1000+i,mappedFundId:null
  }));
  const record:V3Portfolio={...sample,reportMode:"performance",holdings};
  const data=await renderToBuffer(V3PerformancePdf({portfolio:record}));
  assert.equal(data.subarray(0,5).toString("ascii"),"%PDF-");
  assert.ok(data.byteLength>1500);
  const pages=data.toString("latin1").match(/\/Type\s*\/Page\b/g)??[];
  assert.ok(pages.length>=3,"A 29-holding client report includes holdings and the portfolio data section.");
});

test("Full dossier with 29 holdings and 11 policies includes variable portfolio data pages",async()=>{
 const providers=["Aviva","Zurich","New Ireland","Standard Life"];
 const holdings=Array.from({length:29},(_,i)=>({
   id:"row-"+i,provider:providers[i%4],owner:"Illustrative Client",
   policyNumber:"TEST-"+String(i%11).padStart(3,"0"),
   fundName:"Illustrative Balanced Fund "+String(i+1),value:10000+i,mappedFundId:null
 }));
 const policies=Array.from({length:11},(_,i)=>({
   id:"policy-"+i,provider:providers[i%4],owner:"Illustrative Client",
   policyNumber:"TEST-"+String(i).padStart(3,"0"),policyType:i%2?"PRSA":"ARF",
   startDate:"2022-01-01",invested:20000,withdrawn:1000,currentValue:23000
 }));
 const portfolio:V3Portfolio={...sample,reportMode:"dossier",holdings,policies};
 const pdf=await renderToBuffer(V3PerformancePdf({portfolio,funds:[]}));
 const pages=pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)??[];
 assert.ok(pages.length>=5,"29 holdings / 11 policies retain the dossier sections and portfolio data page.");
});
