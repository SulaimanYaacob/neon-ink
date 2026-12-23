// Validates the asset manifest: every generated asset has an existing source file,
// and every external asset has its package files and license present.
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const manifestPath = path.join(root, 'public', 'assets', 'manifest.json');
let failures = 0;
const ok = (msg) => console.log(`  ok  ${msg}`);
const fail = (msg) => { failures++; console.error(`FAIL  ${msg}`); };

if (!fs.existsSync(manifestPath)) {
  console.error('Missing public/assets/manifest.json');
  process.exit(1);
}
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
console.log(`Manifest: ${manifest.name} v${manifest.version} (${manifest.assets.length} entries)`);

const ids = new Set();
let generated = 0, external = 0;
for (const asset of manifest.assets) {
  if (!asset.id || ids.has(asset.id)) fail(`Invalid or duplicate asset id: ${asset.id}`);
  ids.add(asset.id);
  if (asset.kind === 'code-generated') {
    generated++;
    const sources = String(asset.source).split(',').map((s) => s.trim()).filter(Boolean);
    if (sources.length === 0) fail(`${asset.id}: no source listed`);
    for (const src of sources) {
      if (!fs.existsSync(path.join(root, src))) fail(`${asset.id}: missing source ${src}`);
    }
    if (!asset.license) fail(`${asset.id}: missing license note`);
    ok(`${asset.id} (code-generated) — ${sources.join(', ')}`);
  } else {
    external++;
    if (!asset.package) fail(`${asset.id}: missing package`);
    if (!asset.license) fail(`${asset.id}: missing license`);
    if (!Array.isArray(asset.files) || asset.files.length === 0) fail(`${asset.id}: no files listed`);
    let allThere = true;
    for (const f of asset.files ?? []) {
      if (!fs.existsSync(path.join(root, f))) { fail(`${asset.id}: missing ${f}`); allThere = false; }
    }
    if (allThere) ok(`${asset.id} (${asset.kind}) — ${asset.package} · ${asset.license}`);
  }
}

// Check that runtime code really has no hidden asset fetches (everything is code-generated).
const srcFiles = [];
const walk = (dir) => {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p);
    else if (/\.(ts|css|html)$/.test(ent.name)) srcFiles.push(p);
  }
};
walk(path.join(root, 'src'));
const offenders = [];
for (const f of srcFiles) {
  const text = fs.readFileSync(f, 'utf8');
  // Common accidental external asset patterns
  if (/https?:\/\/(?!127\.0\.0\.1|localhost)[^'"\s]+\.(png|jpe?g|webp|gif|mp3|ogg|wav|m4a)/i.test(text)) offenders.push(path.relative(root, f));
  if (/(this\.)?load\.(image|audio|spritesheet|atlas|video)\(/.test(text) && !f.endsWith('validate-assets.mjs')) offenders.push(path.relative(root, f));
}
if (offenders.length) fail(`External asset references found in: ${[...new Set(offenders)].join(', ')}`);
else ok(`No external image/audio asset references in ${srcFiles.length} source files`);

// Built output check (optional but reported)
const distIndex = path.join(root, 'dist', 'index.html');
if (fs.existsSync(distIndex)) {
  ok('dist/index.html exists');
} else {
  console.log('  ..  dist/index.html not built yet (run npm run build)');
}

console.log(`Summary: ${generated} code-generated groups, ${external} external packages/fonts, ${failures} problem(s).`);
if (failures > 0) process.exit(1);
