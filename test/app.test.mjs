import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../src/assets/js/app.js', import.meta.url), 'utf8');

function loadApp({ checked = false, buttonDisabled = true, accepted = false, storageBlocked = false } = {}) {
  class Element extends EventTarget {
    checked = false;
    disabled = false;
    hidden = false;
    dataset = {};
    textContent = '';
    style = { setProperty() {} };
    classList = { add() {}, remove() {} };
    setAttribute() {}
    getBoundingClientRect() { return { height: 0 }; }
    focus() {}
  }
  const elements = new Map();
  const element = selector => {
    if (!elements.has(selector)) elements.set(selector, new Element());
    return elements.get(selector);
  };
  element('#app-options').textContent = JSON.stringify({
    effects: { motionEnabledByDefault: false, soundAvailable: false, volume: 0.25 }, assets: {}
  });
  element('#exit-url').textContent = 'null';
  element('#age-confirm').checked = checked;
  element('#enter').disabled = buttonDisabled;
  const session = new Map(accepted ? [['hypno.accepted.v1', '1']] : []);
  const timers = [];
  const window = Object.assign(new EventTarget(), {
    matchMedia: () => Object.assign(new EventTarget(), { matches: false }),
    localStorage: { getItem() { if (storageBlocked) throw Error('Unavailable'); return null; }, setItem() {} },
    sessionStorage: {
      getItem(key) { if (storageBlocked) throw Error('Unavailable'); return session.get(key) ?? null; },
      setItem(key, value) { if (storageBlocked) throw Error('Unavailable'); session.set(key, value); }
    },
    setTimeout(callback) { timers.push(callback); return timers.length; },
    clearTimeout() {}, requestAnimationFrame() { return 1; }, scrollTo() {}
  });
  const document = Object.assign(new EventTarget(), {
    querySelector: element, querySelectorAll: () => [], getElementById: id => element('#' + id),
    body: element('body'), documentElement: element('html')
  });
  runInNewContext(source, { window, document });
  assert.equal(window.hypnoReady, true, 'Application initialization must succeed');
  return { element, window, session, flushTimers() { while (timers.length) timers.shift()(); } };
}

test('a checkbox restored before initialization enables entry without accepting automatically', () => {
  const { element, session } = loadApp({ checked: true });
  assert.equal(element('#enter').disabled, false);
  assert.equal(element('#gate').hidden, false);
  assert.equal(element('#profile').hidden, true);
  assert.equal(session.has('hypno.accepted.v1'), false);
  element('#entry-form').dispatchEvent(new Event('submit', { cancelable: true }));
  assert.equal(element('#profile').hidden, false);
  assert.equal(session.get('hypno.accepted.v1'), '1');
});

test('an unchecked checkbox overrides a browser-restored enabled button', () => {
  const { element } = loadApp({ buttonDisabled: false });
  assert.equal(element('#enter').disabled, true);
  element('#entry-form').dispatchEvent(new Event('submit', { cancelable: true }));
  assert.equal(element('#profile').hidden, true);
});

for (const persisted of [false, true]) {
  test('pageshow synchronizes form state restored after the event (persisted=' + persisted + ')', () => {
    const app = loadApp();
    const event = new Event('pageshow');
    Object.defineProperty(event, 'persisted', { value: persisted });
    app.window.dispatchEvent(event);
    app.element('#age-confirm').checked = true;
    app.flushTimers();
    assert.equal(app.element('#enter').disabled, false);
    assert.equal(app.element('#profile').hidden, true);
    app.window.dispatchEvent(event);
    app.element('#age-confirm').checked = false;
    app.flushTimers();
    assert.equal(app.element('#enter').disabled, true);
  });
}

for (const type of ['input', 'change']) {
  test(type + ' synchronizes checked and unchecked states', () => {
    const { element } = loadApp();
    const checkbox = element('#age-confirm');
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event(type));
    assert.equal(element('#enter').disabled, false);
    checkbox.checked = false;
    checkbox.dispatchEvent(new Event(type));
    assert.equal(element('#enter').disabled, true);
  });
}

test('a restored checkbox works when browser storage is unavailable', () => {
  const { element } = loadApp({ checked: true, storageBlocked: true });
  assert.equal(element('#enter').disabled, false);
  element('#entry-form').dispatchEvent(new Event('submit', { cancelable: true }));
  assert.equal(element('#profile').hidden, false);
});

test('a previously accepted session still opens the profile without effects', () => {
  const { element } = loadApp({ accepted: true });
  assert.equal(element('#profile').hidden, false);
  assert.equal(element('#gate').hidden, true);
});
