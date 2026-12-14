"use client";

import React,{useEffect,useMemo,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {ASSET,REGION,GICS,LABELS,emptyFundProfile,parseFundPaste,
  normalizeProfile,sumProfile,profileWarnings,profileValidationErrors,type FundEntry,type FundProfile} from "@/lib/v3-fund-profiles";

type Props={funds:FundEntry[];selectedId?:string|null;onSaved:(fund:FundEntry)=>void;onClose:()=>void};
const groups=[
  {id:"asset",title:"Asset Mix (% of Total Fund — must sum to 100%)",keys:ASSET},
  {id:"region",title:"Regional Equity Split (% of Equity Sleeve — 100% if Equity > 0%)",keys:REGION},
  {id:"gics",title:"GICS Equity Sectors (% of Equity Sleeve — 100% if Equity > 0%)",keys:GICS}
] as const;
const allKeys=[...ASSET,...REGION,...GICS];
const risks=["Very Low","Low","Low–Med","Medium","Med–High","High","Very High"];
export default function V3FundEditor({funds,selectedId,onSaved,onClose}:Props){
  const [picked,setPicked]=useState(selectedId??"");
  const [portalReady,setPortalReady]=useState(false);
  const firstInput=useRef<HTMLInputElement|null>(null);
  const [form,setForm]=useState<FundProfile>(()=>emptyFundProfile());
  const [quick,setQuick]=useState("");
  const [top10Draft,setTop10Draft]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const existing=useMemo(()=>funds.find(f=>f.id===picked),[funds,picked]);
  useEffect(()=>{setPortalReady(true);},[]);
  useEffect(()=>{
    // Show an unmistakable editor even when the fund was deleted from the library.
    if(selectedId && !funds.some(f=>f.id===selectedId)){
      setMessage("The selected fund is no longer available. Close this editor, refresh Fund Library and choose another.");
    }
  },[selectedId,funds]);
  useEffect(()=>{
    const f=funds.find(item=>item.id===picked);
    setForm(f?.profile
      ?{...emptyFundProfile(),...f.profile,id:f.id,version:f.version??undefined,Provider:f.provider,Fund_Name:f.name}
      :{...emptyFundProfile(),...(f?{id:f.id,Provider:f.provider,Fund_Name:f.name}:{})});
    setMessage("");setQuick("");setTop10Draft(f?.profile?.Top10.join(", ")??"");
  },[picked,funds]);
  useEffect(()=>{
    if(!portalReady)return;
    const previousFocus=document.activeElement instanceof HTMLElement?document.activeElement:null;
    firstInput.current?.focus();
    return()=>previousFocus?.focus();
  },[portalReady]);
  useEffect(()=>{
    if(!portalReady)return;
    const originalOverflow=document.body.style.overflow;
    document.body.style.overflow="hidden";
    return()=>{document.body.style.overflow=originalOverflow;};
  },[portalReady]);
  useEffect(()=>{
    function onKey(e:KeyboardEvent){if(e.key==="Escape")onClose();}
    window.addEventListener("keydown",onKey);
    return()=>window.removeEventListener("keydown",onKey);
  },[onClose]);
  function update<K extends keyof FundProfile>(key:K,value:FundProfile[K]){
    setForm(old=>({...old,[key]:value}));
  }
  function quickFill(){
    try{
      const partial=parseFundPaste(quick);
      // A pasted item must not silently change which existing fund ID is being edited.
      const {id:_ignoredId,version:_ignoredVersion,...data}=partial;
      void _ignoredId;void _ignoredVersion;
      setForm(old=>({...old,...data}));
      if(data.Top10)setTop10Draft(data.Top10.join(", "));
      setMessage("JSON / CSV loaded — verify the percentage totals before saving.");
    }catch(e){setMessage(e instanceof Error?e.message:"Could not parse JSON or CSV row.");}
  }
  async function save(){
    if(!form.Provider.trim()||!form.Fund_Name.trim()){
      setMessage("Please enter both Provider and Fund Name.");return;
    }
    const issues=profileValidationErrors(form);
    if(issues.length){setMessage(issues.join(" "));return;}
    setBusy(true);setMessage("");
    try{
      const response=await fetch("/api/v3/funds",{
        method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},
        body:JSON.stringify(form)
      });
      const json=await response.json();
      if(!response.ok)throw Error(json.error??"Could not save this fund.");
      onSaved(json.fund as FundEntry);
    }catch(err){setMessage(err instanceof Error?err.message:"Could not save fund.");}
    finally{setBusy(false);}
  }
  const percentages=allKeys.map((key,i)=>({key,label:LABELS[i]}));
  if(!portalReady)return null;
  return createPortal(<div className="omega-fund-overlay" data-v3-fund-editor-overlay="true" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
    <div className="omega-fund-modal" role="dialog" aria-modal="true" aria-label="Add or edit Omega fund" tabIndex={-1}>
      <div className="omega-fund-modal-head">
        <h2 id="omega-v3-fund-editor-heading">{existing?"Complete Fund Profile: "+existing.name:"Add New Fund to Library"}</h2>
        <div className="omega-fund-modal-head-actions">
          <select aria-label="Choose fund to edit" className="omega-fund-existing" value={picked} onChange={e=>setPicked(e.target.value)}>
            <option value="">-- Create Brand New Fund --</option>
            {funds.map(f=><option key={f.id} value={f.id}>{f.provider+" · "+f.name}</option>)}
          </select>
          <button type="button" className="omega-fund-outline" onClick={onClose}>Close</button>
        </div>
      </div>
      <div className="omega-fund-quick">
        <strong>Quick-Paste Fund Row (JSON or CSV row extracted from a factsheet)</strong>
        <div className="omega-fund-paste-flex">
          <textarea aria-label="Quick-paste fund JSON or CSV" placeholder={'Paste JSON e.g. {"Provider":"Irish Life","Fund_Name":"MAPS 4","Risk_Rating":4,"Equity_Pct":55,...} OR a CSV line'}
            value={quick} onChange={e=>setQuick(e.target.value)}/>
          <button type="button" className="btn primary" onClick={quickFill}>Auto-Fill Form</button>
        </div>
      </div>
      <div className="omega-fund-modal-section">
        <div className="omega-fund-fields omega-fund-head-fields">
          <label><span>Provider</span><input ref={firstInput} placeholder="e.g. Irish Life" value={form.Provider} onChange={e=>update("Provider",e.target.value)}/></label>
          <label><span>Fund Name (Clean Name)</span><input placeholder="e.g. MAPS 4" value={form.Fund_Name} onChange={e=>update("Fund_Name",e.target.value)}/></label>
          <label><span>Factsheet Date</span><input placeholder="31/10/2026" value={form.Factsheet_Date} onChange={e=>update("Factsheet_Date",e.target.value)}/></label>
          <label><span>Allocation Reporting Date</span><input placeholder="30 September 2026" value={form.Allocation_As_Of??""} onChange={e=>update("Allocation_As_Of",e.target.value)}/></label>
          <label><span>Risk Rating (1–7)</span><select value={form.Risk_Rating??""} onChange={e=>update("Risk_Rating",e.target.value?Number(e.target.value):null)}>
            <option value="">Not disclosed</option>
            {risks.map((name,i)=><option key={i} value={i+1}>{i+1+" — "+name}</option>)}
          </select></label>
          <label><span>Risk verification status</span><select value={form.Risk_Rating_Status} onChange={e=>update("Risk_Rating_Status",e.target.value as FundProfile["Risk_Rating_Status"])}>
            {(["Unverified","Verified","Qualitative"] as const).map(x=><option key={x}>{x}</option>)}
          </select></label>
          <label><span>Qualitative risk label</span><input placeholder="e.g. Medium to High Risk" value={form.Risk_Qualitative_Label??""} onChange={e=>update("Risk_Qualitative_Label",e.target.value)}/></label>
        </div>
        <div className="omega-fund-fields omega-fund-basis-fields">
          <label><span>Asset Basis</span><select value={form.Asset_Basis} onChange={e=>update("Asset_Basis",e.target.value as FundProfile["Asset_Basis"])}>
            {["Exact","Proxy","Client-Input","Unsplit"].map(x=><option key={x}>{x}</option>)}</select></label>
          <label><span>Allocation evidence status</span><select value={form.Allocation_Status??"Unclassified"} onChange={e=>update("Allocation_Status",e.target.value as FundProfile["Allocation_Status"])}>
            {["Asset sourced","Partial source","Unclassified"].map(x=><option key={x}>{x}</option>)}</select></label>
          <label><span>Region Basis</span><select value={form.Region_Basis} onChange={e=>update("Region_Basis",e.target.value as FundProfile["Region_Basis"])}>
            {["Exact","Proxy","Unsplit","N/A"].map(x=><option key={x}>{x}</option>)}</select></label>
          <label><span>GICS Basis</span><select value={form.GICS_Basis} onChange={e=>update("GICS_Basis",e.target.value as FundProfile["GICS_Basis"])}>
            {["Exact","Exact+Split","Proxy","Client-Input","Unsplit","N/A"].map(x=><option key={x}>{x}</option>)}</select></label>
          <label><span>Top-10 Companies (comma-separated, optional)</span>
            <input placeholder="Apple Inc, Microsoft Corporation, NVIDIA Corporation" value={top10Draft}
              onChange={e=>{setTop10Draft(e.target.value);update("Top10",e.target.value.split(",").map(x=>x.trim()).filter(Boolean));}}/>
          </label>
          <label><span>Factsheet Source / URL</span><input placeholder="https://... or source PDF filename" value={form.Allocation_Source??""} onChange={e=>update("Allocation_Source",e.target.value)}/></label>
          <label><span>Official allocation source URL</span><input placeholder="https://provider.ie/factsheet.pdf" value={form.Allocation_Source_URL??""} onChange={e=>update("Allocation_Source_URL",e.target.value)}/></label>
          <label><span>Source import ID</span><input placeholder="Imported source record ID" value={form.Allocation_Source_Import_ID??""} onChange={e=>update("Allocation_Source_Import_ID",e.target.value)}/></label>
        </div>
        <div className="omega-fund-fields omega-fund-evidence-fields">
          <label><span>Top-10 holdings date</span><input placeholder="30 October 2026" value={form.Top10_As_Of??""} onChange={e=>update("Top10_As_Of",e.target.value)}/></label>
          <label><span>Top-10 source URL</span><input placeholder="https://..." value={form.Top10_Source??""} onChange={e=>update("Top10_Source",e.target.value)}/></label>
          <label><span>Risk rating source URL</span><input placeholder="https://..." value={form.Risk_Rating_Source??""} onChange={e=>update("Risk_Rating_Source",e.target.value)}/></label>
          <label><span>Risk verified on</span><input placeholder="10/12/2026" value={form.Risk_Rating_Verified_On??""} onChange={e=>update("Risk_Rating_Verified_On",e.target.value)}/></label>
          <label className="omega-fund-evidence-wide"><span>Risk rating basis / verification</span>
            <textarea rows={2} value={form.Risk_Rating_Provenance??""} onChange={e=>update("Risk_Rating_Provenance",e.target.value)}/></label>
          <label><span>Qualitative mandate (no inferred percentages)</span>
            <input placeholder="e.g. Multi-strategy / absolute return" value={form.Mandate_Category??""} onChange={e=>update("Mandate_Category",e.target.value)}/></label>
          <label><span>Disclosed underlying asset types</span>
            <input placeholder="Equities, bonds, deposits" value={form.Mandate_Assets?.join(", ")??""}
              onChange={e=>update("Mandate_Assets",e.target.value.split(",").map(x=>x.trim()).filter(Boolean))}/></label>
          <label><span>Mandate source / URL</span><input placeholder="https://..." value={form.Mandate_Source??""} onChange={e=>update("Mandate_Source",e.target.value)}/></label>
          <label><span>Mandate source date</span><input placeholder="30 September 2026" value={form.Mandate_As_Of??""} onChange={e=>update("Mandate_As_Of",e.target.value)}/></label>
          <label className="omega-fund-evidence-full"><span>Mandate evidence and calculation limits</span>
            <textarea rows={2} value={form.Mandate_Notes??""} onChange={e=>update("Mandate_Notes",e.target.value)}/></label>
          <label className="omega-fund-evidence-full"><span>Allocation evidence and methodology notes</span>
            <textarea rows={2} value={form.Allocation_Notes??""} onChange={e=>update("Allocation_Notes",e.target.value)}/></label>
        </div>
      </div>
      {form.Portfolio_Source_File&&<div className="omega-fund-modal-section">
        <div className="omega-fund-section-title"><strong>Portfolio look-through &amp; performance data · read only</strong></div>
        <p className="fineprint">{form.Portfolio_Source_File} · workbook row {form.Portfolio_Source_Row??"—"} · received {form.Portfolio_Data_Received_On??"date unavailable"} · {form.Portfolio_Asset_Status??"reported"}</p>
        <p className="fineprint">Asset mix (% of fund): Equity {form.Portfolio_Equity_Pct??"—"}, Bonds {form.Portfolio_Bonds_Pct??"—"}, Property {form.Portfolio_Property_Pct??"—"}, Alternatives {form.Portfolio_Alternatives_Pct??"—"}, Cash {form.Portfolio_Cash_Pct??"—"}, Published Other {form.Portfolio_Published_Other_Pct??"—"}, Unclassified {form.Portfolio_Unclassified_Pct??"—"}, source total {form.Portfolio_Asset_Total_Pct??"—"}.</p>
        <p className="fineprint">Whole-fund regions: Europe {form.Portfolio_Region_Europe_Pct??"—"}, US {form.Portfolio_Region_US_Pct??"—"}, Asia {form.Portfolio_Region_Asia_Pct??"—"}, Region Other {form.Portfolio_Region_Other_Pct??"—"}, unclassified {form.Portfolio_Region_Unclassified_Pct??"—"}. Workbook risk: {form.Portfolio_Risk_Rating??"—"} / 7. Returns: 1Y {form.Portfolio_Return_1Y_Pct??"—"}%, 3Y annualised {form.Portfolio_Return_3Y_Ann_Pct??"—"}%, 5Y annualised {form.Portfolio_Return_5Y_Ann_Pct??"—"}%, 10Y annualised {form.Portfolio_Return_10Y_Ann_Pct??"—"}% · {form.Portfolio_Return_Quote_Basis??"basis not stated"}.</p>
        {form.Portfolio_Regional_Breakdown_Detail&&<p className="fineprint"><strong>Regional detail:</strong> {form.Portfolio_Regional_Breakdown_Detail}</p>}
        {form.Portfolio_Sector_Breakdown_Detail&&<p className="fineprint"><strong>Sector detail:</strong> {form.Portfolio_Sector_Breakdown_Detail}</p>}
        {form.Portfolio_Analysis_Liquidity_Notes&&<p className="fineprint"><strong>Portfolio analysis &amp; liquidity:</strong> {form.Portfolio_Analysis_Liquidity_Notes}</p>}
      </div>}
      {groups.map((group,i)=>{
        const total=sumProfile(form,group.keys);
        const ok=Math.abs(total-100)<.15||(i>0&&form.Equity_Pct===0&&Math.abs(total)<.05);
        const fields=percentages.slice(i===0?0:i===1?ASSET.length:ASSET.length+REGION.length,
          i===0?ASSET.length:i===1?ASSET.length+REGION.length:percentages.length);
        return <div className="omega-fund-modal-section" key={group.id}>
          <div className="omega-fund-section-title">
            <strong>{group.title}</strong>
            <div className="omega-fund-section-tools"><span className={ok?"omega-fund-good":"omega-fund-bad"}>{total.toFixed(1)}%</span>
              <button type="button" className="omega-fund-outline" onClick={()=>setForm(old=>normalizeProfile(old,group.keys))}>Normalize 100%</button>
            </div>
          </div>
          <div className={"omega-fund-fields omega-fund-grid-"+(i===0?6:i===1?6:4)}>
            {fields.map(({key,label})=><label key={key}><span>{label} %</span>
              <input aria-label={label+" percentage"} type="number" step="0.1" min="0" max="100"
                value={(form as unknown as Record<string,number|null>)[key]??""}
                onChange={e=>setForm(old=>({...old,[key]:e.target.value===""?null:Number(e.target.value)}))}/>
            </label>)}
          </div>
        </div>;
      })}
      <div className="omega-fund-modal-bottom">
        {profileWarnings(form).filter(w=>!profileValidationErrors(form).includes(w)).length>0&&
          <span className="omega-fund-message" role="status">{profileWarnings(form).filter(w=>!profileValidationErrors(form).includes(w)).join(" ")}</span>}
        {message&&<span className="omega-fund-message" role="status">{message}</span>}
        <button type="button" className="omega-fund-outline" onClick={onClose}>Cancel</button>
        <button type="button" className="btn primary" disabled={busy} onClick={save}>{busy?"Saving…":"Save Fund to Library"}</button>
      </div>
    </div>
  </div>,document.body);
}
