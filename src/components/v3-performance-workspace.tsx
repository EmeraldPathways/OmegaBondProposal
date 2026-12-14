"use client";

import React,{useEffect,useMemo,useRef,useState} from "react";
import {ArrowDownToLine,CheckCircle2,FileSpreadsheet,FileText,RefreshCw,Save,UploadCloud,AlertTriangle,Plus,Settings2} from "lucide-react";

import {type V3Portfolio,type V3PortfolioSaved,type V3Holding,type V3Policy,portfolioAnalysis} from "@/lib/v3-portfolio";
import V3FundEditor from "@/components/v3-fund-editor";
import {assignHoldingFund,holdingMappingStatus,autoMatchUnmapped,preserveImportedMappings,proposeFundMatch,requiresHoldingMatch} from "@/lib/v3-fund-mapping";
import {ASSET,GICS,REGION,type FundEntry,performanceSummary,sumProfile,computeLookThrough,portfolioRiskEvidence} from "@/lib/v3-fund-profiles";
import {V3_REPORT_FORMATS,reportFilename,type V3ReportMode} from "@/lib/v3-report-formats";

const today=()=>{
  const date=new Date();
  const local=new Date(date.getTime()-date.getTimezoneOffset()*60000);
  return local.toISOString().slice(0,10);
};
const empty=():V3Portfolio=>({clientName:"",valuationDate:today(),sourceFilename:"",reportMode:"dossier",ownershipMode:"as-listed",consolidation:"policy_fund",
  holdings:[],policies:[]});
const euro=(n:number)=>new Intl.NumberFormat("en-IE",{style:"currency",currency:"EUR",minimumFractionDigits:2,maximumFractionDigits:2}).format(n);
const pct=(n:number|null|undefined)=>n==null?"Not available":Number(n).toFixed(2)+"%";
const simple=(v:string)=>v.trim().toLowerCase().replace(/\s+/g," ");
type FundOption=FundEntry;
type SavedReport={id:string;reportType:string;filename:string;valuationDate:string;createdAt:string};
const approvedByProvider=(provider:string,funds:FundOption[])=>
  funds.filter(f=>simple(f.provider)===simple(provider));
export default function V3PerformanceWorkspace(){
  const [portfolio,setPortfolio]=useState<V3Portfolio>(empty);
  const [saved,setSaved]=useState<V3PortfolioSaved[]>([]);
  const [approvedFunds,setApprovedFunds]=useState<FundOption[]>([]);
  const [fundsLoaded,setFundsLoaded]=useState(false);
  const [showMatchReview,setShowMatchReview]=useState(false);
  const [showPolicyEditor,setShowPolicyEditor]=useState(false);
  const [fundEditorOpen,setFundEditorOpen]=useState(false);
  const [fundEditorSelected,setFundEditorSelected]=useState<string|null>(null);
  const [reports,setReports]=useState<SavedReport[]>([]);
  const [savingReport,setSavingReport]=useState(false);
  const [dirty,setDirty]=useState(false);
  const [loading,setLoading]=useState(true);
  const [uploading,setUploading]=useState(false);
  const [saving,setSaving]=useState(false);
  const [status,setStatus]=useState("");
  const [pdfUrl,setPdfUrl]=useState<string|null>(null);
  const [pdfBusy,setPdfBusy]=useState(false);
  const urlRef=useRef<string|null>(null);
  const pdfAbort=useRef<AbortController|null>(null);
  const body=JSON.stringify(portfolio);
  const previewVersion=body+JSON.stringify(approvedFunds.filter(f=>f.profile));
  const review=useMemo(()=>portfolioAnalysis(portfolio),[portfolio]);
  const perf=useMemo(()=>performanceSummary(portfolio),[portfolio]);
  const lookThrough=useMemo(()=>computeLookThrough(portfolio,approvedFunds),[portfolio,approvedFunds]);
  const portfolioWorkbookFunds=useMemo(()=>{
    const values=new Map<string,number>();
    for(const holding of portfolio.holdings)if(holding.mappedFundId)values.set(holding.mappedFundId,(values.get(holding.mappedFundId)??0)+holding.value);
    return approvedFunds.filter(f=>Boolean(f.profile?.Portfolio_Source_File)&&values.has(f.id))
      .map(f=>({fund:f,value:values.get(f.id)??0,profile:f.profile!}));
  },[portfolio.holdings,approvedFunds]);
  useEffect(()=>{
    let active=true;
    fetch("/api/v3/funds",{credentials:"same-origin",cache:"no-store"})
      .then(async r=>{const json=await r.json();if(!r.ok)throw new Error(json.error??"Could not load active funds.");return json as {funds:FundOption[]};})
      .then(j=>{if(active){setApprovedFunds(j.funds);setFundsLoaded(true);}})
      .catch(e=>{if(active)setStatus(e instanceof Error?e.message:"Fund library is unavailable.");});
    return()=>{active=false;};
  },[]);
  // New fund profiles do not silently modify a previously saved client snapshot.
  // Match holdings explicitly or through a new workbook import, then Save Portfolio.
  const mappedCount=portfolio.holdings.filter(h=>["ready","mapped-unprofiled"].includes(holdingMappingStatus(h,approvedFunds))).length;
  const proposals=useMemo(()=>portfolio.holdings.map(h=>({
    holding:h,match:proposeFundMatch(h,approvedFunds)
  })),[portfolio.holdings,approvedFunds]);
  const safePending=proposals.filter(({holding,match})=>!holding.mappedFundId&&match.fundId!==null&&
    (match.kind==="exact"||match.kind==="alias"));
  const reviewPending=proposals.filter(({holding,match})=>!holding.mappedFundId&&
    (match.kind==="suggested"||match.kind==="ambiguous"));
  const profiledCount=portfolio.holdings.filter(h=>holdingMappingStatus(h,approvedFunds)==="ready").length;
  const pendingProfiles=portfolio.holdings.filter(h=>holdingMappingStatus(h,approvedFunds)==="mapped-unprofiled").length;
  const partialProfiles=portfolio.holdings.filter(h=>{
    const p=approvedFunds.find(f=>f.id===h.mappedFundId)?.profile;
    if(!p)return false;
    const hasEquity=Number(p.Equity_Pct??0)>.15;
    const assetTotal=sumProfile(p,ASSET);
    const regionIncomplete=hasEquity&&(
      p.Region_Basis==="Proxy"||p.Region_Basis==="Unsplit"||p.Region_Basis==="N/A"||
      Number(p.Reg_Unsplit_Other_Pct??0)>.15||
      (p.Region_Basis==="Exact"&&Math.abs(sumProfile(p,REGION)-100)>.2));
    const gicsIncomplete=hasEquity&&(
      p.GICS_Basis==="Unsplit"||p.GICS_Basis==="N/A"||p.GICS_Basis==="Proxy"||
      p.GICS_Basis==="Client-Input"||
      ((p.GICS_Basis==="Exact"||p.GICS_Basis==="Exact+Split")&&Math.abs(sumProfile(p,GICS)-100)>.2));
    return p.Asset_Basis==="Proxy"||p.Asset_Basis==="Client-Input"||
      Number(p.Unclassified_Pct??0)>.15||Math.abs(assetTotal-100)>.2||
      regionIncomplete||gicsIncomplete||p.Risk_Rating==null;
  }).length;
  const differences=Math.abs(review.difference)>.02||review.conflicts.length>0||review.orphanHoldings.length>0;
  const canPdf=portfolio.clientName.trim().length>0&&portfolio.holdings.length>0&&portfolio.policies.length>0&&Boolean(portfolio.valuationDate);
  const displayHoldings=portfolio.holdings.filter(h=>requiresHoldingMatch(h,approvedFunds));
  useEffect(()=>{
    let active=true;
    fetch("/api/v3/portfolios",{credentials:"same-origin",cache:"no-store"})
      .then(async r=>{const json=await r.json();if(!r.ok)throw new Error(json.error??"Could not load client portfolios.");return json as {records:V3PortfolioSaved[]};})
      .then(json=>{if(active)setSaved(json.records);})
      .catch(e=>{if(active)setStatus(e instanceof Error?e.message:"Unable to load saved portfolios.");})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[]);
  useEffect(()=>{
    pdfAbort.current?.abort();pdfAbort.current=null;
    if(urlRef.current){URL.revokeObjectURL(urlRef.current);urlRef.current=null;}
    setPdfUrl(null);setPdfBusy(false);
    return()=>{
      pdfAbort.current?.abort();
      if(urlRef.current){URL.revokeObjectURL(urlRef.current);urlRef.current=null;}
    };
  },[previewVersion]);
  function edit(changes:Partial<V3Portfolio>){setPortfolio(p=>({...p,...changes}));setDirty(true);setStatus("Unsaved changes");}
  function newPortfolio(){setPortfolio(empty());setReports([]);setDirty(false);setShowMatchReview(false);setShowPolicyEditor(false);setStatus("New unsaved portfolio");}
  function openPortfolio(id:string){
    const row=saved.find(r=>r.id===id);
    if(!row)return;
    setPortfolio(row);setDirty(false);setShowMatchReview(false);setShowPolicyEditor(false);
    setStatus("Loaded saved portfolio. "+(fundsLoaded?"Use Auto-match remaining to connect recognised fund names.":"Loading the fund library…"));
    void loadReports(row.id);
  }
  async function loadReports(id:string){
    try{
      const response=await fetch("/api/v3/reports?portfolioId="+encodeURIComponent(id),{credentials:"same-origin",cache:"no-store"});
      const json=await response.json();
      if(!response.ok)throw Error(json.error??"Could not load reports.");
      setReports(json.reports as SavedReport[]);
    }catch(e){setReports([]);setStatus(e instanceof Error?e.message:"Could not load saved PDFs.");}
  }
  function openFundEditor(id:string|null){
    if(id&&!approvedFunds.some(f=>f.id===id)){
      setStatus("The matched fund is no longer available. Reload the page and select it again.");
      return;
    }
    const selected=id?approvedFunds.find(f=>f.id===id):null;
    setFundEditorSelected(id);
    setFundEditorOpen(true);
    setStatus(selected
      ?"Opening the allocation profile editor for "+selected.name+"."
      :"Opening the new fund editor.");
  }
  function onFundSaved(fund:FundEntry){
    setApprovedFunds(list=>[...list.filter(f=>f.id!==fund.id),fund].sort((a,b)=>(a.provider+a.name).localeCompare(b.provider+b.name)));
    setFundEditorOpen(false);
    setStatus(fund.name+" saved to the Omega fund library. Map the fund to client holdings and save the portfolio to include it in reports.");
  }
  async function saveReport(){
    if(!portfolio.id||dirty){setStatus("Save the current client portfolio before saving its PDF report.");return;}
    setSavingReport(true);setStatus("");
    try{
      const response=await fetch("/api/v3/reports",{method:"POST",credentials:"same-origin",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({portfolioId:portfolio.id,reportMode:portfolio.reportMode??"dossier"})});
      const json=await response.json();
      if(!response.ok)throw Error(json.error??"Could not save report.");
      const row=json.report as SavedReport;
      setReports(previous=>[row,...previous.filter(r=>r.id!==row.id)]);
      if(urlRef.current){URL.revokeObjectURL(urlRef.current);urlRef.current=null;}
      setPdfUrl("/api/v3/reports/"+row.id);
      setStatus("The PDF was saved as an immutable client report. It can be reopened later.");
    }catch(e){setStatus(e instanceof Error?e.message:"Could not save report.");}
    finally{setSavingReport(false);}
  }
  async function importWorkbook(file:File|null){
    if(!file)return;
    if(!/\.xlsx$/i.test(file.name)){setStatus("Choose an XLSX workbook containing Holdings and Performance sheets.");return;}
    setUploading(true);setStatus("");
    try{
      const data=new FormData();data.append("file",file);
      const response=await fetch("/api/v3/workbooks",{method:"POST",body:data,credentials:"same-origin"});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error??"Workbook could not be imported.");
      let funds=approvedFunds;
      if(!fundsLoaded){
        const libraryResponse=await fetch("/api/v3/funds",{credentials:"same-origin",cache:"no-store"});
        const library=await libraryResponse.json();
        if(!libraryResponse.ok)throw Error(library.error??"Fund library unavailable. Workbook not imported.");
        funds=library.funds as FundOption[];
        setApprovedFunds(funds);setFundsLoaded(true);
      }
      const updated=preserveImportedMappings(portfolio.holdings,result.holdings as V3Holding[],funds);
      const holdings=updated.holdings;
      const policies=result.policies as V3Policy[];
      // A new workbook updates holdings and policies; preserve explicit matches on identical lines.
      edit({holdings,policies,sourceFilename:result.sourceFilename,importedAt:new Date().toISOString()});
      setShowPolicyEditor(false);
      setStatus("Imported "+holdings.length+" holdings and "+policies.length+" policies. "+
        updated.applied+" recognised funds matched automatically; existing manual matches preserved. "+
        (result.warnings?.length?result.warnings.length+" source warnings require review.":"Review remaining suggestions and Save portfolio."));
    }catch(e){setStatus(e instanceof Error?e.message:"Workbook import failed.");}
    finally{setUploading(false);}
  }
  function applySafeMatches(){
    if(!fundsLoaded){setStatus("Fund library is still loading. Cannot verify matches yet.");return;}
    const matched=autoMatchUnmapped(portfolio.holdings,approvedFunds);
    if(!matched.applied){setStatus("No additional high-confidence name matches. Review the remaining suggestions.");return;}
    setPortfolio(p=>({...p,holdings:matched.holdings}));setDirty(true);setShowMatchReview(false);
    setStatus(matched.applied+" high-confidence fund names matched. Existing manual selections were retained. Save portfolio to keep these mappings.");
  }
  function mapFund(id:string,fundId:string){
    const holding=portfolio.holdings.find(h=>h.id===id);
    if(!holding)return;
    try{
      const changed=assignHoldingFund(portfolio.holdings,id,fundId||null,approvedFunds);
      setPortfolio(previous=>({...previous,holdings:changed}));
      setDirty(true);
      const selected=approvedFunds.find(f=>f.id===fundId);
      setStatus(!selected
        ?holding.fundName+" is now unmapped. Save portfolio to retain this change."
        :selected.profile
          ?holding.fundName+" is now linked to "+selected.name+" with a completed allocation profile. Save portfolio to retain this mapping."
          :holding.fundName+" is linked to "+selected.name+". Its fund allocation profile is missing. Click Complete profile for the look-through PDF, then Save portfolio.");
    }catch(error){setStatus(error instanceof Error?error.message:"Unable to match the selected fund.");}
  }
  function editPolicy(id:string,changes:Partial<V3Policy>){
    edit({policies:portfolio.policies.map(p=>p.id===id?{...p,...changes}:p)});
  }
  async function save(){
    if(!canPdf){setStatus("Enter a client name and upload both workbook tabs before saving.");return;}
    setSaving(true);setStatus("");
    try{
      const response=await fetch("/api/v3/portfolios",{
        method:"POST",credentials:"same-origin",
        headers:{"Content-Type":"application/json"},body:JSON.stringify(portfolio)
      });
      const json=await response.json();
      if(!response.ok)throw new Error(json.error??"Could not save this portfolio.");
      const record=json.record as V3PortfolioSaved;
      setPortfolio(record);
      setDirty(false);
      setSaved(previous=>[record,...previous.filter(p=>p.id!==record.id)]);
      void loadReports(record.id);
      setStatus("Portfolio saved securely to the separate Omega V2 database.");
    }catch(e){setStatus(e instanceof Error?e.message:"Unable to save portfolio.");}
    finally{setSaving(false);}
  }
  async function generate(){
    if(!canPdf||pdfBusy)return;
    const controller=new AbortController();
    pdfAbort.current?.abort();pdfAbort.current=controller;
    setPdfBusy(true);setStatus("");
    try{
      const response=await fetch("/api/v3/report/pdf",{
        method:"POST",credentials:"same-origin",cache:"no-store",
        headers:{"Content-Type":"application/json"},
        body,signal:controller.signal
      });
      if(!response.ok){const j=await response.json();throw new Error(j.error??"Could not generate the report.");}
      const blob=await response.blob();
      if((await blob.slice(0,5).text())!=="%PDF-")throw new Error("The generated PDF is invalid.");
      if(controller.signal.aborted)return;
      const url=URL.createObjectURL(blob);
      if(controller.signal.aborted){URL.revokeObjectURL(url);return;}
      if(urlRef.current)URL.revokeObjectURL(urlRef.current);
      urlRef.current=url;setPdfUrl(url);
    }catch(e){
      if(!controller.signal.aborted)setStatus(e instanceof Error?e.message:"Could not create PDF preview.");
    }finally{
      if(pdfAbort.current===controller){pdfAbort.current=null;setPdfBusy(false);}
    }
  }
  function download(){
    if(!pdfUrl)return;
    const a=document.createElement("a");
    a.href=pdfUrl;a.download=reportFilename(portfolio.reportMode,portfolio.valuationDate);
    document.body.appendChild(a);a.click();a.remove();
  }
  return <section className="omega-v3">
    <div className="page-heading omega-v3-heading">
      <div><span className="eyebrow">OMEGA PERFORMANCE · V3</span>
      <h1>Portfolio look-through &amp; performance</h1>
      <p>Upload the client's two-sheet Excel workbook, verify the holdings and review a compact performance report.</p></div>
    </div>
    <div className="omega-v3-actions">
      <label className="omega-v3-field omega-v3-saved"><span>Saved client portfolio</span>
        <select className="form-input" value={portfolio.id??""} onChange={e=>e.target.value?openPortfolio(e.target.value):newPortfolio()}>
          <option value="">New / unsaved portfolio</option>
          {saved.map(r=><option key={r.id} value={r.id}>{r.clientName+" · "+r.valuationDate}</option>)}
        </select>
      </label>
      <button className="btn quiet" type="button" onClick={newPortfolio}><Plus size={16}/> New client</button>
      <button className="btn quiet" type="button" onClick={()=>openFundEditor(null)}>
        <Settings2 size={16}/> Add / Edit Fund
      </button>
      <button className="btn primary" type="button" onClick={save} disabled={!canPdf||saving}><Save size={16}/>{saving?"Saving…":"Save portfolio"}</button>
    </div>
    {(loading||status)&&<p className="omega-v3-status" role="status">{loading?"Loading saved portfolios…":status}</p>}
    <div className="omega-v3-cards">
      <section className="panel padded omega-v3-card">
        <h2><small>01</small> Client &amp; report settings</h2>
        <label className="omega-v3-field"><span>Client name(s)</span><input className="form-input"
          value={portfolio.clientName} maxLength={140} placeholder="Client or household"
          onChange={e=>edit({clientName:e.target.value})}/></label>
        <label className="omega-v3-field"><span>Valuation date</span><input type="date" className="form-input"
          value={portfolio.valuationDate} onChange={e=>edit({valuationDate:e.target.value})}/></label>
        <label className="omega-v3-field"><span>Report format</span>
          <select className="form-input" value={portfolio.reportMode??"dossier"}
            onChange={e=>edit({reportMode:e.target.value as V3ReportMode})}>
            {V3_REPORT_FORMATS.map(format=><option key={format.id} value={format.id}>{format.label}</option>)}
          </select></label>
        <label className="omega-v3-field"><span>Joint ownership treatment</span>
          <select className="form-input" value={portfolio.ownershipMode??"as-listed"}
            onChange={e=>edit({ownershipMode:e.target.value as "as-listed"|"split-joint"})}>
            <option value="as-listed">Show ownership as listed</option>
            <option value="split-joint">Split joint ownership equally</option>
          </select></label>
        <label className="omega-v3-field"><span>Consolidated holdings</span>
          <select className="form-input" value={portfolio.consolidation??"policy_fund"}
            onChange={e=>edit({consolidation:e.target.value as "policy_fund"|"raw"})}>
            <option value="policy_fund">Combine duplicate funds per policy</option>
            <option value="raw">Show every schedule row separately</option>
          </select></label>
      </section>
      <section className="panel padded omega-v3-card">
        <h2><small>02A</small> Holdings workbook</h2>
        <label className="omega-v3-field"><span>Upload the Excel workbook (.xlsx)</span>
          <input type="file" accept=".xlsx" className="form-input omega-v3-file" disabled={uploading}
            onChange={e=>{void importWorkbook(e.target.files?.[0]??null);e.currentTarget.value="";}}/>
        </label>
        <p className="omega-v3-hint">Reads <strong>Holdings</strong> and <strong>Performance</strong> automatically. File data is previewed before being saved; the original binary is not retained.</p>
        <div className="omega-v3-upload-stat"><FileSpreadsheet size={22}/>
          <div><strong>{portfolio.holdings.length} holdings</strong><small>{portfolio.sourceFilename||"No workbook uploaded"}</small></div>
        </div>
      </section>
      <section className="panel padded omega-v3-card">
        <h2><small>02B</small> Performance &amp; withdrawals</h2>
        <p className="omega-v3-hint">Invested amounts, withdrawals and current valuations come from the Performance worksheet and are used in your PDF reports.</p>
        <div className="omega-v3-upload-stat"><UploadCloud size={22}/>
          <div><strong>{portfolio.policies.length} policies</strong>
            <small>{portfolio.policies.length?"Invested, withdrawn and current-value columns loaded":"Waiting for the Performance worksheet"}</small></div>
        </div>
        {portfolio.policies.length>0&&<div className="omega-v3-policy-toolbar">
          <button type="button" className="btn quiet" onClick={()=>setShowPolicyEditor(open=>!open)}
            aria-expanded={showPolicyEditor} aria-controls="v3-policy-figures">
            {showPolicyEditor?"Close policy editor":"Edit policy figures"}
          </button>
          {differences&&<span className="omega-v3-policy-reconciliation"><AlertTriangle size={13}/> Reconciliation needs review</span>}
        </div>}
        <p className="omega-v3-hint">Cumulative return uses your original HTML net-capital method; it is not time-weighted or annualised.</p>
      </section>
    </div>
    {showPolicyEditor&&portfolio.policies.length>0&&<section className="panel padded omega-v3-policy-editor" id="v3-policy-figures">
      <div className="omega-v3-section-head"><div>
        <h2>Adjust policy figures</h2>
        <p className="muted">Correct invested amounts, withdrawals or current values if the workbook needs an adjustment. Save the portfolio to retain changes.</p>
      </div><button type="button" className="btn quiet" onClick={()=>setShowPolicyEditor(false)}>Close</button></div>
      {portfolio.policies.length>0?<div className="table-scroll"><table className="data-table omega-v3-table">
        <thead><tr><th>Provider</th><th>Policy number</th><th>Type</th><th>Owner</th><th>Invested (€)</th><th>Withdrawn (€)</th><th>Net invested (€)</th><th>Current value (€)</th><th>Gain / loss</th><th>Return</th><th>Holdings difference</th></tr></thead>
        <tbody>{review.policyRows.map(p=><tr key={p.id}>
          <td><b>{p.provider}</b></td><td>{p.policyNumber||"Unconfirmed"}</td>
          <td>{p.policyType}</td><td>{p.owner}</td>
          <td><input aria-label={"Invested for "+p.policyNumber} className="form-input omega-v3-number" type="number" min="0" step="0.01" value={p.invested} onChange={e=>editPolicy(p.id,{invested:Number(e.target.value)})}/></td>
          <td><input aria-label={"Withdrawn for "+p.policyNumber} className="form-input omega-v3-number" type="number" min="0" step="0.01" value={p.withdrawn} onChange={e=>editPolicy(p.id,{withdrawn:Number(e.target.value)})}/></td>
          <td className="omega-v3-money">{euro(p.invested-p.withdrawn)}</td>
          <td><input aria-label={"Current value for "+p.policyNumber} className="form-input omega-v3-number" type="number" min="0" step="0.01" value={p.currentValue} onChange={e=>editPolicy(p.id,{currentValue:Number(e.target.value)})}/></td>
          <td className="omega-v3-money">{euro(p.gain)}</td>
          <td className="omega-v3-money">{p.invested-p.withdrawn>0
            ?(((p.gain/(p.invested-p.withdrawn))*100)>=0?"+":"")+((p.gain/(p.invested-p.withdrawn))*100).toFixed(2)+"%"
            :"Capital Recovered"}</td>
          <td className="omega-v3-money">{p.difference===null?"No matching holdings":euro(p.difference)}</td>
        </tr>)}</tbody>
        <tfoot><tr><th colSpan={4}>TOTAL · {portfolio.policies.length} policies</th>
          <th className="omega-v3-money">{euro(review.invested)}</th><th className="omega-v3-money">{euro(review.withdrawn)}</th>
          <th className="omega-v3-money">{euro(perf.net)}</th><th className="omega-v3-money">{euro(review.portfolioValue)}</th>
          <th className="omega-v3-money">{euro(review.gain)}</th>
          <th className="omega-v3-money">{perf.returnPct===null?"Capital Recovered":(perf.returnPct>=0?"+":"")+perf.returnPct.toFixed(2)+"%"}</th><th></th>
        </tr></tfoot>
      </table></div>:<p className="omega-v3-empty">Upload a Holdings + Performance workbook to populate the condensed policy table.</p>}

      {portfolio.holdings.length>0&&<div className={differences?"omega-v3-reconcile omega-v3-reconcile-warn":"omega-v3-reconcile"}>
        {differences?<AlertTriangle size={18}/>:<CheckCircle2 size={18}/>}
        <div><strong>{differences?"Reconciliation required":"Holdings and policy balances reconcile"}</strong>
          <p>Holdings total {euro(review.holdingsTotal)} · Performance-sheet balance {euro(review.portfolioValue)}
          · Difference {euro(review.difference)}. {review.conflicts.length} policy-level variances; {review.orphanHoldings.length} unmatched holding rows.</p>
        </div></div>}

      <p className="fineprint">Cumulative return = (current balance − [contributions − withdrawals]) ÷ (contributions − withdrawals). This is not a time-weighted or annualised return.</p>
    </section>}
    {portfolio.holdings.length>0&&<section className="panel padded omega-v3-section">
      <div className="omega-v3-section-head"><div>
        <span className="eyebrow">03 · FUND MATCHING</span><h2>Fund matching &amp; verification</h2>
        <p className="muted">Only holdings requiring a fund match appear below. Matched holdings are retained in the portfolio and reports. Uncertain suggestions need approval.</p>
      </div><div className="omega-v3-mapping-tools">
        <span className={mappedCount===portfolio.holdings.length?"omega-v3-good":"omega-v3-warn"}>
          {mappedCount} / {portfolio.holdings.length} mapped</span>
        <span className={profiledCount===portfolio.holdings.length?"omega-v3-good":"omega-v3-warn"}>
          {profiledCount} / {portfolio.holdings.length} allocation records · {partialProfiles} require source review</span>
        {fundsLoaded&&safePending.length>0&&<button type="button" className="btn primary" onClick={applySafeMatches}>
          <CheckCircle2 size={15}/> Auto-match {safePending.length} recognised funds
        </button>}
        {fundsLoaded&&reviewPending.length>0&&<button type="button" className="btn quiet" onClick={()=>setShowMatchReview(v=>!v)}>
          {showMatchReview?"Hide":"Review"} {reviewPending.length} suggestions
        </button>}
        <button className="btn quiet" type="button" onClick={()=>{setFundEditorSelected(null);setFundEditorOpen(true);}}>
          <Plus size={15}/> Add fund
        </button>
      </div></div>
      {safePending.length>0&&<p className="omega-v3-mapping-notice" role="status"><CheckCircle2 size={16}/>
        <span><strong>{safePending.length} additional holdings have high-confidence provider-specific name matches.</strong>
          Use the Auto-match button to apply them in one operation; existing manual selections will not be overwritten.</span>
      </p>}
      {showMatchReview&&<div className="omega-v3-match-review">
        <strong>Suggested matches requiring confirmation</strong>
        <p>These are similar names, not confirmed fund identities. Approve only where the underlying product and series are the same.</p>
        <div className="omega-v3-match-review-list">{reviewPending.map(({holding,match})=><div key={holding.id} className="omega-v3-match-review-row">
          <div><b>{holding.fundName}</b><small>{holding.provider} · {match.reason}</small></div>
          <div>{match.suggestions.map(candidate=><button type="button" key={candidate.fundId}
            className="btn quiet" onClick={()=>mapFund(holding.id,candidate.fundId)}>
            Use {candidate.fundName}</button>)}</div>
        </div>)}</div>
      </div>}
      {partialProfiles>0&&<p className="omega-v3-profile-note">{partialProfiles} mapped holdings have incomplete source allocations, sectors, regions or risk data. Unknown exposures are displayed explicitly, never counted as confirmed investment classes.</p>}
      {pendingProfiles>0&&<p className="omega-v3-profile-note">
        {pendingProfiles} matched holdings do not yet have fund allocation profiles. Matching can be saved independently;
        add factsheet allocations when you need the regional, sector and risk breakdown. No figures are invented.
      </p>}
      {displayHoldings.length>0?<div className="table-scroll"><table className="data-table omega-v3-table">
        <thead><tr><th>Schedule fund</th><th>Provider</th><th>Policy</th><th>Owner</th><th>Holding value</th><th>Omega fund library</th><th>Status</th></tr></thead>
        <tbody>{displayHoldings.map(h=><tr key={h.id}>
          <td><b>{h.fundName}</b></td><td>{h.provider}</td><td>{h.policyNumber||"Unconfirmed"}</td>
          <td>{h.owner}</td><td className="omega-v3-money">{euro(h.value)}</td>
          <td><select className="form-input" aria-label={"Map "+h.fundName} value={h.mappedFundId??""}
            onChange={e=>mapFund(h.id,e.target.value)}>
            <option value="">Unmapped — choose approved fund</option>
            {approvedByProvider(h.provider,approvedFunds).map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
          {!h.mappedFundId&&proposals.find(p=>p.holding.id===h.id)?.match.kind==="suggested"&&
            <small className="omega-v3-match-hint">Possible: {proposals.find(p=>p.holding.id===h.id)?.match.suggestions[0]?.fundName} — review before selecting</small>}
          </td>
          <td>
            {holdingMappingStatus(h,approvedFunds)==="ready"
              ?(approvedFunds.find(f=>f.id===h.mappedFundId)?.profile?.Asset_Basis==="Client-Input"
                ?<span className="omega-v3-warn"><CheckCircle2 size={13}/> Matched · Client-input profile: verify</span>
                :<span className="omega-v3-good"><CheckCircle2 size={13}/> Matched · Profile ready</span>)
              :holdingMappingStatus(h,approvedFunds)==="mapped-unprofiled"
                ?<span className="omega-v3-warn"><CheckCircle2 size={13}/> Matched · Profile missing</span>
                :holdingMappingStatus(h,approvedFunds)==="missing-from-library"
                  ?<span className="omega-v3-warn"><AlertTriangle size={13}/> Fund no longer available</span>
                  :safePending.some(x=>x.holding.id===h.id)
                    ?<span className="omega-v3-good"><CheckCircle2 size={13}/> Ready to auto-match</span>
                    :<span className="omega-v3-warn"><AlertTriangle size={13}/>
                      {reviewPending.some(x=>x.holding.id===h.id)?"Review suggested fund":"Needs matching"}
                    </span>}
            {h.mappedFundId&&approvedFunds.some(f=>f.id===h.mappedFundId)&&<button
              className="omega-v3-mini-edit" type="button"
              onClick={(event)=>{event.stopPropagation();openFundEditor(h.mappedFundId);}}>
              {holdingMappingStatus(h,approvedFunds)==="mapped-unprofiled"?"Complete profile":"Edit profile"}
            </button>}
          </td>
        </tr>)}
        </tbody></table></div>:<div className="omega-v3-mapping-complete" role="status"><CheckCircle2 size={16}/> All {portfolio.holdings.length} holdings are matched. No further matching is required.</div>}
    </section>}
    {portfolio.holdings.length>0&&fundsLoaded&&<section className="panel padded omega-v3-section">
      <div className="omega-v3-section-head"><div>
        <span className="eyebrow">04 · PORTFOLIO LOOK-THROUGH</span><h2>Portfolio look-through &amp; published fund performance</h2>
        <p className="muted">The 14 December workbook values feed this portfolio view and the PDF. Workbook fields are stored separately from approved fund-profile data.</p>
      </div></div>
      <div className="omega-v3-look-grid">
        <div><h3>Asset allocation (% of portfolio)</h3><div className="table-scroll"><table className="data-table omega-v3-table omega-v3-look-table">
          <thead><tr><th>Asset class</th><th>Value</th><th>Allocation</th></tr></thead><tbody>
            {[["Equity",lookThrough.equity],["Bonds",lookThrough.bonds],["Property",lookThrough.property],["Alternatives",lookThrough.alts],["Cash / money market",lookThrough.cash],["Published Other",lookThrough.other],["Unclassified",lookThrough.unclassified]].map(([label,value])=><tr key={String(label)}>
              <td>{String(label)}</td><td className="omega-v3-money">{euro(Number(value))}</td><td>{pct(lookThrough.total?Number(value)/lookThrough.total*100:0)}</td></tr>)}
          </tbody></table></div></div>
        <div><h3>Workbook whole-fund regional mix</h3><div className="table-scroll"><table className="data-table omega-v3-table omega-v3-look-table">
          <thead><tr><th>Region</th><th>Value</th><th>Allocation</th></tr></thead><tbody>
            {lookThrough.portfolioRegions.map(region=><tr key={region.name}><td>{region.name}</td><td className="omega-v3-money">{euro(region.value)}</td><td>{pct(region.pct)}</td></tr>)}
            <tr><td>Not disclosed / unmatched</td><td className="omega-v3-money">{euro(lookThrough.unclassifiedPortfolioRegion)}</td><td>{pct(lookThrough.total?lookThrough.unclassifiedPortfolioRegion/lookThrough.total*100:0)}</td></tr>
          </tbody></table></div></div>
        <div><h3>Published fund returns</h3><div className="table-scroll"><table className="data-table omega-v3-table omega-v3-look-table">
          <thead><tr><th>Period</th><th>Weighted figure</th><th>Portfolio covered</th></tr></thead><tbody>
            {lookThrough.publishedReturns.map(item=><tr key={item.period}><td>{item.period}</td><td>{item.returnPct==null?"Not available":pct(item.returnPct)}</td><td>{pct(item.coveragePct)}</td></tr>)}
          </tbody></table></div><p className="omega-v3-profile-note">Indicative allocation-weighted averages of published fund returns; not a time-weighted client-portfolio return. Return basis: {lookThrough.portfolioReturnBasisStatus}.</p>
          <p className="omega-v3-profile-note">Weighted portfolio risk: {lookThrough.weightedPortfolioRisk==null?"Not available":lookThrough.weightedPortfolioRisk.toFixed(2)+" / 7"}; coverage {pct(lookThrough.portfolioRiskCoveragePct)}. Verified profile ratings take precedence, followed by third-party ratings (not provider verified), then workbook ratings. Third-party coverage {pct(lookThrough.total?lookThrough.thirdPartyRiskCovered/lookThrough.total*100:0)}; workbook fallback coverage {pct(lookThrough.total?lookThrough.workbookRiskCovered/lookThrough.total*100:0)}.</p></div>
        <div><h3>Largest sourced equity sectors (GICS)</h3><div className="table-scroll"><table className="data-table omega-v3-table omega-v3-look-table">
          <thead><tr><th>Sector</th><th>Portfolio value</th><th>% of equity</th></tr></thead><tbody>
            {lookThrough.sectors.slice(0,8).map(sector=><tr key={sector.name}><td>{sector.name}</td><td className="omega-v3-money">{euro(sector.value)}</td><td>{pct(sector.equityPct)}</td></tr>)}
          </tbody></table></div><p className="omega-v3-profile-note">Workbook “Sector Breakdown Detail” remains source text; it is not treated as GICS because it may include bonds and other asset classes.</p></div>
      </div>
      <p className="fineprint">Workbook Europe / US / Asia / Region Other figures use the source workbook’s whole-fund denominator. Equity-only regional and GICS look-through continues to use the fund profile data. Missing values are shown as undisclosed, not zero.</p>
      {portfolioWorkbookFunds.length>0&&<div className="omega-v3-workbook-details"><h3>Fund-level source detail, sector breakdown &amp; liquidity notes</h3>
        {portfolioWorkbookFunds.map(({fund,value,profile})=>{
          const riskEvidence=portfolioRiskEvidence(profile);
          return <article className="omega-v3-profile-note" key={fund.id}>
            <strong>{fund.provider} · {fund.name}</strong> — {euro(value)} held. Source asset total: {pct(profile.Portfolio_Asset_Total_Pct)}; workbook unclassified: {pct(profile.Portfolio_Unclassified_Pct)}; risk: {riskEvidence.selectedRating==null?"Not available":riskEvidence.selectedRating+"/7 "+riskEvidence.selectedSource}{riskEvidence.selectedRating!=null&&riskEvidence.workbookRating!=null&&riskEvidence.selectedRating!==riskEvidence.workbookRating?" · workbook reports "+riskEvidence.workbookRating+"/7 (conflict retained)":""}.
            {profile.Portfolio_Raw_Unclassified_Pct!=null&&profile.Portfolio_Raw_Unclassified_Pct!==profile.Portfolio_Unclassified_Pct&&<p><b>Source residual / adjustment:</b> {pct(profile.Portfolio_Raw_Unclassified_Pct)}. This source residual is retained for audit and is not treated as an asset holding. {profile.Portfolio_Asset_Adjustment_Notes??""}</p>}
            {profile.Portfolio_Regional_Breakdown_Detail&&<p><b>Regional breakdown detail:</b> {profile.Portfolio_Regional_Breakdown_Detail}</p>}
            {profile.Portfolio_Sector_Breakdown_Detail&&<p><b>Sector breakdown detail:</b> {profile.Portfolio_Sector_Breakdown_Detail}</p>}
            {profile.Portfolio_Analysis_Liquidity_Notes&&<p><b>Portfolio analysis &amp; liquidity notes:</b> {profile.Portfolio_Analysis_Liquidity_Notes}</p>}
            <p>Source: {profile.Portfolio_Source_File}, row {profile.Portfolio_Source_Row??"—"}; data received {profile.Portfolio_Data_Received_On??"—"}; return reporting date {profile.Portfolio_Return_Reporting_Date??"not stated"}; quote basis {profile.Portfolio_Return_Quote_Basis??"not stated"}. These source details are displayed as supplied and are not converted into GICS data.</p>
          </article>;
        })}
      </div>}
    </section>}
    <section className="pdf-document-section omega-report-pdf omega-v3-preview" id="v3-pdf-preview">
      <div className="pdf-toolbar"><div className="pdf-toolbar-label"><FileText size={18}/><div>
        <strong>Omega A4 report preview</strong><span>Original Omega PDF branding, with the condensed tables from your HTML.</span>
      </div></div><div className="pdf-toolbar-buttons">
        <button className="btn quiet" type="button" disabled={!canPdf||pdfBusy} onClick={generate}>
          <RefreshCw size={15}/>{pdfBusy?"Generating…":pdfUrl?"Refresh preview":"Generate preview"}
        </button>
        <button className="btn primary" type="button" disabled={!pdfUrl||pdfBusy} onClick={download}><ArrowDownToLine size={15}/> Download PDF</button>
        <button className="btn quiet" type="button" disabled={!portfolio.id||dirty||!canPdf||pdfBusy||savingReport}
          title={!portfolio.id||dirty?"Save the client portfolio first":undefined}
          onClick={saveReport}><Save size={15}/>{savingReport?"Saving…":"Save report to client"}</button>
      </div></div>
      {pdfUrl?<iframe className="pdf-document-frame" title="Omega portfolio performance PDF"
        src={pdfUrl+"#toolbar=0&navpanes=0&view=FitH"}/>:<div className="omega-report-pdf-empty">
        <FileText size={30}/><strong>{canPdf?"Ready to preview":"Upload and verify the workbook"}</strong>
        <span>{canPdf?"Generate the PDF to review the same file that will be downloaded.":"Client name, holdings and policy performance are required."}</span>
      </div>}
      <p className="pdf-document-note">Changing portfolio data or fund profiles clears the current PDF preview. Saved PDFs remain immutable and can be reopened later.</p>
      <div className="omega-v3-report-archive">
        <h3>Saved client reports {reports.length>0?"("+reports.length+")":""}</h3>
        {!portfolio.id?<p className="muted">Save a client portfolio to start its report history.</p>:
          reports.length===0?<p className="muted">No reports saved for this client yet.</p>:
          <div className="omega-v3-report-list">{reports.map(report=><div key={report.id} className="omega-v3-report-row">
            <div><strong>{V3_REPORT_FORMATS.find(format=>format.id===report.reportType)?.short??report.reportType}</strong>
              <small>{report.valuationDate+" · "+new Date(report.createdAt).toLocaleString("en-IE")}</small></div>
            <button type="button" className="btn quiet" onClick={()=>{if(urlRef.current){URL.revokeObjectURL(urlRef.current);urlRef.current=null;}
              setPdfUrl("/api/v3/reports/"+report.id);}}>Open saved PDF</button>
            <a className="btn quiet" href={"/api/v3/reports/"+report.id} download={report.filename}>Download</a>
          </div>)}</div>}
      </div>
    </section>
    {fundEditorOpen&&<V3FundEditor key={fundEditorSelected??"new"} funds={approvedFunds} selectedId={fundEditorSelected}
      onClose={()=>setFundEditorOpen(false)} onSaved={onFundSaved}/>}
  </section>;
}
