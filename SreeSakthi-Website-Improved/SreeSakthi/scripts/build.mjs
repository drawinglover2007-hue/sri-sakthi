import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const distRoot = path.join(projectRoot, 'dist');

fs.rmSync(distRoot, { recursive: true, force: true });
fs.mkdirSync(path.join(distRoot, 'server'), { recursive: true });
fs.mkdirSync(path.join(distRoot, '.openai'), { recursive: true });

const workerPath = path.join(projectRoot, 'worker', 'index.js');
const worker = fs.readFileSync(workerPath, 'utf8');
const end = worker.indexOf('\n');
const assets = JSON.parse(worker.slice('const assets='.length, end - 1));

for (const [url, file] of [
  ['/', 'index.html'],
  ['/app.js', 'app.js'],
  ['/style.css', 'style.css'],
]) {
  const content = fs.readFileSync(path.join(projectRoot, 'ui', file), 'utf8');
  assets[url][0] = content;
  fs.writeFileSync(path.join(distRoot, file), content);
}

fs.writeFileSync(
  path.join(distRoot, 'server', 'index.js'),
  'const assets=' + JSON.stringify(assets) + ';' + worker.slice(end),
);

fs.copyFileSync(
  path.join(projectRoot, '.openai', 'hosting.json'),
  path.join(distRoot, '.openai', 'hosting.json'),
);

fs.cpSync(path.join(projectRoot, 'drizzle'), path.join(distRoot, 'drizzle'), {
  recursive: true,
});

console.log(`Built ${distRoot}`);
