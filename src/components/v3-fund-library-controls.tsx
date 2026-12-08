"use client";

import React,{useEffect,useState} from "react";
import {Plus,Settings2} from "lucide-react";
import V3FundEditor from "@/components/v3-fund-editor";
import type {FundEntry} from "@/lib/v3-fund-profiles";

export default function V3FundLibraryControls(){
 const [funds,setFunds]=useState<FundEntry[]>([]);
 const [active,setActive]=useState(false);
 const [selected,setSelected]=useState<string|null>(null);
 const [message,setMessage]=useState("");
 useEffect(()=>{
  let mounted=true;
  fetch("/api/v3/funds",{credentials:"same-origin",cache:"no-store"})
   .then(async r=>{const json=await r.json();if(!r.ok)throw Error(json.error??"Could not load V3 fund profiles.");return json as {funds:FundEntry[]};})
   .then(r=>{if(mounted)setFunds(r.funds);})
   .catch(err=>{if(mounted)setMessage(err instanceof Error?err.message:"Could not load profiles.");});
  return()=>{mounted=false;};
 },[]);
 function saved(entry:FundEntry){
  setFunds(rows=>[...rows.filter(x=>x.id!==entry.id),entry].sort((a,b)=>(a.provider+a.name).localeCompare(b.provider+b.name)));
  setActive(false);setMessage(entry.name+" saved in the V2 fund profile library.");
 }
 return <section className="panel padded omega-v3-library-control">
  <div className="omega-v3-section-head"><div>
   <span className="eyebrow">V3 LOOK-THROUGH FUND PROFILES</span>
   <h2>Manage asset mix, regions, GICS and Top-10 companies</h2>
   <p className="muted">Edit an existing approved fund or add a new custom fund. This profile data powers the V3 client look-through PDFs.</p>
  </div><button className="btn primary" type="button" onClick={()=>{setSelected(null);setActive(true);}}>
   <Plus size={16}/> Add new fund
  </button></div>
  <div className="omega-v3-actions">
   <label className="omega-v3-field omega-v3-saved"><span>Choose fund to edit</span>
    <select value={selected??""} className="form-input" onChange={e=>setSelected(e.target.value||null)}>
     <option value="">Select a fund</option>
     {funds.map(f=><option key={f.id} value={f.id}>{f.provider+" · "+f.name+(f.profile?" ✓":"")}</option>)}
    </select>
   </label>
   <button type="button" className="btn quiet" disabled={!selected} onClick={()=>setActive(true)}><Settings2 size={16}/> Edit fund</button>
   <span className="muted" style={{fontSize:12}}>{funds.filter(f=>f.profile).length} profiled / {funds.length} library funds</span>
  </div>
  {message&&<p role="status" className="omega-v3-status">{message}</p>}
  {active&&<V3FundEditor funds={funds} selectedId={selected} onClose={()=>setActive(false)} onSaved={saved}/>}
 </section>;
}
