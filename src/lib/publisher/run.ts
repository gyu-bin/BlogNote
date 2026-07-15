import { spawn } from "child_process";
import fs from "fs";
import path from "path";
import { SKILL_ROOT, VENV_PYTHON, VISITS_DIR, STORAGE_STATE, venvReady } from "./paths";

const SCRIPT = path.join(SKILL_ROOT, "scripts", "blog_automation.py");
const LINT_SCRIPT = path.join(SKILL_ROOT, "scripts", "lint_draft.py");
const CDP_URL = "http://127.0.0.1:9222";

export type RunResult = {
  ok: boolean;
  exitCode: number | null;
  stdout: string;
  stderr: string;
};

function runPython(args: string[], timeoutMs: number): Promise<RunResult> {
  if (!venvReady()) {
    return Promise.resolve({
      ok: false,
      exitCode: null,
      stdout: "",
      stderr:
        "Python 가상환경이 없습니다. 터미널에서 `npm run publisher:deps`를 먼저 실행하세요.",
    });
  }
  return new Promise((resolve) => {
    const child = spawn(VENV_PYTHON, args, {
      cwd: VISITS_DIR,
      env: { ...process.env, PYTHONUNBUFFERED: "1" },
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      stderr += "\n시간 초과로 중단했습니다.";
    }, timeoutMs);
    child.stdout.on("data", (d) => (stdout += d.toString()));
    child.stderr.on("data", (d) => (stderr += d.toString()));
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ ok: code === 0, exitCode: code, stdout, stderr });
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({ ok: false, exitCode: null, stdout, stderr: String(err) });
    });
  });
}

export function runPrepare(sourceDir: string, topic: string): Promise<RunResult> {
  return runPython([SCRIPT, "prepare", sourceDir, "--topic", topic], 30_000);
}

export function runLint(draftFile: string): Promise<RunResult> {
  return runPython([LINT_SCRIPT, draftFile], 30_000);
}

export function runPublish(draftFile: string): Promise<RunResult> {
  // 발행은 사진 업로드 때문에 오래 걸릴 수 있음
  return runPython([SCRIPT, "publish", draftFile], 10 * 60_000);
}

/** Chrome(CDP 9222)이 떠 있는지 확인 */
export async function chromeStatus(): Promise<{
  running: boolean;
  loggedIn: boolean;
}> {
  let running = false;
  try {
    const res = await fetch(`${CDP_URL}/json/version`, {
      signal: AbortSignal.timeout(1500),
    });
    running = res.ok;
  } catch {
    running = false;
  }
  return { running, loggedIn: running && fs.existsSync(STORAGE_STATE) };
}

/** 웹 UI에서 Chrome 열기: open 명령을 백그라운드로 spawn */
export function openChrome(): { ok: boolean; error?: string } {
  if (!venvReady()) {
    return {
      ok: false,
      error: "Python 가상환경이 없습니다. `npm run publisher:deps`를 먼저 실행하세요.",
    };
  }
  const logFile = path.join(VISITS_DIR, ".chrome-open.log");
  const out = fs.openSync(logFile, "a");
  const child = spawn(VENV_PYTHON, [SCRIPT, "open"], {
    cwd: VISITS_DIR,
    env: { ...process.env, PYTHONUNBUFFERED: "1" },
    detached: true,
    stdio: ["ignore", out, out],
  });
  child.unref();
  return { ok: true };
}
