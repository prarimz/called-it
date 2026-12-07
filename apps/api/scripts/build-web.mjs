// Builds the Expo web app into apps/api/public, served by the Worker's static assets.
import { execSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const apiDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(apiDir, 'public');

rmSync(out, { recursive: true, force: true });
execSync(`npx expo export --platform web --output-dir "${out}"`, {
  cwd: path.resolve(apiDir, '../mobile'),
  stdio: 'inherit',
  env: { ...process.env, NODE_ENV: 'production' },
});
console.log('Web app built into apps/api/public.');
