const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scheduleStart = html.indexOf('const SCH=`');
const scheduleEnd = html.indexOf('const cityCode=', scheduleStart);
assert.notEqual(scheduleStart, -1, 'team schedules were found in index.html');
assert.notEqual(scheduleEnd, -1, 'team schedule setup end was found in index.html');

function loadSchedules(selectedTeam = 'TOR') {
  const context = {
    localStorage: { getItem: key => key === 'j27_team' ? selectedTeam : null }
  };
  vm.createContext(context);
  vm.runInContext(
    `${html.slice(scheduleStart, scheduleEnd)}
     globalThis.activeTeamResult = activeTeam;
     globalThis.schedulesResult = { TOR: TOR_SCH, NYM: NYM_SCH, selected: SCH };
     globalThis.teamStorageKeysResult = teamStorageKeys;`,
    context
  );
  return context;
}

function verifySchedule(schedule, gameCount) {
  assert.equal(schedule.length, gameCount);
  assert.equal(schedule.map(game => game.g).join(','), Array.from({ length: gameCount }, (_, i) => i + 1).join(','));
  const dates = schedule.map(game => `${game.m}/${game.d}`);
  assert.equal(new Set(dates).size, gameCount, 'each game date should be unique');
  for (const game of schedule) {
    const date = new Date(Date.UTC(2027, game.m - 1, game.d));
    assert.equal(date.getUTCMonth() + 1, game.m);
    assert.equal(date.getUTCDate(), game.d);
  }
}

test('keeps the existing Toronto schedule and loads the supplied Mets calendar', () => {
  const context = loadSchedules();
  verifySchedule(context.schedulesResult.TOR, 162);
  verifySchedule(context.schedulesResult.NYM, 161);

  const mets = context.schedulesResult.NYM;
  assert.deepEqual(
    [mets[0].m, mets[0].d, mets[0].a, mets[0].o],
    [3, 25, true, 'MIA']
  );
  assert.deepEqual(
    [mets[160].m, mets[160].d, mets[160].a, mets[160].o],
    [9, 26, false, 'CHC']
  );
  assert.deepEqual(
    Array.from(mets).filter(game => game.m === 9 && game.d >= 13 && game.d <= 16)
      .map(game => [game.d, game.o, game.a]),
    [[13, 'WSH', true], [14, 'WSH', true], [15, 'WSH', true], [16, 'WSH', true]]
  );
  assert.deepEqual(
    Array.from(mets).filter(game => game.m === 9 && game.d >= 10 && game.d <= 12)
      .map(game => [game.d, game.o, game.a]),
    [[10, 'CLE', false], [11, 'CLE', false], [12, 'CLE', false]]
  );
  assert.deepEqual(
    Array.from(mets).filter(game => game.m === 9 && game.d >= 24)
      .map(game => [game.d, game.o, game.a]),
    [[24, 'CHC', false], [25, 'CHC', false], [26, 'CHC', false]]
  );
});

test('loads the selected team and keeps Toronto storage keys unchanged', () => {
  const toronto = loadSchedules('TOR');
  const mets = loadSchedules('NYM');

  assert.equal(toronto.activeTeamResult, 'TOR');
  assert.equal(mets.activeTeamResult, 'NYM');
  assert.equal(toronto.teamStorageKeysResult('TOR').local, 'j27');
  assert.equal(toronto.teamStorageKeysResult('TOR').idb, 'state');
  assert.equal(toronto.teamStorageKeysResult('TOR').cloud, 's27');
  assert.deepEqual(
    JSON.parse(JSON.stringify(mets.teamStorageKeysResult('NYM'))),
    { local: 'j27_NYM', idb: 'state_NYM', cloud: 's27_NYM' }
  );
});
