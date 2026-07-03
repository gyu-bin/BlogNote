/**
 * Supabase 프로젝트 자동 설정
 *
 * 사용법:
 *   SUPABASE_ACCESS_TOKEN=sbp_xxx node scripts/setup-supabase.mjs
 *
 * 토큰 발급: https://supabase.com/dashboard/account/tokens
 */
import { readFileSync, writeFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { createClient } from "@supabase/supabase-js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const PROJECT_REF = "gyjfekhtebuywthvlqqb";
const API_BASE = "https://api.supabase.com/v1";

const token = process.env.SUPABASE_ACCESS_TOKEN?.trim();

function loadEnvLocal() {
  const path = join(root, ".env.local");
  const content = readFileSync(path, "utf8");
  const lines = content.split("\n");
  const env = {};
  for (const line of lines) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (m) env[m[1].trim()] = m[2].trim();
  }
  return { path, lines, env };
}

function setEnvValue(lines, key, value) {
  let found = false;
  const next = lines.map((line) => {
    if (line.startsWith(`${key}=`)) {
      found = true;
      return `${key}=${value}`;
    }
    return line;
  });
  if (!found) next.push(`${key}=${value}`);
  return next;
}

async function api(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    throw new Error(
      typeof data === "object" && data?.message
        ? data.message
        : `API ${res.status}: ${text}`
    );
  }
  return data;
}

function pickKeys(keys) {
  const list = Array.isArray(keys) ? keys : [];
  let anon = null;
  let serviceRole = null;
  let publishable = null;
  let secret = null;

  for (const k of list) {
    const name = (k.name ?? "").toLowerCase();
    const type = (k.type ?? k.api_key_type ?? "").toLowerCase();
    const value = k.api_key ?? k.key ?? k.token;

    if (!value) continue;

    if (type === "anon" || name === "anon" || name.includes("anon")) {
      anon = value;
    }
    if (
      type === "service_role" ||
      name === "service_role" ||
      name.includes("service")
    ) {
      serviceRole = value;
    }
    if (type === "publishable") publishable = value;
    if (type === "secret") secret = value;
  }

  return {
    anon: anon ?? publishable,
    serviceRole: serviceRole ?? secret,
  };
}

async function fetchApiKeys() {
  try {
    const keys = await api(
      `/projects/${PROJECT_REF}/api-keys?reveal=true`
    );
    return pickKeys(keys);
  } catch {
    const legacy = await api(`/projects/${PROJECT_REF}/api-keys/legacy`);
    return pickKeys(legacy);
  }
}

async function applySchema() {
  const sql = readFileSync(join(root, "supabase/schema.sql"), "utf8");
  await api(`/projects/${PROJECT_REF}/database/query`, {
    method: "POST",
    body: JSON.stringify({ query: sql }),
  });
}

async function testConnection(url, anon) {
  const supabase = createClient(url, anon);
  const { error } = await supabase.from("events").select("id").limit(1);
  if (error) throw new Error(error.message);
}

async function main() {
  console.log(`Supabase 프로젝트: ${PROJECT_REF}\n`);

  if (!token) {
    console.log(`❌ SUPABASE_ACCESS_TOKEN 이 필요합니다.

1. https://supabase.com/dashboard/account/tokens 에서 토큰 생성
2. 아래 명령 실행:

   SUPABASE_ACCESS_TOKEN=sbp_xxx node scripts/setup-supabase.mjs

또는 수동 설정:
- API 키: https://supabase.com/dashboard/project/${PROJECT_REF}/settings/api
- SQL: https://supabase.com/dashboard/project/${PROJECT_REF}/sql/new
  → supabase/schema.sql 내용 붙여넣기
`);
    process.exit(1);
  }

  console.log("1/3 API 키 조회 중...");
  const { anon, serviceRole } = await fetchApiKeys();
  if (!anon) {
    throw new Error("anon/publishable 키를 찾지 못했습니다.");
  }

  const url = `https://${PROJECT_REF}.supabase.co`;
  const { path, lines } = loadEnvLocal();
  let updated = setEnvValue(lines, "NEXT_PUBLIC_SUPABASE_URL", url);
  updated = setEnvValue(updated, "NEXT_PUBLIC_SUPABASE_ANON_KEY", anon);
  if (serviceRole) {
    updated = setEnvValue(updated, "SUPABASE_SERVICE_ROLE_KEY", serviceRole);
  }
  writeFileSync(path, updated.join("\n") + "\n");
  console.log("   ✓ .env.local 업데이트");

  console.log("2/3 스키마 적용 중...");
  try {
    await applySchema();
    console.log("   ✓ schema.sql 적용 완료");
  } catch (err) {
    console.log(`   ⚠ 스키마 적용 실패: ${err.message}`);
    console.log(
      `   → SQL Editor에서 수동 실행: https://supabase.com/dashboard/project/${PROJECT_REF}/sql/new`
    );
  }

  console.log("3/3 연결 테스트...");
  await testConnection(url, anon);
  console.log("   ✓ 연결 성공\n");
  console.log("완료! dev 서버를 재시작하세요: npm run dev");
}

main().catch((err) => {
  console.error(`\n❌ ${err.message}`);
  process.exit(1);
});
