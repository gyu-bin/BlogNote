/**
 * Supabase 연결 테스트
 * node scripts/test-supabase.mjs
 */
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { createClient } from "@supabase/supabase-js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

function loadEnv() {
  const content = readFileSync(join(root, ".env.local"), "utf8");
  const env = {};
  for (const line of content.split("\n")) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (m) env[m[1].trim()] = m[2].trim();
  }
  return env;
}

const env = loadEnv();
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const anon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

console.log(`URL: ${url}`);

if (!anon || anon === "your-anon-key") {
  console.log(`
❌ API 키가 필요합니다.

1. https://supabase.com/dashboard/project/gyjfekhtebuywthvlqqb/settings/api
2. anon public → NEXT_PUBLIC_SUPABASE_ANON_KEY
3. service_role → SUPABASE_SERVICE_ROLE_KEY
4. SQL Editor에서 supabase/schema.sql 실행
   https://supabase.com/dashboard/project/gyjfekhtebuywthvlqqb/sql/new
`);
  process.exit(1);
}

const supabase = createClient(url, anon);
const { data, error } = await supabase.from("events").select("id").limit(1);

if (error) {
  console.log(`❌ 연결 실패: ${error.message}`);
  console.log("\n→ SQL Editor에서 supabase/schema.sql 을 실행해주세요.");
  process.exit(1);
}

console.log("✅ Supabase 연결 성공");
console.log(`   events 테이블 접근 OK (${data?.length ?? 0}건 조회)`);
