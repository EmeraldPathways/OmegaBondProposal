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
  assert.doesNotMatch(html,/Portfolio performance/);
  assert.doesNotMatch(html,/Where your money is invested/);
  assert.doesNotMatch(html,/Adjust policy figures/);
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
  const library=source("src/lib/server/v3-fund-library.ts");
  assert.match(library,/public\.fund_active_names/);
  assert.match(funds,/v2DatabaseGuard/);
  assert.match(funds,/fundProfileSchema/);
});

test("Exact HTML fund editor fields and client report recall are wired into both tabs",()=>{
 const edit=source("src/components/v3-fund-editor.tsx");
 assert.match(edit,/Quick-Paste Fund Row/);
 assert.match(edit,/Asset Mix/);
 assert.match(edit,/Regional Equity Split/);
 assert.match(edit,/GICS Equity Sectors/);
 assert.match(edit,/Normalize 100%/);
 assert.match(edit,/Save Fund to Library/);
 assert.match(source("src/components/workspace.tsx"),/<V3FundLibraryControls\/>/);
 const performance=source("src/components/v3-performance-workspace.tsx");
 assert.match(performance,/Save report to client/);
 assert.match(performance,/Saved client reports/);
 assert.match(performance,/V3_REPORT_FORMATS\.map/);
});
test("Saved PDFs are immutable Neon snapshots with admin-only retrieval",()=>{
 const save=source("src/app/api/v3/reports/route.ts");
 const read=source("src/app/api/v3/reports/[id]/route.ts");
 assert.match(save,/v3_report_snapshots/);
 assert.match(save,/renderToBuffer/);
 assert.match(save,/decode\(\$10,'base64'\)/);
 assert.match(read,/encode\(pdf_bytes,'base64'\)/);
 assert.match(read,/await auth\(\)/);
});

test("The V3 fund editor stylesheet is imported globally and its modal layout selectors exist",()=>{
 const layout=source("src/app/layout.tsx");
 const css=source("src/app/v3-fund-editor.css");
 const editor=source("src/components/v3-fund-editor.tsx");
 assert.match(layout,/import ["']\.\/v3-fund-editor\.css["']/);
 for(const selector of [
  ".omega-fund-overlay",".omega-fund-modal",".omega-fund-modal-head",".omega-fund-head-fields",
  ".omega-fund-basis-fields",".omega-fund-grid-5",".omega-fund-grid-6",".omega-fund-grid-4",
  ".omega-fund-section-title",".omega-fund-modal-bottom"
 ])assert.ok(css.includes(selector),selector+" must be styled");
 assert.match(editor,/createPortal/);
 assert.match(editor,/document\.body/);
 assert.match(css,/position:fixed;inset:0/);
 assert.match(css,/grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
});

test("Matching queue hides every mapped holding, without removing its data from PDF or portfolios",()=>{
 const ui=source("src/components/v3-performance-workspace.tsx");
 const mapping=source("src/lib/v3-fund-mapping.ts");
 assert.match(ui,/displayHoldings=portfolio\.holdings\.filter\(h=>requiresHoldingMatch\(h,approvedFunds\)\)/);
 assert.match(ui,/All \{portfolio\.holdings\.length\} holdings are matched/);
 assert.doesNotMatch(ui,/Show unmapped only/);
 assert.doesNotMatch(ui,/onlyUnmapped/);
 assert.match(mapping,/status==="unmapped"\|\|status==="missing-from-library"/);
 assert.match(ui,/portfolioAnalysis\(portfolio\)/);
 assert.match(source("src/lib/pdf/v3-performance-report.tsx"),/computeLookThrough\(portfolio,funds\)/);
});

test("Portfolio look-through renders only for a loaded portfolio, while the empty state stays uncluttered",()=>{
 const ui=source("src/components/v3-performance-workspace.tsx");
 const html=renderToStaticMarkup(React.createElement(V3PerformanceWorkspace));
 assert.match(ui,/portfolio\.holdings\.length>0&&fundsLoaded/);
 assert.match(ui,/Portfolio look-through &amp; published fund performance/);
 assert.match(ui,/Workbook whole-fund regional mix/);
 assert.match(ui,/Fund-level source detail, sector breakdown &amp; liquidity notes/);
 assert.doesNotMatch(html,/04 · PORTFOLIO LOOK-THROUGH/);
 assert.doesNotMatch(ui,/05 · ACTUAL PERFORMANCE/);
 assert.doesNotMatch(html,/04 · PORTFOLIO LOOK-THROUGH/);
 assert.doesNotMatch(html,/05 · ACTUAL PERFORMANCE/);
 assert.match(ui,/showPolicyEditor&&portfolio\.policies\.length>0/);
 assert.match(ui,/Edit policy figures/);
 assert.match(ui,/editPolicy\(p\.id,\{withdrawn:Number\(e\.target\.value\)\}\)/);
 assert.match(ui,/editPolicy\(p\.id,\{invested:Number\(e\.target\.value\)\}\)/);
 assert.match(ui,/editPolicy\(p\.id,\{currentValue:Number\(e\.target\.value\)\}\)/);
 assert.match(ui,/id="v3-pdf-preview"/);
 assert.match(ui,/Saved client reports/);
 assert.match(ui,/V3_REPORT_FORMATS\.map/);
 const pdf=source("src/lib/pdf/v3-performance-report.tsx");
 assert.match(pdf,/performanceSummary\(portfolio\)/);
 assert.match(pdf,/computeLookThrough\(portfolio,funds\)/);
});
