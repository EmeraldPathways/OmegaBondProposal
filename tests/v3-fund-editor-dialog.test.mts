import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const source=(p:string)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");

test("V3 Complete profile opens an accessible portal mounted on document.body",()=>{
 const editor=source("src/components/v3-fund-editor.tsx");
 assert.match(editor,/import \{createPortal\} from "react-dom"/);
 assert.match(editor,/createPortal\(<div className="omega-fund-overlay"/);
 assert.match(editor,/document\.body\)/);
 assert.match(editor,/role="dialog"/);
 assert.match(editor,/aria-modal="true"/);
 assert.match(editor,/ref=\{firstInput\}/);
});
test("Mapped fund button opens the corresponding preselected editor with visible feedback",()=>{
 const workspace=source("src/components/v3-performance-workspace.tsx");
 assert.match(workspace,/onClick=\{\(event\)=>\{event\.stopPropagation\(\);openFundEditor\(h\.mappedFundId\);\}\}/);
 assert.match(workspace,/setFundEditorSelected\(id\);[\s\S]{0,80}setFundEditorOpen\(true\);/);
 assert.match(workspace,/key=\{fundEditorSelected\?\?"new"\}/);
 assert.match(workspace,/Opening the allocation profile editor for/);
});
