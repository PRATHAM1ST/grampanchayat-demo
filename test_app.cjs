'use strict';

// DOM integration tests for the actual unbundled app. All API traffic is mocked;
// no HTTP request, SMS, WhatsApp message, or callback leaves this process.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { randomUUID } = require('node:crypto');
const { JSDOM, VirtualConsole } = require('jsdom');

const root = __dirname;
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const demoMode = { demo: true, browserDemo: true, messagingMode: 'demo', messagingChannels: [] };
const namedMode = { demo: false, browserDemo: false, messagingMode: 'unconfigured', messagingChannels: [] };
const emptySettings = { desk: '', hours: '', number: '', responseTime: '', whatsapp: '', sms: '' };
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

async function until(predicate, description = 'DOM update') {
  for (let i = 0; i < 250; i += 1) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 4));
  }
  assert.fail(`Timed out waiting for ${description}`);
}

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

async function app(t, options = {}) {
  const errors = [];
  const calls = [];
  const console = new VirtualConsole();
  console.on('jsdomError', error => errors.push(error.message));
  const dom = new JSDOM(html, {
    url: `https://gram-setu.test/${options.hash || '#home'}`,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    virtualConsole: console,
  });
  const w = dom.window;
  const d = w.document;
  const mode = { ...(options.mode || demoMode) };
  const settings = { ...emptySettings, ...options.settings };
  w.localStorage.setItem('gramsetu.language', options.language || 'en');
  for (const [key, value] of Object.entries(options.session || {})) w.sessionStorage.setItem(key, value);
  w.scrollTo = () => {};
  w.HTMLElement.prototype.scrollIntoView = function () {};
  // jsdom does not implement the browser's named-control lookup on forms.
  // Supply only the existing staff page's form.kind and form.status lookups;
  // the controls, form events and production handlers remain the actual DOM.
  for (const name of ['kind', 'status']) {
    Object.defineProperty(w.HTMLFormElement.prototype, name, {
      configurable: true,
      get() { return this.elements.namedItem(name) || undefined; },
    });
  }
  w.crypto.randomUUID = randomUUID;
  Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async () => {} }, configurable: true });
  w.speechSynthesis = { cancel() {}, getVoices: () => [], speak() {}, speaking: false };
  w.Audio = class { play() { return Promise.resolve(); } pause() {} };
  w.addEventListener('error', event => errors.push(event.message));

  function defaultReply(action, data) {
    if (action === 'mode') return mode;
    if (action === 'help') return settings;
    if (action === 'request') return { id: 'CB-TEST01', phone: data.phone, language: data.language, code: 'sample-private-code' };
    if (action === 'requestOtp') return { phone: data.phone, demoOtp: '123456' };
    if (action === 'verifyOtp') return { token: 'sample-resident-token' };
    if (action === 'residentHome') return { phone: '6000000000', calls: [], tickets: [] };
    if (action === 'residentLogout') return {};
    throw Error(`Unexpected mocked API action: ${action}`);
  }

  w.fetch = async (url, init) => {
    assert.match(String(url), /^\/api\/[a-zA-Z]+$/, 'Only the app API can be called');
    assert.equal(init.method, 'POST');
    const payload = JSON.parse(init.body);
    const endpoint = String(url).slice('/api/'.length);
    const action = endpoint === 'demo' ? payload.action : endpoint;
    const data = endpoint === 'demo' ? payload.data : payload;
    const request = { endpoint, action, data };
    calls.push(request);
    const custom = options.reply ? await options.reply(action, data, request) : undefined;
    const result = custom === undefined ? defaultReply(action, data) : custom;
    const body = endpoint === 'demo' ? { result } : result;
    return { ok: true, headers: { get: () => 'application/json' }, json: async () => body };
  };

  // Script tags determine load order, exactly as in index.html. CSS and other
  // resources are not fetched by this DOM-only test environment.
  const context = dom.getInternalVMContext();
  for (const script of d.querySelectorAll('script[src]')) {
    const filename = script.getAttribute('src').replace(/^\//, '');
    assert.ok(!filename.includes('..'), 'Script must be in this repository');
    new vm.Script(fs.readFileSync(path.join(root, filename), 'utf8'), { filename }).runInContext(context);
  }

  t.after(() => {
    w.close();
    assert.deepEqual(errors, [], 'No DOM runtime errors');
  });

  const settled = () => d.querySelector('main').getAttribute('aria-busy') !== 'true' && !d.querySelector('#language')?.disabled;
  const wait = async predicate => {
    await tick();
    await until(() => settled() && (!predicate || predicate()), 'rendered page');
    await tick(); // Let the real MutationObserver complete its translation pass.
  };
  const navigate = async (hash, predicate) => {
    const link = d.querySelector(`a[href="${hash}"]`);
    assert.ok(link, `Navigation link ${hash} exists`);
    link.click();
    await wait(() => w.location.hash === hash && (!predicate || predicate()));
  };
  const language = async value => {
    const control = d.querySelector('#language');
    assert.equal(control.disabled, false);
    control.value = value;
    control.dispatchEvent(new w.Event('change', { bubbles: true }));
    await wait(() => d.documentElement.lang === value);
  };
  const fill = (formId, name, value) => {
    const form = d.getElementById(formId);
    assert.ok(form, `Form ${formId} exists`);
    const control = form.elements.namedItem(name);
    assert.ok(control, `Field ${name} exists`);
    control.value = value;
    if (control.tagName === 'SELECT') control.dispatchEvent(new w.Event('change', { bubbles: true }));
    control.dispatchEvent(new w.Event('input', { bubbles: true }));
    return control;
  };
  const submit = formId => {
    const form = d.getElementById(formId);
    assert.ok(form, `Form ${formId} exists`);
    form.requestSubmit();
  };
  await wait(() => !!d.querySelector('main h1'));
  return { w, d, calls, errors, wait, navigate, language, fill, submit, settled };
}

const headings = {
  en: { home: 'Need help with a village problem?', request: 'Request a call', help: 'How can we help?' },
  gu: { home: 'ગામની કોઈ સમસ્યામાં મદદ જોઈએ છે?', request: 'ફોન માટે વિનંતી કરો', help: 'અમે કેવી રીતે મદદ કરી શકીએ?' },
  hi: { home: 'गाँव की किसी समस्या में मदद चाहिए?', request: 'कॉल का अनुरोध करें', help: 'हम कैसे मदद कर सकते हैं?' },
};

for (const locale of ['en', 'gu', 'hi']) {
  test(`actual home, callback and help render in ${locale}`, async t => {
    const a = await app(t, { language: locale });
    assert.equal(a.d.documentElement.lang, locale);
    assert.equal(a.d.querySelector('main h1').textContent, headings[locale].home);
    assert.equal(a.d.querySelectorAll('.service-card').length, 4);
    assert.equal(a.d.querySelectorAll('.steps li').length, 3);
    await a.navigate('#request', () => !!a.d.getElementById('intake'));
    assert.equal(a.d.querySelector('main h1').textContent, headings[locale].request);
    assert.ok(a.d.querySelector('#phone-hint').textContent.trim());
    assert.equal(a.d.querySelector('[name=phone]').getAttribute('aria-describedby'), 'phone-hint');
    await a.navigate('#help', () => a.d.querySelector('main h1')?.textContent === headings[locale].help);
    assert.equal(a.d.querySelectorAll('.contact-item').length, 3);
    assert.equal(a.d.querySelector('a[href^="tel:"]'), null, 'Missing phone is not made into a fake contact link');
    if (locale !== 'en') {
      const script = locale === 'gu' ? /\p{Script=Gujarati}/u : /\p{Script=Devanagari}/u;
      assert.match(a.d.querySelector('.empty-contact').textContent, script);
      assert.doesNotMatch(a.d.querySelector('main').textContent, /Not published|What happens next\?|About this demo/);
    }
  });
}

test('header language changes retain every intake value and both disclosures', async t => {
  const a = await app(t, { hash: '#request' });
  const expected = {
    phone: '+91 ૬૦૦૦૦૦૦૦૦૦', language: 'हिन्दी', shared: 'Family member', safe: 'Yes',
    window: 'Weekdays after 5 pm', hamlet: 'Test locality', notify: 'WhatsApp',
    description: 'પાણીના નળ પાસે સમસ્યા છે.',
  };
  for (const [name, value] of Object.entries(expected)) a.fill('intake', name, value);
  for (const details of a.d.querySelectorAll('#intake details')) {
    details.open = true;
    details.dispatchEvent(new a.w.Event('toggle'));
  }
  for (const locale of ['gu', 'hi', 'en']) {
    await a.language(locale);
    const form = a.d.getElementById('intake');
    for (const [name, value] of Object.entries(expected)) assert.equal(form.elements.namedItem(name).value, value, `${name} survives ${locale}`);
    assert.equal(form.elements.notify.disabled, false);
    assert.deepEqual([...form.querySelectorAll('details')].map(item => item.open), [true, true]);
    assert.notEqual(a.d.querySelector('#description-count').textContent, '0 / 1,000');
  }
});

test('repeated invalid phone submissions retain the hint; corrected submission sends normalized data and shows a receipt', async t => {
  const a = await app(t, { hash: '#request' });
  let phone = a.fill('intake', 'phone', '12345');
  a.submit('intake');
  await a.wait(() => !!a.d.querySelector('.form-error'));
  a.submit('intake');
  await a.wait(() => !!a.d.querySelector('.form-error'));
  assert.equal(a.calls.filter(call => call.action === 'request').length, 0);
  assert.equal(phone.getAttribute('aria-invalid'), 'true');
  assert.equal(a.d.activeElement, phone);
  assert.equal(phone.getAttribute('aria-describedby'), 'phone-hint intake-error');
  phone = a.fill('intake', 'phone', '+91 ૬૦૦૦૦૦૦૦૦૦');
  assert.equal(phone.hasAttribute('aria-invalid'), false);
  assert.equal(phone.getAttribute('aria-describedby'), 'phone-hint');
  a.fill('intake', 'language', 'हिन्दी');
  a.fill('intake', 'shared', 'Family member');
  a.fill('intake', 'safe', 'Yes');
  a.fill('intake', 'notify', 'SMS');
  a.fill('intake', 'window', 'Evening');
  a.fill('intake', 'hamlet', 'Sample locality');
  a.fill('intake', 'description', 'A sample water-point issue.');
  a.submit('intake');
  await a.wait(() => a.w.location.hash === '#receipt' && !!a.d.querySelector('.receipt-card'));
  const requests = a.calls.filter(call => call.action === 'request');
  assert.equal(requests.length, 1);
  assert.deepEqual({ ...requests[0].data, nonce: undefined }, {
    phone: '6000000000', language: 'हिन्दी', shared: 'Family member', safe: 'Yes', notify: 'SMS',
    window: 'Evening', hamlet: 'Sample locality', description: 'A sample water-point issue.', nonce: undefined,
  });
  assert.match(requests[0].data.nonce, /^[0-9a-f-]{36}$/i);
  assert.equal(a.d.querySelector('.receipt-ref').textContent, 'CB-TEST01');
  assert.match(a.d.querySelector('main').textContent, /A call request is not yet an issue ticket/);
  assert.match(a.d.querySelector('main').textContent, /No real callback will be made/);
});

test('an API failure leaves the callback details editable and retains the entered note', async t => {
  const a = await app(t, { hash: '#request', reply(action) {
    if (action === 'request') throw Error('Service unavailable. Please try again.');
  } });
  a.fill('intake', 'phone', '6000000000');
  a.fill('intake', 'description', 'Keep this sample note.');
  a.submit('intake');
  await a.wait(() => !!a.d.querySelector('.form-error'));
  assert.equal(a.d.querySelector('#intake [name=description]').value, 'Keep this sample note.');
  assert.equal(a.d.querySelector('[name=phone]').value, '6000000000');
  assert.equal(a.d.querySelector('#intake [type=submit]').disabled, false);
  assert.equal(a.d.querySelector('#language').disabled, false);
  assert.equal(a.w.location.hash, '#request');
});

test('the browser demo explicitly explains fictional records and simulated messaging', async t => {
  const a = await app(t, { hash: '#help' });
  assert.equal(a.d.getElementById('serviceBanner').hidden, false);
  assert.match(a.d.querySelector('main').textContent, /not an official government service/);
  assert.match(a.d.querySelector('main').textContent, /No live messages are sent/);
  await a.navigate('#request', () => !!a.d.getElementById('intake'));
  assert.match(a.d.querySelector('main').textContent, /This is a practice request/);
  assert.match(a.d.querySelector('main').textContent, /SMS and WhatsApp updates are simulated/);
});

test('named-account mode shows only configured contacts and approved callback expectations', async t => {
  const a = await app(t, {
    hash: '#help', mode: { ...namedMode, messagingMode: 'configured', messagingChannels: ['SMS'] },
    settings: { desk: 'Sample office at Test Road', hours: 'Sample opening hours', number: '+91 60000 00000',
      responseTime: 'Sample approved callback expectation.', whatsapp: '+916000000000', sms: '+916000000000' },
  });
  assert.equal(a.d.getElementById('serviceBanner').hidden, true);
  assert.equal(a.d.querySelector('a[href^="tel:"]').getAttribute('href'), 'tel:+916000000000');
  assert.equal(a.d.querySelector('a[href^="sms:"]').getAttribute('href'), 'sms:+916000000000');
  assert.equal(a.d.querySelector('a[href^="https://wa.me/"]').getAttribute('href'), 'https://wa.me/916000000000');
  assert.match(a.d.querySelector('main').textContent, /Sample opening hours/);
  assert.doesNotMatch(a.d.querySelector('main').textContent, /About this demo|No live messages are sent/);
  await a.navigate('#request', () => !!a.d.getElementById('intake'));
  assert.match(a.d.querySelector('.expectations').textContent, /Sample approved callback expectation/);
  assert.doesNotMatch(a.d.querySelector('main').textContent, /practice request|simulated in this demo/);
  assert.deepEqual([...a.d.querySelector('[name=notify]').options].map(option => option.value), ['None', 'SMS']);
});

for (const status of ['Closed', 'Out of scope', 'Linked duplicate', 'In progress']) {
  test(`resident ${status} tracking ${status === 'In progress' ? 'retains' : 'suppresses'} a due date`, async t => {
    const a = await app(t, { hash: '#track/GP-TEST01', session: { 'gramsetu.residentToken': 'sample-token' },
      reply(action) {
        if (action === 'track') return {
          id: 'GP-TEST01', title: 'Sample issue', location: 'Test locality', status, due: '2030-01-02',
          history: [{ at: '2026-12-09T10:00:00Z', state: status, note: status }], tickets: [], followups: [], relatedRecords: [],
        };
      },
    });
    const content = a.d.querySelector('main').textContent;
    if (status === 'In progress') {
      assert.match(content, /Next update by/);
      assert.match(content, /2030/);
    } else {
      assert.doesNotMatch(content, /Next update by|2030/);
      assert.match(content, /No further update is scheduled/);
    }
  });
}

test('private access-code fields survive a language switch in the actual lookup form', async t => {
  const a = await app(t, { hash: '#find', mode: namedMode });
  a.fill('lookup', 'id', 'CB-TEST01');
  a.fill('lookup', 'code', 'sample-private-code');
  await a.language('gu');
  assert.equal(a.d.querySelector('#lookup [name=id]').value, 'CB-TEST01');
  assert.equal(a.d.querySelector('#lookup [name=code]').value, 'sample-private-code');
  assert.equal(a.d.querySelector('#lookup [name=code]').type, 'password');
});

test('an in-progress demo OTP survives language changes and repopulates its decorative slots', async t => {
  const a = await app(t, { hash: '#find' });
  a.fill('resident-phone', 'phone', '6000000000');
  a.submit('resident-phone');
  await a.wait(() => !!a.d.getElementById('resident-verify'));
  a.fill('resident-verify', 'otp', '1234');
  await a.language('hi');
  assert.equal(a.d.querySelector('[name=otp]').value, '1234');
  assert.deepEqual([...a.d.querySelectorAll('.ux4g-otp-slot')].map(slot => slot.textContent), ['1', '2', '3', '4', '', '']);
  assert.equal(a.d.querySelector('[name=otp]').getAttribute('autocomplete'), 'one-time-code');
  a.fill('resident-verify', 'otp', '123456');
  await a.language('gu');
  assert.deepEqual([...a.d.querySelectorAll('.ux4g-otp-slot')].map(slot => slot.textContent), ['1', '2', '3', '4', '5', '6']);
  assert.equal(a.calls.filter(call => call.action === 'requestOtp').length, 1, 'Changing language does not send another code');
});

test('a slow callback-page request cannot overwrite a later Help navigation', async t => {
  const pending = deferred();
  let holdNextHelp = true;
  const a = await app(t, { mode: namedMode, reply(action) {
    if (action === 'help' && holdNextHelp) { holdNextHelp = false; return pending.promise; }
  } });
  a.d.querySelector('a[href="#request"]').click();
  await until(() => a.calls.some(call => call.action === 'help'), 'delayed callback settings request');
  await a.navigate('#help', () => a.d.querySelector('main h1')?.textContent === headings.en.help);
  const title = a.d.title;
  pending.resolve(emptySettings);
  await tick();
  await tick();
  assert.equal(a.w.location.hash, '#help');
  assert.equal(a.d.querySelector('main h1').textContent, headings.en.help);
  assert.equal(a.d.getElementById('intake'), null);
  assert.equal(a.d.title, title);
  assert.equal(a.d.querySelector('#language').disabled, false);
});

for (const formId of ['attempt', 'update']) {
  test(`staff ${formId} retains its draft after failure and clears it before a successful rerender`, async t => {
    const isCall = formId === 'attempt';
    const id = isCall ? 'CB-DRAFT01' : 'GP-DRAFT01';
    const row = isCall
      ? { id, status: 'Queued', phone: '6000000000', language: 'English', shared: 'Mine', safe: 'Ask for me first', window: 'Evening', hamlet: 'Test locality', source: 'Web' }
      : { id, status: 'In progress', summary: 'Sample streetlight repair', category: 'Streetlights', location: 'Sample junction', owner: 'Test Operator', due: '2030-01-04' };
    const board = {
      actor: 'Test Operator', role: 'Operator', demo: true,
      settings: { owners: { Streetlights: ['Test Operator', 'Test Operator', 'Test Operator'] } },
      people: ['Test Operator'], states: { 'In progress': ['Waiting', 'Closed'] },
      calls: isCall ? [row] : [], tickets: isCall ? [] : [row],
    };
    const rerender = deferred();
    let rejectMutation = true;
    let saved = false;
    let boardReads = 0;
    const a = await app(t, { hash: '#item/' + id, reply(action) {
      if (action === 'board') {
        boardReads += 1;
        return boardReads === 2 ? rerender.promise : board;
      }
      if (action === 'detail') return {
        row: { ...row, ...(saved && isCall ? { status: 'Scheduled' } : {}) },
        related: [], channels: [], notifications: [], history: [],
      };
      if (action === formId) {
        if (rejectMutation) throw Error('Service unavailable. Please try again.');
        saved = true;
        return {};
      }
    } });

    const original = a.d.getElementById(formId);
    assert.ok(original, `The real ${formId} form rendered`);
    for (const disclosure of a.d.querySelectorAll('main details')) disclosure.open = true;
    const values = isCall
      ? { outcome: 'Call later', retry: '2030-01-02T16:30', note: 'Sample internal call note.' }
      : { kind: 'Add note', visibility: 'Resident can see this', note: 'Sample progress update.', due: '2030-01-04' };
    for (const [name, value] of Object.entries(values)) a.fill(formId, name, value);
    const draftKey = original.dataset.draftKey;
    assert.ok(draftKey, 'The actual form has its staff draft key');
    const draftBefore = a.w.sessionStorage.getItem(draftKey);
    assert.ok(draftBefore, 'Input events stored a draft');
    assert.equal(JSON.parse(draftBefore).note, values.note);

    a.submit(formId);
    await a.wait(() => !!original.querySelector('.form-error'));
    assert.equal(a.d.getElementById(formId), original, 'Failure keeps the editable form');
    assert.equal(a.w.sessionStorage.getItem(draftKey), draftBefore, 'Failure preserves the saved draft');
    for (const [name, value] of Object.entries(values)) assert.equal(original.elements.namedItem(name).value, value);
    assert.equal(original.querySelector('[type=submit]').disabled, false);
    assert.equal(boardReads, 1, 'Failure does not request a replacement page');

    rejectMutation = false;
    a.submit(formId);
    await until(() => boardReads === 2, 'the successful mutation to begin rerendering');
    assert.equal(a.w.sessionStorage.getItem(draftKey), null, 'The draft is cleared before the replacement page can restore it');
    assert.equal(a.d.querySelector('main').getAttribute('aria-busy'), 'true', 'The replacement page is deliberately still loading');
    const mutations = a.calls.filter(call => call.action === formId);
    assert.equal(mutations.length, 2, 'Exactly one failed and one successful mutation were sent');
    for (const [name, value] of Object.entries({ ...values, id })) assert.equal(mutations[1].data[name], value);
    if (!isCall) assert.equal(mutations[1].data.version, 0);

    rerender.resolve(board);
    await a.wait(() => a.d.getElementById(formId) !== original);
    const replacement = a.d.getElementById(formId);
    assert.ok(replacement, 'The staff form is available for the next action');
    assert.equal(replacement.elements.note.value, '', 'Submitted notes are not restored into the new form');
    assert.equal(replacement.elements.namedItem(isCall ? 'retry' : 'due').value, '');
    assert.equal(replacement.elements.namedItem(isCall ? 'outcome' : 'visibility').value, isCall ? 'Call started' : 'Internal note');
    assert.equal(a.w.sessionStorage.getItem(draftKey), null);
    assert.match(a.d.querySelector('#notice').textContent, isCall ? /Call outcome saved/ : /Ticket updated/);
  });
}
