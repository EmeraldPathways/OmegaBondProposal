/**
 * V2 cutover guard. Never fall back to DATABASE_URL, which may still contain
 * the legacy V2 branch connection during cleanup.
 *
 * The Vercel Neon integration creates V2_NEON_NEW_URL for Production/Preview.
 * Only the independent Neon project created for Omega V2 is accepted.
 */
export const V2_VERCEL_PROJECT_ID = "prj_T1UBJImSQCF9K4OMppOOKBoSvTeO";
export const V2_NEON_EXPECTED_HOSTS = [
  "ep-shiny-sky-bgnavbf3.c-9.eu-central-1.aws.neon.tech",
  "ep-shiny-sky-bgnavbf3-pooler.c-9.eu-central-1.aws.neon.tech"
] as const;

export function isNewV2NeonUrl(value: string | undefined | null): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "postgresql:" || url.protocol === "postgres:") &&
      V2_NEON_EXPECTED_HOSTS.some(host => host === url.hostname) &&
      url.pathname === "/neondb" &&
      Boolean(url.username && url.password);
  } catch {
    return false;
  }
}

/**
 * Throws closed before any query if the new connection is missing, malformed
 * or targets the original V1/V2 Neon project.
 */
export function verifiedV2NeonUrl(): string {
  if (process.env.VERCEL_PROJECT_ID &&
      process.env.VERCEL_PROJECT_ID !== V2_VERCEL_PROJECT_ID) {
    throw new Error("V2 connection rejected: Vercel project identity mismatch.");
  }
  const value = process.env.V2_NEON_NEW_URL;
  if (!isNewV2NeonUrl(value)) {
    throw new Error("V2 database is not configured for the independent Neon project.");
  }
  return value!;
}
