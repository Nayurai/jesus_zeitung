// Richtet das Online-Speichern ein: verschlüsselt deinen GitHub-Token mit dem Bearbeiten-Passwort
// und legt ihn als schluessel.json ab. Danach wird die Zeitung neu gebaut.
//
// Aufruf (im Ordner "quelle"):   node schluessel_einrichten.mjs
// Nur Passwort ohne Token:        node schluessel_einrichten.mjs --ohne-token
//
// Der Token selbst wird NIE im Klartext gespeichert – nur verschlüsselt.
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import readline from 'node:readline';

const REPO = 'Nayurai/jesus_zeitung';
const BRANCH = 'main';
const DATA_PATH = 'Christologie-Zeitung/inhalt.json';
const DEFAULT_PW = 'relijesus';
const ITER = 600000;
const HERE = path.dirname(fileURLToPath(import.meta.url));

function ask(question, hidden) {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      rl._writeToOutput = s => { if (s.includes(question)) rl.output.write(s); else if (!/[\r\n]/.test(s)) rl.output.write('*'); };
    }
    rl.question(question, a => { rl.close(); if (hidden) process.stdout.write('\n'); resolve(a.trim()); });
  });
}

const noToken = process.argv.includes('--ohne-token');
let token = '';
if (!noToken) {
  console.log('GitHub-Token einfügen (fine-grained, nur Repo ' + REPO + ', Contents: Read and write).');
  token = await ask('Token: ', true);
  if (!token) { console.error('Kein Token eingegeben – abgebrochen.'); process.exit(1); }
  const r = await fetch('https://api.github.com/repos/' + REPO, {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' },
  });
  if (!r.ok) { console.error('GitHub lehnt den Token ab (HTTP ' + r.status + '). Bitte prüfen.'); process.exit(1); }
  const info = await r.json();
  if (info.permissions && !info.permissions.push) {
    console.error('Der Token darf nicht in ' + REPO + ' schreiben. Bei "Contents" bitte "Read and write" wählen.');
    process.exit(1);
  }
  console.log('Token ok: Zugriff auf ' + info.full_name + '.');
}
const pw = noToken || process.argv.includes('--standard-passwort')
  ? DEFAULT_PW
  : (await ask('Bearbeiten-Passwort [Enter = ' + DEFAULT_PW + ']: ', true)) || DEFAULT_PW;

const enc = new TextEncoder();
const salt = crypto.getRandomValues(new Uint8Array(16));
const iv = crypto.getRandomValues(new Uint8Array(12));
const base = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveKey']);
const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' },
  base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify({ token }))));
const b64 = u => Buffer.from(u).toString('base64');

writeFileSync(path.join(HERE, 'schluessel.json'), JSON.stringify({
  v: 1, iter: ITER, salt: b64(salt), iv: b64(iv), ct: b64(ct), repo: REPO, branch: BRANCH, path: DATA_PATH,
}, null, 2) + '\n');
console.log('schluessel.json geschrieben' + (token ? ' (mit Token).' : ' (ohne Token – nur Passwort).'));

execFileSync('python', ['-I', 'build.py'], { cwd: HERE, stdio: 'inherit' });
console.log('\nFertig. Jetzt die Änderungen committen und pushen (z. B. mit GitHub Desktop).');
