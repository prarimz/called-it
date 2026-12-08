// Builds the Expo web app into apps/api/public, served by the Worker's static assets.
import { execSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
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
// Security headers for the web app (Workers static assets read this file).
// No other site may frame the app (clickjacking); no MIME sniffing; links to other sites
// don't leak full URLs; no camera, mic or location. A full script CSP would need an audit
// of Privy's and the wallets' scripts first, so it's not set here.
writeFileSync(
  path.join(out, '_headers'),
  [
    '/*',
    '  X-Frame-Options: DENY',
    "  Content-Security-Policy: frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  Permissions-Policy: camera=(), microphone=(), geolocation=()',
    '  Strict-Transport-Security: max-age=31536000; includeSubDomains',
    '',
  ].join('\n'),
);
console.log('Web app built into apps/api/public.');
