import test from "node:test";
import assert from "node:assert/strict";
import {
  isNewV2NeonUrl,configuredV2NeonUrl,verifiedV2NeonUrl,V2_VERCEL_PROJECT_ID
} from "../src/lib/server/v2-neon-config";
import {v2DatabaseGuard} from "../src/lib/v2-investment-schema";

const target="postgresql://test:fictional-pass@ep-shiny-sky-bgnavbf3-pooler.c-9.eu-central-1.aws.neon.tech/neondb?sslmode=require";
const oldV2="postgresql://test:fictional-pass@ep-royal-flower-b9y4wcvp-pooler.c-7.eu-central-1.aws.neon.tech/neondb?sslmode=require";
const v1="postgresql://test:fictional-pass@ep-other-main.c-7.eu-central-1.aws.neon.tech/neondb?sslmode=require";
test("Cutover accepts only the new independent Neon project",()=>{
  assert.equal(isNewV2NeonUrl(target),true);
  assert.equal(isNewV2NeonUrl(target.replace("-pooler.",".")),true);
  assert.equal(isNewV2NeonUrl(oldV2),false);
  assert.equal(isNewV2NeonUrl(v1),false);
  assert.equal(isNewV2NeonUrl(target.replace("/neondb","/otherdb")),false);
  assert.equal(isNewV2NeonUrl(""),false);
});
test("Cutover does not fall back to the old DATABASE_URL",()=>{
  // Test in a clean environment: Vercel Preview may already supply a
  // differently suffixed V2_NEON_NEW_*URL connection.
  const keys=[...new Set([
    ...Object.keys(process.env).filter(key=>key.startsWith("V2_NEON_NEW")),
    "VERCEL_PROJECT_ID","V2_NEON_NEW_URL","DATABASE_URL"
  ])];
  const previous=keys.map(key=>process.env[key]);
  keys.forEach(key=>delete process.env[key]);
  try{
    process.env.VERCEL_PROJECT_ID=V2_VERCEL_PROJECT_ID;
    delete process.env.V2_NEON_NEW_URL;
    process.env.DATABASE_URL=oldV2;
    assert.equal(v2DatabaseGuard(),false);
    assert.throws(()=>verifiedV2NeonUrl(),/independent Neon project/);
    process.env.V2_NEON_NEW_URL=target;
    assert.equal(v2DatabaseGuard(),true);
    assert.equal(verifiedV2NeonUrl(),target);
    process.env.VERCEL_PROJECT_ID="prj_not_omega_v2";
    assert.equal(v2DatabaseGuard(),false);
    assert.throws(()=>verifiedV2NeonUrl(),/identity mismatch/);
  }finally{
    keys.forEach((key,i)=>{if(previous[i]===undefined)delete process.env[key];else process.env[key]=previous[i];});
  }
});

test("Marketplace custom-prefix variants are accepted only for the new Neon host",()=>{
  assert.equal(configuredV2NeonUrl({V2_NEON_NEW_DATABASE_URL:target}),target);
  assert.equal(configuredV2NeonUrl({V2_NEON_NEW_POSTGRES_URL:target}),target);
  assert.equal(configuredV2NeonUrl({V2_NEON_NEW_URL:oldV2}),null);
  assert.equal(configuredV2NeonUrl({DATABASE_URL:oldV2}),null);
  assert.equal(configuredV2NeonUrl({DATABASE_URL:target}),target);
});
