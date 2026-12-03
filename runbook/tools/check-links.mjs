#!/usr/bin/env node
// Fetch every resources[].url in the given day files and report the ones that do not answer.
// Usage: node runbook/tools/check-links.mjs runbook/data/d31.json [more files...] | --all
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
let files = args.filter((a) => !a.startsWith('--'));
if (args.includes('--all')) files = fs.readdirSync(path.join(ROOT, 'data')).filter((f) => /^d\d\d\.json$/.test(f)).sort().map((f) => path.join(ROOT, 'data', f));
if (!files.length) { console.error('usage: check-links.mjs <file...> | --all'); process.exit(2); }

// curl honors the session proxy settings; Node's fetch does not.
const head = (url) => new Promise((resolve) => {
  execFile('curl', ['-sS', '-L', '-m', '25', '-o', '/dev/null', '-A', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36', '-w', '%{http_code}', '--', url],
    { timeout: 30000 }, (e, out) => resolve(e && !out ? 'ERR' : String(out).trim()));
});

let bad = 0, total = 0;
for (const f of files) {
  let d; try { d = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { console.log(`FAIL ${path.basename(f)} invalid JSON`); bad++; continue; }
  const list = Array.isArray(d.resources) ? d.resources : [];
  if (!list.length) { if (!args.includes('--all')) console.log(`     ${path.basename(f)} has no resources`); continue; }
  const codes = await Promise.all(list.map((r) => head(r.url)));
  list.forEach((r, i) => {
    total++;
    const c = codes[i];
    const ok = /^2\d\d$/.test(c);
    // Some sites refuse automated clients with 403 or 429 while serving browsers; flag those for a manual look.
    const soft = c === '403' || c === '429';
    if (!ok) bad += soft ? 0 : 1;
    console.log(`${ok ? 'ok  ' : soft ? 'look' : 'FAIL'} ${path.basename(f)} [${c}] ${r.url}`);
  });
}
console.log(`${total} links checked, ${bad} failing`);
process.exit(bad ? 1 : 0);
