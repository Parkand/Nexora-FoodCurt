import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { patches, kioskPatches } from './patches.mjs';

const payload = fileURLToPath(new URL('./payload/', import.meta.url));
const destination = 'F:\\Nexora foodcurt';
const backupName = '.nexora-tracking-backups';
const added = ['domain/tracking-code.ts', 'components/tracking/TrackingLookup.module.css'];
const cart = 'components/cart/CartForm.tsx';
const hash = (data) => createHash('sha256').update(data).digest('hex');
const lower = (s) => process.platform === 'win32' ? s.toLowerCase() : s;
function inside(root, path) {
  return lower(path).startsWith(lower(root + sep));
}
function checkedPath(root, path) {
  if (!inside(root, path)) throw Error('Path is outside the project.');
  const parent = realpathSync(dirname(path));
  if (lower(parent) !== lower(dirname(path))) throw Error(`Linked directory: ${dirname(path)}`);
  if (existsSync(path) && lstatSync(path).isSymbolicLink()) throw Error(`Linked file: ${path}`);
  return path;
}
function patchContent(rel, before, changes) {
  const source = before.toString('utf8');
  const crlf = source.includes('\r\n');
  let text = source.replace(/\r\n/g, '\n');
  for (const [from, to] of changes) {
    if (text.split(to).length === 2) continue;
    if (text.split(from).length !== 2) throw Error(`Unexpected local version: ${rel}\nCannot locate: ${from.split('\n')[0]}\nNo source files were changed.`);
    text = text.replace(from, () => to);
  }
  return Buffer.from(crlf ? text.replace(/\n/g, '\r\n') : text);
}
export function plan(root) {
  const paths = { ...patches };
  const cartSource = readFileSync(checkedPath(root, join(root, cart)), 'utf8');
  if (cartSource.includes('setReceipt(')) paths[cart] = kioskPatches;
  const result = Object.entries(paths).map(([rel, changes]) => {
    const path = checkedPath(root, join(root, rel));
    const before = readFileSync(path);
    return { rel, path, before, after: patchContent(rel, before, changes) };
  });
  for (const rel of added) {
    const path = checkedPath(root, join(root, rel));
    const after = readFileSync(join(payload, rel));
    const before = existsSync(path) ? readFileSync(path) : null;
    if (before && !before.equals(after)) throw Error(`Would overwrite a different new file: ${rel}`);
    result.push({ rel, path, before, after });
  }
  return result.filter(({ before, after }) => !before?.equals(after));
}
function typecheck(root) {
  const tsc = join(root, 'node_modules', 'typescript', 'bin', 'tsc');
  const result = spawnSync(process.execPath, [tsc, '--noEmit', '--incremental', 'false'], { cwd: root, stdio: 'inherit' });
  if (result.error || result.status !== 0) throw Error('TypeScript check failed. Source changes were rolled back.');
}
function restore(path, data) {
  if (data) writeFileSync(path, data);
  else if (existsSync(path)) unlinkSync(path);
}
export function install(root, validate = typecheck) {
  const changes = plan(root);
  if (changes.length === 0) {
    console.log('Already installed. No files changed.');
    return;
  }
  const base = checkedPath(root, join(root, backupName));
  mkdirSync(base, { recursive: true });
  const backup = mkdtempSync(join(base, 'backup-'));
  const records = changes.map(({ rel, before, after }, i) => {
    const saved = before ? `${i}.original` : null;
    if (saved) writeFileSync(join(backup, saved), before, { flag: 'wx' });
    return { rel, saved, originalHash: before && hash(before), installedHash: hash(after) };
  });
  writeFileSync(join(backup, 'manifest.json'), JSON.stringify(records, null, 2), { flag: 'wx' });
  const attempted = [];
  try {
    for (const change of changes) {
      attempted.push(change);
      writeFileSync(change.path, change.after, change.before ? undefined : { flag: 'wx' });
    }
    validate(root);
    writeFileSync(join(backup, 'complete'), '', { flag: 'wx' });
  } catch (error) {
    const failures = [];
    for (const { path, before } of attempted.reverse()) {
      try { restore(path, before); } catch { failures.push(path); }
    }
    if (failures.length) throw Error(`Rollback incomplete. Backup: ${backup}\n${failures.join('\n')}\n${error.message}`);
    throw error;
  }
  console.log('Installed files:\n' + changes.map(({ rel }) => '  ' + rel).join('\n'));
  console.log(`Backup: ${backup}`);
  return backup;
}
export function undo(root, path) {
  const dir = resolve(root, path);
  if (lower(dirname(dir)) !== lower(join(root, backupName)) || lower(realpathSync(dir)) !== lower(dir) || !existsSync(join(dir, 'complete'))) {
    throw Error('Use the exact Backup: directory from a successful installation.');
  }
  const allowed = new Set([...Object.keys(patches), ...added, cart]);
  const records = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
  const paths = records.map(({ rel, saved, originalHash, installedHash }) => {
    if (!allowed.has(rel) || (saved !== null && !/^\d+\.original$/.test(saved))) throw Error('Invalid backup manifest.');
    const file = checkedPath(root, join(root, rel));
    const installed = readFileSync(file);
    const before = saved ? readFileSync(join(dir, saved)) : null;
    if (hash(installed) !== installedHash || (before && hash(before) !== originalHash)) throw Error(`Undo stopped: ${rel} has changed. No files restored.`);
    return { file, before, installed };
  });
  const attempted = [];
  try {
    for (const item of paths) {
      attempted.push(item);
      restore(item.file, item.before);
    }
  } catch (error) {
    for (const { file, installed } of attempted.reverse()) restore(file, installed);
    throw error;
  }
  console.log('Source files restored. Database and order data were not touched.');
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.platform !== 'win32') throw Error('This installer runs on Windows only.');
    if (Number(process.versions.node.split('.')[0]) !== 24) throw Error('Node.js 24 is required.');
    const root = realpathSync(destination);
    if (lower(root) !== lower(destination) || JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).name !== 'nexora-foodhall') {
      throw Error(`The expected project is not at ${destination}.`);
    }
    if (!inside(root, realpathSync(fileURLToPath(import.meta.url)))) {
      throw Error(`Extract the package inside ${destination} before running Install.cmd.`);
    }
    if (process.argv[2] === '--undo' && process.argv[3]) undo(root, process.argv[3]);
    else {
      if (process.argv.length !== 2) throw Error('Unknown argument.');
      if (!existsSync(join(root, 'node_modules', 'typescript', 'bin', 'tsc'))) throw Error('Existing project dependencies are required before installing.');
      install(root);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
