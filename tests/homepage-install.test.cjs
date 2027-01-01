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
  assert.match(html, /<span>v1\.09<\/span>/);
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

test('Escape closes the install guide', () => {
  assert.match(html, /if\(e\.key==='Escape'&&installHelpOpen\)closeInstallHelp\(\)/);
});
