import { neon } from "@neondatabase/serverless";
import { verifiedV2NeonUrl, V2_VERCEL_PROJECT_ID } from "../src/lib/server/v2-neon-config";

/**
 * Pre-release gate: refuse to build V2 against V1 or the former V2 branch.
 * Never log credentials, connection strings or client data.
 */
let validationStage = "project-identity";
async function main() {
  if (!process.env.VERCEL_ENV) {
    console.log("[V2 Neon cutover] Local build; live database probe skipped.");
    return;
  }
  if (process.env.VERCEL_PROJECT_ID !== V2_VERCEL_PROJECT_ID) {
    throw new Error("[V2 Neon cutover] Incorrect Vercel project identity.");
  }
  validationStage = "new-neon-environment-variable";
  const connection = verifiedV2NeonUrl();
  validationStage = "new-neon-database-connection";
  const sql = neon(connection);
  const rows = await sql`SELECT
    (SELECT count(*)::int FROM information_schema.tables
      WHERE table_schema='public' AND table_type='BASE TABLE') AS tables,
    (SELECT count(*)::int FROM public.imports) AS imports,
    (SELECT count(*)::int FROM public.fund_price_points) AS price_points,
    to_regclass('public.v2_investment_cases') IS NOT NULL AS investment_cases,
    to_regclass('public.v3_portfolio_imports') IS NOT NULL AS v3_portfolios,
    to_regclass('public.v3_fund_profiles') IS NOT NULL AS v3_fund_profiles,
    to_regclass('public.v3_report_snapshots') IS NOT NULL AS v3_saved_reports
  `;
  validationStage = "schema-and-copied-records";
  const result = rows[0];
  if (Number(result?.tables) < 31 ||
      Number(result?.imports) < 108 ||
      Number(result?.price_points) < 6314 ||
      !result?.investment_cases || !result?.v3_portfolios ||
      !result?.v3_fund_profiles || !result?.v3_saved_reports) {
    throw new Error("[V2 Neon cutover] Destination schema/data verification failed.");
  }
  console.log("[V2 Neon cutover] Independent project verified: V2/V3 tables, imported files and fund prices present.");
}
main().catch(() => {
  // Avoid printing driver errors containing the database URL or sensitive details.
  console.error("[V2 Neon cutover] Verification failed at: " + validationStage + ". No database credentials logged; Production remains on the previous deployment.");
  process.exitCode = 1;
});
