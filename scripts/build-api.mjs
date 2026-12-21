import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

fs.mkdirSync(path.resolve('api'), { recursive: true });
fs.mkdirSync(path.resolve('dist-server'), { recursive: true });

// Bundle serverless entry point for Vercel Node.js Functions (single ESM file, npm packages external)
await build({
  entryPoints: ['server/src/app.ts'],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  packages: 'external',
  outfile: 'api/index.js',
  sourcemap: false,
  logLevel: 'info',
});

// Bundle local production server entry
await build({
  entryPoints: ['server/src/dev.ts'],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  packages: 'external',
  outfile: 'dist-server/dev.js',
  sourcemap: false,
  logLevel: 'info',
});

console.log('Built api/index.js and dist-server/dev.js successfully.');
