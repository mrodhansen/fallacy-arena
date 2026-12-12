import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO_DIR = path.resolve(WEB_DIR, '..');
const OUT_DIR = path.join(WEB_DIR, 'src', 'wasm-pkg');
const TARGET_DIR = process.env.CARGO_TARGET_DIR || path.join(REPO_DIR, 'target');

const cargoHomeBin = path.join(process.env.HOME || '', '.cargo', 'bin');
const env = {
  ...process.env,
  CARGO_TARGET_DIR: TARGET_DIR,
  PATH: `${cargoHomeBin}:${process.env.PATH || ''}`,
};

execFileSync(
  'cargo',
  ['build', '--offline', '--release', '--target', 'wasm32-unknown-unknown', '-p', 'fallacy_wasm'],
  { cwd: REPO_DIR, stdio: 'inherit', env },
);

const wasmPath = path.join(TARGET_DIR, 'wasm32-unknown-unknown', 'release', 'fallacy_wasm.wasm');
if (!fs.existsSync(wasmPath)) {
  throw new Error(`Expected compiled WASM artifact at ${wasmPath}`);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
execFileSync('wasm-bindgen', ['--target', 'web', '--out-dir', OUT_DIR, wasmPath], {
  cwd: REPO_DIR,
  stdio: 'inherit',
  env,
});
