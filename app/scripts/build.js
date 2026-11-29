'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const dist = path.join(root, 'dist');
const entries = ['src', 'public', 'scripts'];
const rootFiles = ['server.js', 'package.json', 'README.md'];

function walk(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walk(full));
    } else if (entry.name.endsWith('.js')) {
      files.push(full);
    }
  }
  return files;
}

function main() {
  fs.rmSync(dist, { recursive: true, force: true });
  fs.mkdirSync(dist, { recursive: true });

  for (const entry of entries) {
    fs.cpSync(path.join(root, entry), path.join(dist, entry), { recursive: true });
  }
  for (const file of rootFiles) {
    const source = path.join(root, file);
    if (fs.existsSync(source)) {
      fs.copyFileSync(source, path.join(dist, file));
    }
  }

  const files = walk(dist);
  for (const file of files) {
    execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  }
  process.stdout.write(`构建完成：${files.length} 个 JavaScript 文件通过语法检查。\n`);
  process.stdout.write(`输出目录：${dist}\n`);
}

main();
