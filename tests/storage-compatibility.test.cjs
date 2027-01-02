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

const context = {
  SCH: Array.from({ length: 162 }, (_, i) => ({ g: i + 1 })),
  TEAMS: { TOR: { name: 'Toronto' }, NYM: { name: 'New York Mets' } }
};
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
  assert.equal(restored.team, 'TOR');
  assert.equal(restored.bat[0].legacyStat, 'keep me');
  assert.equal(restored.sc[1].c['0_0'].legacyCellField, 'keep me');
  assert.equal(restored.legacyTopLevel.note, 'keep me');
});

test('preserves a backup team tag and rejects unknown teams', () => {
  assert.equal(context.parseBackup(JSON.stringify({ ...legacyBackup(), team: 'NYM' })).team, 'NYM');
  assert.throws(() => context.parseBackup(JSON.stringify({ ...legacyBackup(), team: 'XYZ' })));
});

test('migrates existing Mets data by date around the missing July 1 game only once', () => {
  const state = {
    ...legacyBackup(),
    team: 'NYM',
    res: { 87: [1, 0], 88: [2, 1], 89: [3, 2], 161: [4, 3] },
    bat: [{ ...legacyBackup().bat[0], g: 88 }],
    pit: [{ g: 161, n: 'Pitcher' }],
    star: { 87: 1, 88: 1, otest: 1 },
    sc: { 88: { lu: [], c: { '0_0': { t: 'HR' } } }, otest: { lu: [], c: {} } },
    lk: '88'
  };
  const migrated = context.parseBackup(JSON.stringify(state));
  assert.equal(migrated.nymScheduleVersion, 2);
  assert.equal(migrated.res[87][0], 1);
  assert.equal(migrated.res[89][0], 2);
  assert.equal(migrated.res[90][0], 3);
  assert.equal(migrated.res[162][0], 4);
  assert.equal(migrated.bat[0].g, 89);
  assert.equal(migrated.pit[0].g, 162);
  assert.equal(migrated.star[87], 1);
  assert.equal(migrated.star[89], 1);
  assert.equal(migrated.star.otest, 1);
  assert.equal(migrated.sc[89].c['0_0'].t, 'HR');
  assert.ok(migrated.sc.otest);
  assert.equal(migrated.lk, '89');

  const reloaded = context.parseBackup(JSON.stringify(migrated));
  assert.equal(reloaded.res[89][0], 2);
  assert.equal(reloaded.res[162][0], 4);
  assert.equal(reloaded.bat[0].g, 89);
  assert.equal(reloaded.lk, '89');
  const newSchedule = context.parseBackup(JSON.stringify({ ...state, nymScheduleVersion: 2, res: { 88: [5, 0] } }));
  assert.equal(newSchedule.res[88][0], 5);
  assert.equal(newSchedule.bat[0].g, 88);
  assert.throws(() => context.parseBackup(JSON.stringify({ ...state, res: { 162: [1, 0] } })));
  assert.throws(() => context.parseBackup(JSON.stringify({ ...state, nymScheduleVersion: 3 })));
});

test('does not renumber Toronto data when the Mets schedule changes', () => {
  const restored = context.parseBackup(JSON.stringify({ ...legacyBackup(), res: { 88: [5, 1] }, lk: '88' }));
  assert.equal(restored.res[88][0], 5);
  assert.equal(restored.lk, '88');
  assert.equal(restored.nymScheduleVersion, undefined);
});

test('restores a newly versioned backup and refuses unsupported future versions', () => {
  const current = context.parseBackup(JSON.stringify({ ...legacyBackup(), formatVersion: 1 }));
  assert.equal(current.res[1][0], 3);
  assert.throws(() => context.parseBackup(JSON.stringify({ ...legacyBackup(), formatVersion: 2 })));
});

test('preserves valid automatic RBI snapshots and rejects invalid values', () => {
  const state = legacyBackup();
  state.sc[1].c['0_0'] = { t: 'HR', rb: 3 };
  assert.equal(context.parseBackup(JSON.stringify(state)).sc[1].c['0_0'].rb, 3);

  state.sc[1].c['0_0'].rb = 5;
  assert.throws(() => context.parseBackup(JSON.stringify(state)));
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

const outStart = html.indexOf('const OUTRE=');
const outEnd = html.indexOf('function fcl', outStart);
const progressStart = html.indexOf('function runnerProgress(c)');
const progressEnd = html.indexOf('function diamondSvg(c)', progressStart);
assert.notEqual(outStart, -1, 'scorecard out helpers were found in index.html');
assert.notEqual(outEnd, -1, 'scorecard RBI helpers were found in index.html');
assert.notEqual(progressStart, -1, 'runner progress helper was found in index.html');
assert.notEqual(progressEnd, -1, 'runner progress helper end was found in index.html');
vm.runInContext(
  `${html.slice(outStart, outEnd)}\n${html.slice(progressStart, progressEnd)}\nglobalThis.homeRunRbi = homeRunRbi; globalThis.rbiForCell = rbiForCell; globalThis.lockHomeRunRbi = lockHomeRunRbi;`,
  context
);

test('automatically counts the batter and recorded runners for a home run', () => {
  assert.equal(context.homeRunRbi({ '0_0': { t: 'HR' } }, 0, 0), 1);
  const basesLoaded = {
    '0_0': { t: '1B' },
    '1_0': { t: 'BB' },
    '2_0': { t: '2B' },
    '3_0': { t: 'HR' }
  };
  assert.equal(context.homeRunRbi(basesLoaded, 3, 0), 4);
});

test('does not count recorded runners who already scored or were out', () => {
  const cells = {
    '0_0': { t: '1B', m: '→H' },
    '1_0': { t: '2B', m: 'CS' },
    '2_0': { t: '3B' },
    '3_0': { t: 'HR' }
  };
  assert.equal(context.homeRunRbi(cells, 3, 0), 2);
});

test('keeps a home run RBI count stable after its runners score', () => {
  const cells = {
    '0_0': { t: 'BB' },
    '1_0': { t: '2B' },
    '2_0': { t: 'HR', s: 1 }
  };
  context.cells = cells;
  context.scd = () => ({ c: cells });
  context.sf = () => '';
  context.ce = { r: 2, i: 0 };
  context.cell = cells['2_0'];
  vm.runInContext('lockHomeRunRbi(cell)', context);

  assert.equal(context.rbiForCell(cells, 2, 0), 3);
  cells['0_0'].m = '→H';
  assert.equal(context.rbiForCell(cells, 2, 0), 3);
  cells['1_0'].m = '→H';
  assert.equal(context.homeRunRbi(cells, 2, 0), 1);
  assert.equal(context.rbiForCell(cells, 2, 0), 3);

  cells['2_0'].b = 2;
  assert.equal(context.rbiForCell(cells, 2, 0), 2);
  delete cells['2_0'].b;
  assert.equal(context.rbiForCell(cells, 2, 0), 3);
});

test('carries the batting order into the next inning and honors a manual correction', () => {
  const cells = {
    '0_0': { t: '1B' },
    '1_0': { t: 'K' },
    '2_0': { t: 'K' },
    '3_0': { t: 'K' },
    '4_1': { t: '1B' },
    '5_1': { t: 'HR', b: 4 }
  };
  assert.equal(context.homeRunRbi(cells, 5, 1), 2);
  assert.equal(context.rbiForCell(cells, 5, 1), 4);
  delete cells['5_1'].b;
  assert.equal(context.rbiForCell(cells, 5, 1), 2);
});
