/**
 * Five independently selectable Omega A4 performance report layouts.
 * Historical portfolio reportMode values ("dossier" and "performance") remain valid.
 */
export const V3_REPORT_FORMATS=[
 {id:"performance",label:"Performance & Holdings (2 A4 pages)",short:"Performance & Holdings",slug:"Performance",pages:2},
 {id:"combined",label:"Combined Look-Through (2 A4 pages)",short:"Combined Look-Through",slug:"Combined-Look-Through",pages:2},
 {id:"sector_policy",label:"Sector & Policy (2 A4 pages)",short:"Sector & Policy",slug:"Sector-and-Policy",pages:2},
 {id:"region_top10",label:"Region & Top 10 (2 A4 pages)",short:"Region & Top 10",slug:"Region-and-Top-10",pages:2},
 {id:"dossier",label:"Full Dossier (4 A4 pages)",short:"Full Dossier",slug:"Full-Dossier",pages:4}
] as const;
export type V3ReportMode=(typeof V3_REPORT_FORMATS)[number]["id"];
export function reportFormat(mode:V3ReportMode|undefined){
 return V3_REPORT_FORMATS.find(row=>row.id===mode)??V3_REPORT_FORMATS[4];
}
export function reportFilename(mode:V3ReportMode|undefined,valuationDate:string){
 return "Omega-"+reportFormat(mode).slug+"-"+valuationDate+".pdf";
}
