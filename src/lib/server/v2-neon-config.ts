/**
 * V2 cutover guard. Never accept the legacy V1/V2-old DATABASE_URL.
 *
 * Neon Marketplace may choose a URL suffix for a custom prefix. Any accepted
 * connection must point to the exact independent V2 compute host.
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
 * Find the integration's URL regardless of the exact URL suffix created by
 * Vercel. No host except the independently verified V2 Neon compute is accepted.
 */
export function configuredV2NeonUrl(env: NodeJS.ProcessEnv = process.env): string | null {
  const keys = [
    "V2_NEON_NEW_URL",
    ...Object.keys(env).filter(key => /^V2_NEON_NEW.*(?:URL|URI)$/i.test(key)),
    "DATABASE_URL" // accepted ONLY when it points at the new independent project
  ];
  for (const key of new Set(keys)) {
    const value = env[key];
    if (isNewV2NeonUrl(value)) return value!;
  }
  return null;
}

/**
 * Throws closed before querying if the new connection is missing or incorrect.
 */
export function verifiedV2NeonUrl(): string {
  if (process.env.VERCEL_PROJECT_ID &&
      process.env.VERCEL_PROJECT_ID !== V2_VERCEL_PROJECT_ID) {
    throw new Error("V2 connection rejected: Vercel project identity mismatch.");
  }
  const value = configuredV2NeonUrl();
  if (!value) {
    throw new Error("V2 database is not configured for the independent Neon project.");
  }
  return value;
}
