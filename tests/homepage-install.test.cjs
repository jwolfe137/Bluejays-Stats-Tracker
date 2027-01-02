const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const functionsStart = html.indexOf('function openInstallHelp()');
const functionsEnd = html.indexOf("let bk0='home';", functionsStart);
assert.notEqual(functionsStart, -1, 'home-page functions were found');
assert.notEqual(functionsEnd, -1, 'home-page functions end was found');

let renderCount = 0;
const context = {
  LOGO: 'logo-data',
  TEAMS: { TOR: { name: 'Toronto Blue Jays' }, NYM: { name: 'New York Mets' } },
  activeTeam: 'TOR',
  MSG: '',
  esc: value => String(value),
  localStorage: { setItem(key, value) { this[key] = value; } },
  location: { reload() { this.reloaded = true; } },
  installHelpOpen: false,
  render: () => renderCount++,
  $: () => ({ focus() {} })
};
vm.createContext(context);
vm.runInContext(html.slice(functionsStart, functionsEnd), context);

test('home page summarizes the tracker, instructions, and local data storage', () => {
  const home = context.vHome();
  assert.match(home, /About the tracker/);
  assert.match(home, /instructions at the top of each page/);
  assert.match(home, /saved in this browser on this device/);
  assert.match(home, /Download backups regularly/);
  assert.doesNotMatch(home, /Early version/);
  assert.match(html, /<span id="version">v1\.11<\/span>/);
  assert.match(html, /textContent=`v1\.11\$\{tab==='home'/);
  assert.match(home, /Toronto Blue Jays \(TOR\)/);
  assert.match(home, /New York Mets \(NYM\)/);
});

test('install button opens and closes an accessible Android and Apple guide', () => {
  const home = context.vHome();
  assert.match(home, /onclick="openInstallHelp\(\)">Install on your phone/);
  assert.doesNotMatch(home, /role=dialog/);

  context.openInstallHelp();
  assert.equal(context.installHelpOpen, true);
  assert.equal(renderCount, 1);
  const modal = context.installHelpModal();
  assert.match(modal, /role=dialog aria-modal=true/);
  assert.match(modal, /Android \(Samsung, Google Pixel, etc\.\)/);
  assert.match(modal, /Open as Web App/);
  assert.match(modal, /don’t need an app-store download/);

  context.closeInstallHelp();
  assert.equal(context.installHelpOpen, false);
  assert.equal(context.installHelpModal(), '');
  assert.equal(renderCount, 2);
});

test('team selection persists the choice before entering the tracker', () => {
  context.$ = () => ({ value: 'NYM' });
  context.enterTracker();
  assert.equal(context.localStorage.j27_team, 'NYM');
  assert.equal(context.localStorage.j27_enter, '1');
  assert.equal(context.location.reloaded, true);
  assert.match(html, /body\.entry-neutral/);
  assert.match(html, /body\.team-nym:not\(\.entry-neutral\)/);
});

test('header has an accessible home button that returns to the team picker', () => {
  assert.match(html, /<button class="home-button" type="button" aria-label="Home: choose a team"[^>]*onclick="T\('home'\)"/);
  assert.match(context.vHome(), /Pick your team/);
});

test('Escape closes the install guide', () => {
  assert.match(html, /if\(e\.key==='Escape'&&installHelpOpen\)closeInstallHelp\(\)/);
});
