import React from "react";
import {Document,Page,View,Text,StyleSheet,Svg,Path} from "@react-pdf/renderer";
import {OMEGA_LOGO_PATHS} from "@/lib/branding/omega-logo-paths";
import {portfolioAnalysis,type V3Portfolio} from "@/lib/v3-portfolio";

const C={wine:"#671E27",gold:"#988B54",ink:"#31342F",muted:"#72766F",pale:"#F7F6F2",border:"#E4E3DE",white:"#FFFFFF"};
const style=StyleSheet.create({
  page:{backgroundColor:C.white,paddingTop:36,paddingBottom:56,paddingHorizontal:36,fontFamily:"Helvetica",fontSize:8,color:C.ink},
  banner:{backgroundColor:C.wine,borderRadius:6,height:49,paddingHorizontal:14,justifyContent:"center"},
  eyebrow:{color:C.gold,fontSize:7.8,letterSpacing:1.1,fontFamily:"Helvetica-Bold",marginTop:14},
  title:{fontFamily:"Times-Roman",fontSize:25,color:C.wine,marginTop:5,marginBottom:6},
  subtitle:{color:C.muted,fontSize:8,lineHeight:1.4},
  sectionTitle:{fontFamily:"Times-Roman",fontSize:16,color:C.wine,marginTop:17,marginBottom:9},
  metrics:{flexDirection:"row",flexWrap:"wrap",gap:6,marginTop:12},
  metric:{width:"19%",borderWidth:.6,borderColor:C.border,borderRadius:5,padding:7,minHeight:52,backgroundColor:C.pale},
  metricLabel:{fontSize:6.7,color:C.muted,marginBottom:7},
  metricValue:{fontSize:10,fontFamily:"Helvetica-Bold",color:C.wine},
  head:{flexDirection:"row",backgroundColor:"#F3F2EE",borderBottomColor:C.border,borderBottomWidth:.6,paddingHorizontal:4,paddingVertical:5},
  row:{flexDirection:"row",borderBottomColor:C.border,borderBottomWidth:.4,paddingHorizontal:4,paddingVertical:2,minHeight:15},
  th:{fontSize:6.25,fontFamily:"Helvetica-Bold",color:C.muted},
  td:{fontSize:6.45,color:C.ink,lineHeight:1.24},
  note:{fontSize:7.1,color:C.muted,lineHeight:1.45,marginTop:9},
  warning:{marginTop:10,padding:9,backgroundColor:"#FAF4F2",borderRadius:5},
  footer:{position:"absolute",left:36,right:36,bottom:22,flexDirection:"row",justifyContent:"space-between",
    borderTopColor:C.border,borderTopWidth:.6,paddingTop:7},
  footerText:{fontSize:6.9,color:C.muted}
});
const euro=(n:number)=>new Intl.NumberFormat("en-IE",{style:"currency",currency:"EUR",minimumFractionDigits:2,maximumFractionDigits:2}).format(n);
function Logo(){return <Svg width={125} height={33} viewBox="0 0 1024 266">
  {OMEGA_LOGO_PATHS.map((d,i)=><Path key={i} d={d} fill="#FFFFFF" fillRule="evenodd"/>)}
</Svg>;}
function Footer(){return <View style={style.footer} fixed>
  <Text style={style.footerText}>OFM Financial Ltd T/A Omega Financial Management · regulated by the Central Bank of Ireland</Text>
  <Text style={style.footerText} render={({pageNumber,totalPages})=>String(pageNumber)+" / "+String(totalPages)}/>
</View>;}
function Heading({title,subtitle}:{title:string;subtitle:string}){return <>
  <View style={style.banner}><Logo/></View>
  <Text style={style.eyebrow}>CLIENT INVESTMENT REPORT · ACTUAL HOLDINGS</Text>
  <Text style={style.title}>{title}</Text>
  <Text style={style.subtitle}>{subtitle}</Text>
</>;}
function Metric({label,value}:{label:string;value:string}){return <View style={style.metric}>
  <Text style={style.metricLabel}>{label}</Text><Text style={style.metricValue}>{value}</Text>
</View>;}
const cols=[["Provider","14%"],["Policy number","15%"],["Type","17%"],
  ["Owner","12%"],["Invested","11%"],["Withdrawn","10%"],["Balance","11%"],["Gain","10%"]] as const;
const c2=[["Provider","13%"],["Policy","17%"],["Fund holding","46%"],["Value","15%"],["Mapped","9%"]] as const;
export default function V3PerformancePdf({portfolio}:{portfolio:V3Portfolio}){
  const a=portfolioAnalysis(portfolio);
  const title=portfolio.clientName||"Client investment portfolio";
  const subtitle="Client: "+title+" · Valuation date: "+portfolio.valuationDate+" · Source: "+(portfolio.sourceFilename||"Imported workbook");
  const haveMismatch=Math.abs(a.difference)>.02||a.conflicts.length>0||a.orphanHoldings.length>0;
  const byProvider=new Map<string,{provider:string,count:number,invested:number,withdrawn:number,current:number,gain:number}>();
  for(const p of a.policyRows){
    const x=byProvider.get(p.provider)??{provider:p.provider,count:0,invested:0,withdrawn:0,current:0,gain:0};
    x.count++;x.invested+=p.invested;x.withdrawn+=p.withdrawn;x.current+=p.currentValue;x.gain+=p.gain;
    byProvider.set(p.provider,x);
  }
  return <Document author="Omega Financial Management" title="Omega Client Portfolio Performance">
    <Page size="A4" wrap style={style.page}>
      <Heading title="Investment Performance Report" subtitle={subtitle}/>
      <View style={style.metrics}>
        <Metric label="Total invested" value={euro(a.invested)}/>
        <Metric label="Withdrawals" value={euro(a.withdrawn)}/>
        <Metric label="Net invested" value={euro(a.netInvested)}/>
        <Metric label="Current value" value={euro(a.portfolioValue)}/>
        <Metric label="Net euro gain / loss" value={euro(a.gain)}/>
      </View>
      <Text style={style.sectionTitle}>Policy performance overview</Text>
      <View style={style.head}>{cols.map(([l,w])=><Text key={l} style={[style.th,{width:w,textAlign:["Invested","Withdrawn","Balance","Gain"].includes(l)?"right":"left"}]}>{l}</Text>)}</View>
      {a.policyRows.map((p,i)=><View key={p.id||i} style={style.row} wrap={false}>
        <Text style={[style.td,{width:"14%"}]}>{p.provider}</Text>
        <Text style={[style.td,{width:"15%"}]}>{p.policyNumber||"Unconfirmed"}</Text>
        <Text style={[style.td,{width:"17%"}]}>{p.policyType}</Text>
        <Text style={[style.td,{width:"12%"}]}>{p.owner}</Text>
        <Text style={[style.td,{width:"11%",textAlign:"right"}]}>{euro(p.invested)}</Text>
        <Text style={[style.td,{width:"10%",textAlign:"right"}]}>{euro(p.withdrawn)}</Text>
        <Text style={[style.td,{width:"11%",textAlign:"right"}]}>{euro(p.currentValue)}</Text>
        <Text style={[style.td,{width:"10%",textAlign:"right"}]}>{euro(p.gain)}</Text>
      </View>)}
      <View style={[style.row,{backgroundColor:C.pale,paddingVertical:7}]} wrap={false}>
        <Text style={[style.th,{width:"58%"}]}>TOTAL · {portfolio.policies.length} POLICIES</Text>
        <Text style={[style.th,{width:"11%",textAlign:"right"}]}>{euro(a.invested)}</Text>
        <Text style={[style.th,{width:"10%",textAlign:"right"}]}>{euro(a.withdrawn)}</Text>
        <Text style={[style.th,{width:"11%",textAlign:"right"}]}>{euro(a.portfolioValue)}</Text>
        <Text style={[style.th,{width:"10%",textAlign:"right"}]}>{euro(a.gain)}</Text>
      </View>
      <Text style={style.sectionTitle}>Summary by provider</Text>
      <View style={style.head}>
        {(["Provider","Policies","Invested","Withdrawn","Current balance","Gain / loss"] as const)
          .map((h,i)=><Text key={h} style={[style.th,{width:["21%","11%","18%","17%","18%","15%"][i],textAlign:i>1?"right":"left"}]}>{h}</Text>)}
      </View>
      {Array.from(byProvider.values()).map(x=><View key={x.provider} style={style.row} wrap={false}>
        <Text style={[style.td,{width:"21%"}]}>{x.provider}</Text><Text style={[style.td,{width:"11%"}]}>{x.count}</Text>
        <Text style={[style.td,{width:"18%",textAlign:"right"}]}>{euro(x.invested)}</Text>
        <Text style={[style.td,{width:"17%",textAlign:"right"}]}>{euro(x.withdrawn)}</Text>
        <Text style={[style.td,{width:"18%",textAlign:"right"}]}>{euro(x.current)}</Text>
        <Text style={[style.td,{width:"15%",textAlign:"right"}]}>{euro(x.gain)}</Text>
      </View>)}
      {haveMismatch&&<View style={style.warning} wrap={false}><Text style={{fontSize:7.2,color:C.wine,fontFamily:"Helvetica-Bold"}}>Reconciliation requires review</Text>
        <Text style={style.note}>The holdings and policy-current-value totals differ by {euro(a.difference)}. Policy-level differences: {a.conflicts.length}; unmatched holdings: {a.orphanHoldings.length}. Do not describe the report as reconciled until these differences are resolved.</Text>
      </View>}
      <Text style={style.note}>The workbook provides summary invested and withdrawn amounts but not individual cash-flow dates. Euro gain / loss = current value − invested + withdrawn. No cumulative or annualised investment percentage is reported without the dated cash-flow evidence required for an appropriate calculation.</Text>
      <Footer/>
    </Page>
    <Page size="A4" wrap style={style.page}>
      <Heading title="Fund Holdings Schedule" subtitle={subtitle}/>
      <View style={style.metrics}>
        <Metric label="Fund holdings" value={String(portfolio.holdings.length)}/>
        <Metric label="Holdings total" value={euro(a.holdingsTotal)}/>
        <Metric label="Policy balance total" value={euro(a.portfolioValue)}/>
        <Metric label="Reconciliation difference" value={euro(a.difference)}/>
        <Metric label="Mapped holdings" value={String(portfolio.holdings.filter(x=>x.mappedFundId).length)}/>
      </View>
      <Text style={style.sectionTitle}>Detailed holdings</Text>
      <View style={style.head}>{c2.map(([name,width],i)=><Text key={name} style={[style.th,{width,textAlign:i===3?"right":"left"}]}>{name}</Text>)}</View>
      {portfolio.holdings.map((h,i)=><View key={h.id||i} style={style.row} wrap={false}>
        <Text style={[style.td,{width:"13%"}]}>{h.provider}</Text>
        <Text style={[style.td,{width:"17%"}]}>{h.policyNumber||"Unconfirmed"}</Text>
        <Text style={[style.td,{width:"46%"}]}>{h.fundName}</Text>
        <Text style={[style.td,{width:"15%",textAlign:"right"}]}>{euro(h.value)}</Text>
        <Text style={[style.td,{width:"9%"}]}>{h.mappedFundId?"Yes":"Review"}</Text>
      </View>)}
      <View style={[style.row,{backgroundColor:C.pale,paddingVertical:7}]} wrap={false}>
        <Text style={[style.th,{width:"85%"}]}>TOTAL HOLDINGS VALUE</Text>
        <Text style={[style.th,{width:"15%",textAlign:"right"}]}>{euro(a.holdingsTotal)}</Text>
      </View>
      <Text style={style.note}>Fund name mapping confirms a record in the Omega fund library; it does not independently verify security-level look-through or the client's fund return. Geographic/sector allocations are not estimated where suitable underlying evidence is unavailable.</Text>
      <Footer/>
    </Page>
  </Document>;
}
