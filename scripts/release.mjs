#!/usr/bin/env node
// Builds a release of Invoice Maker for every platform and (optionally) publishes it to GitHub.
//
//   npm run release -- 1.1.0 --notes "Saved clients|LUT shows NA"     (| = new line)
//   npm run release -- 1.1.0 --notes-file notes.txt --publish         (needs GH_TOKEN)
//
// Options: --skip-win --skip-mac --skip-android --linux --publish
//          --publish-only   upload an already built release/v<version>/ without rebuilding
//
// Output: release/v<version>/ with the installers, latest.yml (Windows auto-update),
// latest.json (update feed read by every app) and RELEASE_NOTES.md.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DESKTOP = join(ROOT, 'apps/desktop');
const MOBILE = join(ROOT, 'apps/mobile');
const REPO = { owner: 'tvhimanshu', repo: 'InvoiceMaker' };
const ANDROID_ABIS = 'arm64-v8a,armeabi-v7a,x86_64';

// ---------- arguments ----------
const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const version = args.find((a) => /^\d+\.\d+\.\d+$/.test(a));
if (!version) fail('Usage: npm run release -- <version e.g. 1.1.0> [--notes "a|b"] [--notes-file f] [--publish]');
const publishOnly = flag('publish-only');
const notes = publishOnly ? 'unused' : (option('notes-file') ? readFileSync(option('notes-file'), 'utf8') : (option('notes') ?? '').split('|').join('\n')).trim();
if (!notes) fail('Add release notes with --notes "First change|Second change" or --notes-file notes.txt. Users see them in the app.');
const want = { win: !flag('skip-win'), mac: !flag('skip-mac'), android: !flag('skip-android'), linux: flag('linux') };
const publish = flag('publish') || publishOnly;
if (publish && !process.env.GH_TOKEN) fail('--publish needs a GitHub token in GH_TOKEN (Settings → Developer settings → Fine-grained token with "Contents: Read and write" on the repository).');

const tag = `v${version}`;
const OUT = join(ROOT, 'release', tag);
const assetUrl = (name) => `https://github.com/${REPO.owner}/${REPO.repo}/releases/download/${tag}/${name}`;

if (publishOnly) {
  if (!existsSync(join(OUT, 'latest.json'))) fail(`Nothing built for ${version}: ${OUT} has no latest.json. Run without --publish-only first.`);
  step(`Publishing ${tag} to github.com/${REPO.owner}/${REPO.repo}`);
  await publishRelease();
  console.log(`\nDone. Apps will offer ${version} the next time they check (on start, then every 6 hours).`);
  process.exit(0);
}

// ---------- 1. version ----------
step(`Setting version ${version}`);
const desktopPkgPath = join(DESKTOP, 'package.json');
const current = JSON.parse(readFileSync(desktopPkgPath, 'utf8')).version;
if (cmp(version, current) < 0) fail(`${version} is older than the current version ${current}.`);
for (const p of [join(ROOT, 'package.json'), desktopPkgPath, join(MOBILE, 'package.json')]) editJson(p, (j) => { j.version = version; });
let versionCode;
editJson(join(MOBILE, 'app.json'), (j) => {
  const prev = j.expo.android.versionCode ?? 1;
  versionCode = cmp(version, j.expo.version) > 0 ? prev + 1 : prev; // re-running the same version keeps its code
  j.expo.version = version;
  j.expo.android.versionCode = versionCode;
});
console.log(`  desktop/mobile ${version}, Android versionCode ${versionCode}`);

// ---------- 2. checks ----------
step('Tests and type checks');
run('npm', ['test'], ROOT);
run('npm', ['run', 'typecheck'], ROOT);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const files = {};

// ---------- 3. desktop ----------
if (want.win || want.mac || want.linux) {
  step('Desktop: building the app');
  rmSync(join(DESKTOP, 'release'), { recursive: true, force: true });
  run('npx', ['vite', 'build'], DESKTOP);
  const builder = (platformArgs) => run('npx', ['electron-builder', ...platformArgs, '--publish', 'never'], DESKTOP, { CSC_IDENTITY_AUTO_DISCOVERY: 'false' });
  if (want.win) {
    step('Windows: installer + portable');
    builder(['--win']);
    for (const name of [`InvoiceMaker-Setup-${version}.exe`, `InvoiceMaker-Setup-${version}.exe.blockmap`, `InvoiceMaker-Portable-${version}.exe`, 'latest.yml']) take(join(DESKTOP, 'release', name));
    files.win = assetUrl(`InvoiceMaker-Setup-${version}.exe`);
    files.winPortable = assetUrl(`InvoiceMaker-Portable-${version}.exe`);
  }
  if (want.mac) {
    step('Mac: .dmg for Intel and Apple Silicon');
    builder(['--mac']);
    take(join(DESKTOP, 'release', `InvoiceMaker-${version}-x64.dmg`));
    take(join(DESKTOP, 'release', `InvoiceMaker-${version}-arm64.dmg`));
    files.macX64 = assetUrl(`InvoiceMaker-${version}-x64.dmg`);
    files.macArm64 = assetUrl(`InvoiceMaker-${version}-arm64.dmg`);
  }
  if (want.linux) {
    step('Linux: AppImage');
    builder(['--linux', 'AppImage']);
    const appImage = readdirSync(join(DESKTOP, 'release')).find((f) => f.endsWith('.AppImage'));
    take(join(DESKTOP, 'release', appImage));
    take(join(DESKTOP, 'release', 'latest-linux.yml'));
    files.linux = assetUrl(appImage);
  }
}

// ---------- 4. android ----------
if (want.android) {
  step('Android: signed APK');
  const javaHome = process.env.JAVA_HOME || findJdk();
  const sdk = process.env.ANDROID_HOME || join(homedir(), 'Library/Android/sdk');
  const props = gradleProps();
  if (!props.INVOICEMAKER_UPLOAD_STORE_FILE || !existsSync(props.INVOICEMAKER_UPLOAD_STORE_FILE)) {
    fail('Android signing key not configured. See ~/.invoicemaker-signing/README.txt and ~/.gradle/gradle.properties.');
  }
  run('npx', ['expo', 'prebuild', '--platform', 'android', '--clean', '--no-install'], MOBILE, { CI: '1' });
  writeFileSync(join(MOBILE, 'android/local.properties'), `sdk.dir=${sdk}\n`);
  run('./gradlew', ['assembleRelease', `-PreactNativeArchitectures=${ANDROID_ABIS}`, '--no-daemon', '-q'], join(MOBILE, 'android'), { JAVA_HOME: javaHome, ANDROID_HOME: sdk });
  const apk = join(MOBILE, 'android/app/build/outputs/apk/release/app-release.apk');
  verifyApkSignature(apk, sdk, javaHome, props);
  const apkName = `InvoiceMaker-${version}.apk`;
  copyFileSync(apk, join(OUT, apkName));
  files.android = assetUrl(apkName);
}

// ---------- 5. update feed ----------
step('Writing latest.json and release notes');
const manifest = { version, date: new Date().toISOString().slice(0, 10), notes, files };
writeFileSync(join(OUT, 'latest.json'), JSON.stringify(manifest, null, 2) + '\n');
writeFileSync(join(OUT, 'RELEASE_NOTES.md'), `## Invoice Maker ${version}\n\n${notes.split('\n').map((l) => (l.startsWith('-') || l.startsWith('•') ? l : `- ${l}`)).join('\n')}\n\n${downloadTable(files)}`);
for (const f of readdirSync(OUT)) console.log(`  ${f.padEnd(44)} ${(statSync(join(OUT, f)).size / 1048576).toFixed(1)} MB`);

// ---------- 6. publish ----------
if (publish) {
  step(`Publishing ${tag} to github.com/${REPO.owner}/${REPO.repo}`);
  await publishRelease();
  console.log(`\nDone. Apps will offer ${version} the next time they check (on start, then every 6 hours).`);
} else {
  console.log(`\nBuilt in ${OUT}\nTo publish: run again with --publish (GH_TOKEN set), or create release "${tag}" on\nhttps://github.com/${REPO.owner}/${REPO.repo}/releases/new and upload every file from that folder\n(latest.json and latest.yml included). Use RELEASE_NOTES.md as the description.`);
}

// ================= helpers =================
function step(msg) { console.log(`\n▶ ${msg}`); }
function fail(msg) { console.error(`\n✖ ${msg}`); process.exit(1); }
function run(cmd, argv, cwd, env = {}) {
  execFileSync(cmd, argv, { cwd, stdio: 'inherit', env: { ...process.env, ...env } });
}
function editJson(path, fn) {
  const j = JSON.parse(readFileSync(path, 'utf8'));
  fn(j);
  writeFileSync(path, JSON.stringify(j, null, 2) + '\n');
}
function take(path) {
  if (!path || !existsSync(path)) fail(`Expected build output is missing: ${path}`);
  copyFileSync(path, join(OUT, basename(path)));
}
function cmp(a, b) {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0) ? 1 : -1;
  return 0;
}
function findJdk() {
  const base = join(homedir(), '.local/jdk');
  const jdk = existsSync(base) && readdirSync(base).find((d) => d.startsWith('jdk-17'));
  if (!jdk) fail('JDK 17 not found. Set JAVA_HOME.');
  return join(base, jdk, 'Contents/Home');
}
function gradleProps() {
  const file = join(homedir(), '.gradle/gradle.properties');
  const out = {};
  if (existsSync(file)) for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*(INVOICEMAKER_[A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2];
  }
  return out;
}
/** Refuses to ship an APK that is not signed with the release key (phones would reject the update). */
function verifyApkSignature(apk, sdk, javaHome, props) {
  const buildTools = readdirSync(join(sdk, 'build-tools')).sort().pop();
  const signer = execFileSync(join(sdk, 'build-tools', buildTools, 'apksigner'), ['verify', '--print-certs', apk], { env: { ...process.env, JAVA_HOME: javaHome, PATH: `${javaHome}/bin:${process.env.PATH}` } }).toString();
  const apkSha = (signer.match(/SHA-256 digest:\s*([0-9a-f]+)/i) || [])[1];
  const keytool = execFileSync(join(javaHome, 'bin/keytool'), ['-list', '-v', '-keystore', props.INVOICEMAKER_UPLOAD_STORE_FILE, '-alias', props.INVOICEMAKER_UPLOAD_KEY_ALIAS, '-storepass', props.INVOICEMAKER_UPLOAD_STORE_PASSWORD]).toString();
  const keySha = ((keytool.match(/SHA256:\s*([0-9A-F:]+)/) || [])[1] || '').replace(/:/g, '').toLowerCase();
  if (!apkSha || apkSha.toLowerCase() !== keySha) fail('The APK is not signed with the Invoice Maker release key. Not publishing it.');
  console.log(`  APK signed with release key ${keySha.slice(0, 16)}…`);
}
function downloadTable(f) {
  const rows = [
    ['Windows (installer, updates itself)', f.win], ['Windows (portable, no install)', f.winPortable],
    ['Mac (Apple Silicon M1–M4)', f.macArm64], ['Mac (Intel)', f.macX64], ['Android', f.android], ['Linux', f.linux],
  ].filter(([, url]) => url);
  return `### Downloads\n\n| Platform | File |\n|---|---|\n${rows.map(([p, url]) => `| ${p} | [${basename(url)}](${url}) |`).join('\n')}\n`;
}
async function gh(path, init = {}) {
  const res = await fetch(path.startsWith('http') ? path : `https://api.github.com${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.GH_TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(init.headers || {}) },
  });
  if (!res.ok && res.status !== 404) fail(`GitHub ${init.method || 'GET'} ${path} → ${res.status} ${await res.text()}`);
  return res.status === 404 ? null : res.json();
}
async function publishRelease() {
  const repoPath = `/repos/${REPO.owner}/${REPO.repo}`;
  const repo = await gh(repoPath);
  if (!repo) fail('Repository not found, or the token cannot access it.');
  // repo.size lags behind pushes, so check the branch itself.
  if (!(await gh(`${repoPath}/branches/${repo.default_branch}`))) fail('The repository is empty. Push at least one commit (e.g. a README) so GitHub can create the release tag.');
  if (await gh(`${repoPath}/releases/tags/${tag}`)) fail(`Release ${tag} already exists on GitHub. Delete it there first or use a new version.`);
  const release = await gh(`${repoPath}/releases`, {
    method: 'POST',
    body: JSON.stringify({ tag_name: tag, target_commitish: repo.default_branch, name: `Invoice Maker ${version}`, body: readFileSync(join(OUT, 'RELEASE_NOTES.md'), 'utf8'), draft: true }),
  });
  // Upload everything while the release is a draft, then publish it, so apps never see a half-uploaded release.
  for (const name of readdirSync(OUT)) {
    if (name === 'RELEASE_NOTES.md') continue;
    const data = readFileSync(join(OUT, name));
    process.stdout.write(`  uploading ${name} (${(data.length / 1048576).toFixed(1)} MB)… `);
    const type = name.endsWith('.json') ? 'application/json' : name.endsWith('.yml') ? 'text/yaml' : 'application/octet-stream';
    await gh(`https://uploads.github.com${repoPath}/releases/${release.id}/assets?name=${encodeURIComponent(name)}`, { method: 'POST', body: data, headers: { 'Content-Type': type } });
    console.log('ok');
  }
  const published = await gh(`${repoPath}/releases/${release.id}`, { method: 'PATCH', body: JSON.stringify({ draft: false, make_latest: 'true' }) });
  console.log(`  ${published.html_url}`);
}
