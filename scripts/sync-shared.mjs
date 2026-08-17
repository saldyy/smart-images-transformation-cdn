import { cp, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const sourceFile = path.join(rootDir, 'lambdas', 'shared', 'image-contract.mjs');

const targets = [
  path.join(rootDir, 'lambdas', 'viewer-request', 'src', 'shared', 'image-contract.mjs'),
  path.join(rootDir, 'lambdas', 'origin-failover', 'src', 'shared', 'image-contract.mjs'),
];

for (const target of targets) {
  await mkdir(path.dirname(target), { recursive: true });
  await cp(sourceFile, target);
  console.log(`synced ${path.relative(rootDir, sourceFile)} -> ${path.relative(rootDir, target)}`);
}
