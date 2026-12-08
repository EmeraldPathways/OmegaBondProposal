import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import V3PerformanceWorkspace from "../src/components/v3-performance-workspace";

const source=(p:string)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("V3 replaces the Withdrawals navigation tab, not the Proposal viewer",()=>{
  const text=source("src/components/workspace.tsx");
  assert.doesNotMatch(text,/key: "withdrawals"/);
  assert.match(text,/\{view === "performance" && <V3PerformanceWorkspace\/>\}/);
  assert.match(text,/<ProposalPdfViewer/);
  assert.match(text,/Client proposal/);
});
test("V3 input and PDF preview follow the prototype's three-card layout",()=>{
  const html=renderToStaticMarkup(React.createElement(V3PerformanceWorkspace));
  assert.match(html,/Client &amp; report settings/);
  assert.match(html,/Holdings workbook/);
  assert.match(html,/Performance &amp; withdrawals/);
  assert.match(source("src/components/v3-performance-workspace.tsx"),/Fund matching &amp; verification/);
  assert.match(html,/Portfolio performance/);
  assert.match(html,/Omega A4 report preview/);
  assert.match(html,/Generate preview/);
  assert.doesNotMatch(html,/<iframe/);
});
test("V3 PDF is protected by authenticated POST endpoint and current fund library is database-backed",()=>{
  const code=source("src/app/api/v3/report/pdf/route.ts");
  assert.match(code,/await auth\(\)/);
  assert.match(code,/Invalid request origin/);
  assert.match(code,/renderToBuffer/);
  const funds=source("src/app/api/v3/funds/route.ts");
  assert.match(funds,/public\.fund_active_names/);
  assert.match(funds,/v2DatabaseGuard/);
});
