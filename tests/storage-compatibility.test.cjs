const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const parserStart = html.indexOf('const MAX_BACKUP_CHARS');
const parserEnd = html.indexOf("document.getElementById('lgi').src");
assert.notEqual(parserStart, -1, 'storage parser was found in index.html');
assert.notEqual(parserEnd, -1, 'storage parser end was found in index.html');

const context = { SCH: Array.from({ length: 162 }, (_, i) => ({ g: i + 1 })) };
vm.createContext(context);
vm.runInContext(`${html.slice(parserStart, parserEnd)}\nglobalThis.parseBackup = parseBackup;`, context);

function legacyBackup() {
  return {
    h: ['Hitter'],
    p: ['Pitcher'],
    res: { 1: [3, 2] },
    bat: [{ g: 1, n: 'Hitter', ab: 4, r: 2, h: 2, d: 0, t: 0, hr: 0, rbi: 1, bb: 0, so: 1, sb: 0, legacyStat: 'keep me' }],
    pit: [],
    t: 1,
    star: {},
    ot: [],
    sc: { 1: { lu: [], c: { '0_0': { t: '1B', legacyCellField: 'keep me' } } } },
    lb: 0,
    lk: '1',
    legacyTopLevel: { note: 'keep me' }
  };
}

test('restores an unversioned older backup without dropping extra fields', () => {
  const restored = context.parseBackup(JSON.stringify(legacyBackup()));
  assert.equal(restored.bat[0].legacyStat, 'keep me');
  assert.equal(restored.sc[1].c['0_0'].legacyCellField, 'keep me');
  assert.equal(restored.legacyTopLevel.note, 'keep me');
});

test('restores a newly versioned backup and refuses unsupported future versions', () => {
  const current = context.parseBackup(JSON.stringify({ ...legacyBackup(), formatVersion: 1 }));
  assert.equal(current.res[1][0], 3);
  assert.throws(() => context.parseBackup(JSON.stringify({ ...legacyBackup(), formatVersion: 2 })));
});

test('restores large data and backups larger than the former 5 MB limit', () => {
  const largeRows = { ...legacyBackup(), bat: Array.from({ length: 6001 }, (_, seq) => ({ ...legacyBackup().bat[0], seq })) };
  assert.equal(context.parseBackup(JSON.stringify(largeRows)).bat.length, 6001);

  const largeFile = { ...legacyBackup(), legacyAttachment: 'x'.repeat(5 * 1024 * 1024 + 1) };
  const restored = context.parseBackup(JSON.stringify(largeFile));
  assert.equal(restored.legacyAttachment.length, 5 * 1024 * 1024 + 1);
});

test('rejects invalid references instead of silently removing them', () => {
  assert.throws(() => context.parseBackup(JSON.stringify({ ...legacyBackup(), lk: 'unknown-game' })));
});
