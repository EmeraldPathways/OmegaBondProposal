"use client";

import React,{useEffect,useMemo,useRef,useState} from "react";
import {ArrowDownToLine,CheckCircle2,FileSpreadsheet,FileText,RefreshCw,Save,UploadCloud,AlertTriangle,Plus} from "lucide-react";

import {
  type V3Portfolio,type V3PortfolioSaved,type V3Holding,type V3Policy,
  portfolioAnalysis
} from "@/lib/v3-portfolio";

const today=()=>{
  const date=new Date();
  const local=new Date(date.getTime()-date.getTimezoneOffset()*60000);
  return local.toISOString().slice(0,10);
};
const empty=():V3Portfolio=>({clientName:"",valuationDate:today(),sourceFilename:"",
  holdings:[],policies:[]});
const euro=(n:number)=>new Intl.NumberFormat("en-IE",{style:"currency",currency:"EUR",minimumFractionDigits:2,maximumFractionDigits:2}).format(n);
const simple=(v:string)=>v.trim().toLowerCase().replace(/\s+/g," ");
type FundOption={id:string;provider:string;name:string};
const approvedByProvider=(provider:string,funds:FundOption[])=>
  funds.filter(f=>simple(f.provider)===simple(provider));
function exactMatch(holding:V3Holding,funds:FundOption[]){
  const found=approvedByProvider(holding.provider,funds).filter(f=>simple(f.name)===simple(holding.fundName));
  return found.length===1?found[0].id:null;
}
function Metric({label,value,detail}:{label:string;value:string;detail?:string}){
  return <div className="omega-v3-metric"><span>{label}</span><strong>{value}</strong>{detail&&<small>{detail}</small>}</div>;
}
export default function V3PerformanceWorkspace(){
  const [portfolio,setPortfolio]=useState<V3Portfolio>(empty);
  const [saved,setSaved]=useState<V3PortfolioSaved[]>([]);
  const [approvedFunds,setApprovedFunds]=useState<FundOption[]>([]);
  const [loading,setLoading]=useState(true);
  const [uploading,setUploading]=useState(false);
  const [saving,setSaving]=useState(false);
  const [status,setStatus]=useState("");
  const [onlyUnmapped,setOnlyUnmapped]=useState(false);
  const [pdfUrl,setPdfUrl]=useState<string|null>(null);
  const [pdfBusy,setPdfBusy]=useState(false);
  const urlRef=useRef<string|null>(null);
  const pdfAbort=useRef<AbortController|null>(null);
  const body=JSON.stringify(portfolio);
  const review=useMemo(()=>portfolioAnalysis(portfolio),[portfolio]);
  useEffect(()=>{
    let active=true;
    fetch("/api/v3/funds",{credentials:"same-origin",cache:"no-store"})
      .then(async r=>{const json=await r.json();if(!r.ok)throw new Error(json.error??"Could not load active funds.");return json as {funds:FundOption[]};})
      .then(j=>{if(active)setApprovedFunds(j.funds);})
      .catch(e=>{if(active)setStatus(e instanceof Error?e.message:"Fund library is unavailable.");});
    return()=>{active=false;};
  },[]);
  useEffect(()=>{
    if(!approvedFunds.length)return;
    setPortfolio(p=>({...p,holdings:p.holdings.map(h=>h.mappedFundId?h:{...h,mappedFundId:exactMatch(h,approvedFunds)})}));
  },[approvedFunds]);
  const mappedCount=portfolio.holdings.filter(h=>Boolean(h.mappedFundId)).length;
  const differences=Math.abs(review.difference)>.02||review.conflicts.length>0||review.orphanHoldings.length>0;
  const canPdf=portfolio.clientName.trim().length>0&&portfolio.holdings.length>0&&portfolio.policies.length>0&&Boolean(portfolio.valuationDate);
  const displayHoldings=onlyUnmapped?portfolio.holdings.filter(h=>!h.mappedFundId):portfolio.holdings;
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
  },[body]);
  function edit(changes:Partial<V3Portfolio>){setPortfolio(p=>({...p,...changes}));setStatus("Unsaved changes");}
  function newPortfolio(){setPortfolio(empty());setStatus("New unsaved portfolio");}
  function openPortfolio(id:string){
    const row=saved.find(r=>r.id===id);
    if(!row)return;
    setPortfolio(row);setStatus("Loaded saved portfolio");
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
      const holdings=(result.holdings as V3Holding[]).map(h=>({...h,mappedFundId:exactMatch(h,approvedFunds)}));
      const policies=result.policies as V3Policy[];
      // A new workbook is a new revision of the currently loaded case, if any.
      edit({holdings,policies,sourceFilename:result.sourceFilename,importedAt:new Date().toISOString()});
      setStatus("Imported "+holdings.length+" holdings and "+policies.length+" policies. "+
        (result.warnings?.length?result.warnings.length+" source warnings; review identifiers.":"Review matching and reconciliation before saving."));
    }catch(e){setStatus(e instanceof Error?e.message:"Workbook import failed.");}
    finally{setUploading(false);}
  }
  function mapFund(id:string,fundId:string){
    edit({holdings:portfolio.holdings.map(h=>h.id===id?{...h,mappedFundId:fundId||null}:h)});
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
      setSaved(previous=>[record,...previous.filter(p=>p.id!==record.id)]);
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
    a.href=pdfUrl;a.download="Omega-Portfolio-Performance.pdf";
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
        <label className="omega-v3-field"><span>Report format</span><select className="form-input" defaultValue="performance">
          <option value="performance">Performance &amp; Holdings (2 A4 pages)</option>
          <option disabled>Combined Look-Through (requires verified allocations)</option>
          <option disabled>Sector &amp; Policy (requires sector evidence)</option>
          <option disabled>Region &amp; Top 10 (requires verified holdings)</option>
          <option disabled>Full Dossier (requires look-through validation)</option>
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
        <p className="omega-v3-hint">Withdrawal totals come from the Performance sheet. Review and amend figures in the policy table below.</p>
        <div className="omega-v3-upload-stat"><UploadCloud size={22}/>
          <div><strong>{portfolio.policies.length} policies</strong>
            <small>{portfolio.policies.length?"Invested, withdrawn and current-value columns loaded":"Waiting for the Performance worksheet"}</small></div>
        </div>
        <p className="omega-v3-hint">Individual transaction dates are not supplied by this workbook. The report therefore displays euro gains, not an unsupported cumulative percentage.</p>
      </section>
    </div>
    {portfolio.holdings.length>0&&<section className="panel padded omega-v3-section">
      <div className="omega-v3-section-head"><div>
        <span className="eyebrow">03 · FUND MATCHING</span><h2>Fund matching &amp; verification</h2>
        <p className="muted">Only exact provider/fund names from the active Omega fund database are matched automatically. Confirm other holdings manually.</p>
      </div><div className="omega-v3-mapping-tools">
        <span className={mappedCount===portfolio.holdings.length?"omega-v3-good":"omega-v3-warn"}>
          {mappedCount} / {portfolio.holdings.length} mapped</span>
        <label className="omega-v3-checkbox"><input type="checkbox" checked={onlyUnmapped} onChange={e=>setOnlyUnmapped(e.target.checked)}/> Show unmapped only</label>
      </div></div>
      <div className="table-scroll"><table className="data-table omega-v3-table">
        <thead><tr><th>Schedule fund</th><th>Provider</th><th>Policy</th><th>Owner</th><th>Holding value</th><th>Omega fund library</th><th>Status</th></tr></thead>
        <tbody>{displayHoldings.map(h=><tr key={h.id}>
          <td><b>{h.fundName}</b></td><td>{h.provider}</td><td>{h.policyNumber||"Unconfirmed"}</td>
          <td>{h.owner}</td><td className="omega-v3-money">{euro(h.value)}</td>
          <td><select className="form-input" aria-label={"Map "+h.fundName} value={h.mappedFundId??""}
            onChange={e=>mapFund(h.id,e.target.value)}>
            <option value="">Unmapped — choose approved fund</option>
            {approvedByProvider(h.provider,approvedFunds).map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
          </select></td>
          <td>{h.mappedFundId?<span className="omega-v3-good"><CheckCircle2 size={13}/> Matched</span>:<span className="omega-v3-warn"><AlertTriangle size={13}/> Review</span>}</td>
        </tr>)}
        {!displayHoldings.length&&<tr><td colSpan={7}>All holdings are mapped.</td></tr>}
        </tbody></table></div>
    </section>}
    <section className="panel padded omega-v3-section">
      <div className="omega-v3-section-head"><div>
        <span className="eyebrow">04 · ACTUAL PERFORMANCE</span>
        <h2>Portfolio performance</h2><p className="muted">Withdrawals are incorporated here. Amounts are sourced from the workbook and any subsequent manual corrections.</p>
      </div></div>
      <div className="omega-v3-metrics">
        <Metric label="Total invested" value={euro(review.invested)}/>
        <Metric label="Total withdrawn" value={euro(review.withdrawn)}/>
        <Metric label="Net invested" value={euro(review.netInvested)}/>
        <Metric label="Current policy value" value={euro(review.portfolioValue)}/>
        <Metric label="Euro gain / loss" value={euro(review.gain)} detail="Not a cash-flow-adjusted percentage"/>
      </div>
      {portfolio.policies.length>0?<div className="table-scroll"><table className="data-table omega-v3-table">
        <thead><tr><th>Provider</th><th>Policy number</th><th>Type</th><th>Owner</th><th>Invested (€)</th><th>Withdrawn (€)</th><th>Current value (€)</th><th>Gain / loss</th><th>Holdings difference</th></tr></thead>
        <tbody>{review.policyRows.map(p=><tr key={p.id}>
          <td><b>{p.provider}</b></td><td>{p.policyNumber||"Unconfirmed"}</td>
          <td>{p.policyType}</td><td>{p.owner}</td>
          <td><input aria-label={"Invested for "+p.policyNumber} className="form-input omega-v3-number" type="number" min="0" step="0.01" value={p.invested} onChange={e=>editPolicy(p.id,{invested:Number(e.target.value)})}/></td>
          <td><input aria-label={"Withdrawn for "+p.policyNumber} className="form-input omega-v3-number" type="number" min="0" step="0.01" value={p.withdrawn} onChange={e=>editPolicy(p.id,{withdrawn:Number(e.target.value)})}/></td>
          <td><input aria-label={"Current value for "+p.policyNumber} className="form-input omega-v3-number" type="number" min="0" step="0.01" value={p.currentValue} onChange={e=>editPolicy(p.id,{currentValue:Number(e.target.value)})}/></td>
          <td className="omega-v3-money">{euro(p.gain)}</td>
          <td className="omega-v3-money">{p.difference===null?"No matching holdings":euro(p.difference)}</td>
        </tr>)}</tbody>
        <tfoot><tr><th colSpan={4}>TOTAL · {portfolio.policies.length} policies</th>
          <th className="omega-v3-money">{euro(review.invested)}</th><th className="omega-v3-money">{euro(review.withdrawn)}</th>
          <th className="omega-v3-money">{euro(review.portfolioValue)}</th>
          <th className="omega-v3-money">{euro(review.gain)}</th><th></th>
        </tr></tfoot>
      </table></div>:<p className="omega-v3-empty">Upload a Holdings + Performance workbook to populate the condensed policy table.</p>}
      {portfolio.holdings.length>0&&<div className={differences?"omega-v3-reconcile omega-v3-reconcile-warn":"omega-v3-reconcile"}>
        {differences?<AlertTriangle size={18}/>:<CheckCircle2 size={18}/>}
        <div><strong>{differences?"Reconciliation required":"Holdings and policy balances reconcile"}</strong>
          <p>Holdings total {euro(review.holdingsTotal)} · Performance-sheet balance {euro(review.portfolioValue)}
          · Difference {euro(review.difference)}. {review.conflicts.length} policy-level variances; {review.orphanHoldings.length} unmatched holding rows.</p>
        </div></div>}
      <p className="fineprint">Net euro gain = current policy value − (total invested − total withdrawn). The workbook does not contain dated contributions and withdrawals or opening and closing values for an arbitrary period. Modified Dietz cumulative returns are therefore withheld until those source records are supplied.</p>
    </section>
    <section className="pdf-document-section omega-report-pdf omega-v3-preview" id="v3-pdf-preview">
      <div className="pdf-toolbar"><div className="pdf-toolbar-label"><FileText size={18}/><div>
        <strong>Omega A4 report preview</strong><span>Original Omega PDF branding, with the condensed tables from your HTML.</span>
      </div></div><div className="pdf-toolbar-buttons">
        <button className="btn quiet" type="button" disabled={!canPdf||pdfBusy} onClick={generate}>
          <RefreshCw size={15}/>{pdfBusy?"Generating…":pdfUrl?"Refresh preview":"Generate preview"}
        </button>
        <button className="btn primary" type="button" disabled={!pdfUrl||pdfBusy} onClick={download}><ArrowDownToLine size={15}/> Download PDF</button>
      </div></div>
      {pdfUrl?<iframe className="pdf-document-frame" title="Omega portfolio performance PDF"
        src={pdfUrl+"#toolbar=0&navpanes=0&view=FitH"}/>:<div className="omega-report-pdf-empty">
        <FileText size={30}/><strong>{canPdf?"Ready to preview":"Upload and verify the workbook"}</strong>
        <span>{canPdf?"Generate the PDF to review the same file that will be downloaded.":"Client name, holdings and policy performance are required."}</span>
      </div>}
      <p className="pdf-document-note">Changing any portfolio figure clears the previous PDF preview. The source workbook is not stored by the importer.</p>
    </section>
  </section>;
}
