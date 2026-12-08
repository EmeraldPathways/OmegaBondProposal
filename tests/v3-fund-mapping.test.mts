import test from "node:test";
import assert from "node:assert/strict";
import {assignHoldingFund,holdingMappingStatus} from "../src/lib/v3-fund-mapping";
import type {V3Holding} from "../src/lib/v3-portfolio";
import type {FundEntry} from "../src/lib/v3-fund-profiles";

const h:V3Holding={id:"holding-7",provider:"Aviva",owner:"Example Customer",policyNumber:"001234",fundName:"Concept K",value:88034,mappedFundId:null};
const funds:FundEntry[]=[
 {id:"fund-1",name:"Aviva Concept K Series 1",provider:"Aviva",profile:null,version:null,custom:false},
 {id:"fund-2",name:"Aviva Balanced Series 1",provider:"Aviva",profile:{Provider:"Aviva",Fund_Name:"Aviva Balanced Series 1"} as FundEntry["profile"],version:1,custom:false}
];

test("Selecting a valid fund maps the holding even when its profile is absent",()=>{
 const rows=assignHoldingFund([h],"holding-7","fund-1",funds);
 assert.equal(rows[0].mappedFundId,"fund-1");
 assert.equal(holdingMappingStatus(rows[0],funds),"mapped-unprofiled");
 assert.equal(holdingMappingStatus(h,funds),"unmapped");
});
test("A completed profile changes mapped status without changing saved fund ID",()=>{
 const rows=assignHoldingFund([h],"holding-7","fund-2",funds);
 assert.equal(rows[0].mappedFundId,"fund-2");
 assert.equal(holdingMappingStatus(rows[0],funds),"ready");
 assert.equal(holdingMappingStatus({...h,mappedFundId:"removed"},funds),"missing-from-library");
});
test("Clearing the dropdown unmaps only the selected holding",()=>{
 const other={...h,id:"holding-8",mappedFundId:"fund-2"};
 const rows=assignHoldingFund([{...h,mappedFundId:"fund-1"},other],"holding-7",null,funds);
 assert.equal(rows[0].mappedFundId,null);
 assert.equal(rows[1].mappedFundId,"fund-2");
});
test("Unknown library funds and provider mismatches cannot be selected silently",()=>{
 assert.throws(()=>assignHoldingFund([h],h.id,"unknown",funds),/no longer available/);
 assert.throws(()=>assignHoldingFund([h],h.id,"fund-1",[{...funds[0],provider:"Zurich"}]),/provider does not match/);
});
test("Matching persists through the same portfolio payload format used by Neon",()=>{
 const updated=assignHoldingFund([h],h.id,"fund-1",funds);
 const reloaded=JSON.parse(JSON.stringify({holdings:updated}));
 assert.equal(reloaded.holdings[0].mappedFundId,"fund-1");
});
