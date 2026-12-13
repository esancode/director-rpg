import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
const suspicious = [
  /\beyJ[A-Za-z0-9_-]{24,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\b/,
  /\bsb_secret_[A-Za-z0-9_-]{16,}\b/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(?:sk_live_|ghp_|github_pat_)[A-Za-z0-9_]{18,}\b/,
  /\b(?:DIRECTOR_MASTER_KEY\s*=\s*["']?|mestre#)[A-Za-z0-9_-]{43}\b/,
  /\bLIVEKIT_API_SECRET\s*=\s*["']?[a-zA-Z0-9+/=-]{32,}\b/,
];
let failed = false;
for (const path of files) {
  if (/(^|\/)\.env(?:\.|$)/.test(path) && !path.endsWith(".env.example") || path.startsWith(".private-art/")) {
    console.error("Arquivo privado versionado:", path);
    failed = true;
  }
  if (!/\.(?:[cm]?[jt]sx?|json|md|ya?ml|sql|toml|txt)$/.test(path) ||
      path === "scripts/check-release.mjs" || path === "package-lock.json") continue;
  const text = readFileSync(path, "utf8");
  if (suspicious.some(pattern => pattern.test(text))) {
    console.error("Possível segredo. Revise sem expor seu valor:", path);
    failed = true;
  }
}
if (failed) process.exitCode = 1;
