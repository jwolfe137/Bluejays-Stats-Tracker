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
  verifySchedule(context.schedulesResult.NYM, 162);

  const mets = context.schedulesResult.NYM;
  assert.deepEqual(
    [mets[0].m, mets[0].d, mets[0].a, mets[0].o],
    [3, 25, true, 'MIA']
  );
  assert.deepEqual(
    [mets[161].m, mets[161].d, mets[161].a, mets[161].o],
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

test('matches every regular-season Mets game in the supplied CSV', () => {
  const expected = `3/25@MIA,3/27@MIA,3/28@MIA,3/29@WSH,3/30@WSH,3/31@WSH,4/2SF,4/3SF,4/4SF,4/5CIN,4/6CIN,4/7CIN,4/8CIN,4/9@DET,4/10@DET,4/11@DET,4/13LAA,4/14LAA,4/15LAA,4/16@COL,4/17@COL,4/18@COL,4/19@ATH,4/20@ATH,4/21@ATH,4/23TEX,4/24TEX,4/25TEX,4/26TOR,4/27TOR,4/28TOR,4/29@ATL,4/30@ATL,5/1@ATL,5/2@ATL,5/4@PHI,5/5@PHI,5/6@PHI,5/7TB,5/8TB,5/9TB,5/11PHI,5/12PHI,5/13PHI,5/14@MIL,5/15@MIL,5/16@MIL,5/17@SD,5/18@SD,5/19@SD,5/21@MIN,5/22@MIN,5/23@MIN,5/24ATL,5/25ATL,5/26ATL,5/28NYY,5/29NYY,5/30NYY,5/31@BAL,6/1@BAL,6/2@BAL,6/3MIA,6/4MIA,6/5MIA,6/6MIA,6/7@KC,6/8@KC,6/9@KC,6/11@SF,6/12@SF,6/13@SF,6/15SD,6/16SD,6/17SD,6/18WSH,6/19WSH,6/20WSH,6/21MIL,6/22MIL,6/23MIL,6/25@STL,6/26@STL,6/27@STL,6/28@ARI,6/29@ARI,6/30@ARI,7/1@LAD,7/2@LAD,7/3@LAD,7/4@LAD,7/6MIA,7/7MIA,7/8MIA,7/9LAD,7/10LAD,7/11LAD,7/16@NYY,7/17@NYY,7/18@NYY,7/19@BOS,7/20@BOS,7/21@BOS,7/22PHI,7/23PHI,7/24PHI,7/25PHI,7/26ARI,7/27ARI,7/28ARI,7/30@PIT,7/31@PIT,8/1@PIT,8/2@CIN,8/3@CIN,8/4@CIN,8/6WSH,8/7WSH,8/8WSH,8/9ATL,8/10ATL,8/11ATL,8/13STL,8/14STL,8/15STL,8/17@HOU,8/18@HOU,8/19@HOU,8/20@ATL,8/21@ATL,8/22@ATL,8/24COL,8/25COL,8/26COL,8/27CWS,8/28CWS,8/29CWS,8/31@MIA,9/1@MIA,9/2@MIA,9/3@PHI,9/4@PHI,9/5@PHI,9/6SEA,9/7SEA,9/8SEA,9/10CLE,9/11CLE,9/12CLE,9/13@WSH,9/14@WSH,9/15@WSH,9/16@WSH,9/17@CHC,9/18@CHC,9/19@CHC,9/21PIT,9/22PIT,9/23PIT,9/24CHC,9/25CHC,9/26CHC`.split(',');
  const actual = Array.from(loadSchedules('NYM').schedulesResult.selected, game =>
    `${game.m}/${game.d}${game.a ? '@' : ''}${game.o}`);
  assert.deepEqual(actual, expected);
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
