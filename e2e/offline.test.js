// What the phone keeps for a hall with no signal.
//
// The service worker takes every file on its list at install, and one missing
// file fails the lot: the app still opens online, and never works offline —
// which is the one place it has to. Cheap to check, so checked here, without
// a browser.

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, test } from 'vitest';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const sw = readFileSync(`${ROOT}sw.js`, 'utf8');
const shell = sw
  .slice(sw.indexOf('const SHELL'), sw.indexOf('];'))
  .split('\n')
  .filter((line) => !line.trim().startsWith('//'))
  .flatMap((line) => [...line.matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]));

describe('working offline', () => {
  test('keeps only files that are there', () => {
    expect(shell.length).toBeGreaterThan(10);
    expect(shell.filter((file) => file && !existsSync(`${ROOT}${file}`))).toEqual([]);
  });

  test('keeps every picture the page itself asks for', () => {
    const html = readFileSync(`${ROOT}index.html`, 'utf8');
    const asked = [...html.matchAll(/(?:src="|url\()\.\/([\w.-]+\.png)/g)].map((m) => m[1]);
    expect(asked).toContain('logo.png');
    expect(asked.filter((file) => !shell.includes(file))).toEqual([]);
  });
});
