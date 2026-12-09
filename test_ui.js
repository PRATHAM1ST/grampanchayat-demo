/*
 * Dependency-free unit tests. Run: node --test test_ui.js
 * DOM-shaped fixtures cover state transitions, not browser event/layout fidelity,
 * focus, screen-reader behaviour, colour contrast, or accessibility conformance.
 */
const {describe, test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const fieldSelector = 'input[name],select[name],textarea[name]';
class FixtureEvent {
  constructor(type, options = {}) { this.type = type; this.bubbles = !!options.bubbles; }
}

function loadScript(filename, globals = {}) {
  const context = vm.createContext({Date, Intl, Event: FixtureEvent, ...globals});
  vm.runInContext(fs.readFileSync(path.join(__dirname, filename), 'utf8'), context, {filename});
  return context;
}

function field(name, initialValue = '', options = {}) {
  let value = String(initialValue);
  const type = options.type || 'text';
  const node = {
    name, type,
    tagName: type === 'select-one' ? 'SELECT' : type === 'textarea' ? 'TEXTAREA' : 'INPUT',
    form: options.form === '' ? null : {id: options.form || 'intake'},
    checked: !!options.checked,
    files: options.files || [],
    events: [],
    get value() { return value; },
    set value(next) {
      next = String(next);
      // A native select cannot keep a value absent from its current options.
      value = options.choices && !options.choices.includes(next) ? '' : next;
    },
    dispatchEvent(event) {
      this.events.push({type: event.type, bubbles: event.bubbles});
      if (event.type === 'change') options.onChange?.(this);
      if (event.type === 'input') options.onInput?.(this);
      return true;
    },
  };
  return node;
}

function container(fields = [], details = []) {
  return {
    fields, details, events: [],
    querySelectorAll(selector) {
      if (selector === fieldSelector) return this.fields;
      if (selector === 'details') return this.details;
      throw new Error('Unexpected fixture selector: ' + selector);
    },
    dispatchEvent(event) {
      this.events.push({type: event.type, bubbles: event.bubbles});
      this.onInput?.(event);
      return true;
    },
  };
}

function uiContext(extra = {}) {
  return loadScript('ui-state.js', {
    location: {hash: '#request'}, window: {scrollY: 420}, ...extra,
  });
}

function intake(populated = false) {
  const values = populated ? {
    phone: '+91 (98765) 43210', language: 'हिन्दी', shared: 'Family member',
    window: 'સાંજે 6 વાગ્યા પછી', hamlet: 'પટેલવાસ', safe: 'Ask for me first',
    notify: 'SMS', description: 'નળ તૂટ્યો છે. Keep <original> wording & punctuation.',
  } : {
    phone: '', language: 'ગુજરાતી', shared: 'Mine', window: '', hamlet: '',
    safe: 'Yes', notify: 'None', description: '',
  };
  const choices = {
    language: ['ગુજરાતી', 'हिन्दी', 'English'], shared: ['Mine', 'Family member', 'Other'],
    safe: ['Ask for me first', 'Yes'], notify: ['None', 'SMS', 'WhatsApp'],
  };
  return container(Object.entries(values).map(([name, value]) => field(name, value, {
    type: choices[name] ? 'select-one' : name === 'description' ? 'textarea' : name === 'phone' ? 'tel' : 'text',
    choices: choices[name],
  })), [{open: populated}, {open: false}]);
}

const valuesOf = node => Object.fromEntries(node.fields.map(item => [item.name, item.value]));

describe('View-state helpers — unit tests with DOM-shaped fixtures', () => {
  test('normalizes every Gujarati and Devanagari digit, including zero', () => {
    const {normalizeMobile} = uiContext();
    assert.equal(normalizeMobile('૯૮૭૬૫૪૩૨૧૦'), '9876543210');
    assert.equal(normalizeMobile('९८७६५४३२१०'), '9876543210');
    assert.equal(normalizeMobile('+૯૧ (૯૮૭૬૫) ૪૩૨૧૦'), '9876543210');
    assert.equal(normalizeMobile('+९१ (९८७६५) ४३२१०'), '9876543210');
    assert.equal(normalizeMobile('+९૧ (९८૭૬५) ४૩૨१०'), '9876543210');
  });

  test('accepts a valid Indian mobile with supported separators and optional +91', () => {
    const {normalizeMobile} = uiContext();
    for (const value of ['9876543210', '98765 43210', '98765-43210', '(98765) 43210', ' +91 (98765) 43210 ', '+91\t98765\n43210']) {
      assert.equal(normalizeMobile(value), '9876543210', value);
    }
    for (const value of ['6000000000', '7000000000', '8000000000', '9000000000']) {
      assert.equal(normalizeMobile(value), value);
    }
  });

  test('rejects invalid prefixes, lengths and unexpected characters', () => {
    const {normalizeMobile} = uiContext();
    const invalid = ['', null, undefined, '12345', '5876543210', '0987654321',
      '987654321', '98765432100', '919876543210', '+1 9876543210', '+92 9876543210',
      '+91+919876543210', '98765x43210', '98765.43210', '98765/43210', '९८७६५४३२१'];
    for (const value of invalid) assert.equal(normalizeMobile(value), '', String(value));
  });

  test('captures and restores all intake entries without translating user wording', () => {
    const helpers = uiContext();
    const original = intake(true);
    const expected = valuesOf(original);
    const saved = helpers.captureFields(original);
    original.fields[0].value = 'changed after capture';
    const rebuilt = intake(false);
    assert.equal(helpers.restoreFields(rebuilt, saved).missingFiles, false);
    assert.deepEqual(valuesOf(rebuilt), expected);
    for (const restored of rebuilt.fields) {
      const expectedEvents = restored.tagName === 'SELECT'
        ? [{type: 'change', bubbles: true}, {type: 'input', bubbles: true}]
        : [{type: 'input', bubbles: true}];
      assert.deepEqual(restored.events, expectedEvents, restored.name);
    }
  });

  test('resynchronizes OTP-like visual slots after every saved field is restored', () => {
    const helpers = uiContext();
    const original = container([
      field('otp', '608241', {form: 'verify'}),
      field('phone', '9876543210', {form: 'verify', type: 'tel'}),
      field('language', 'हिन्दी', {form: 'verify', type: 'select-one'}),
      field('description', 'Keep this original description.', {form: 'verify', type: 'textarea'}),
      field('confirmed', 'on', {form: 'verify', type: 'checkbox', checked: true}),
    ]);
    const expected = valuesOf(original);
    const rebuilt = container();
    let slots = Array(6).fill('');
    let updates = 0;
    const otp = field('otp', '', {form: 'verify', onInput: current => {
      // OTP is first: an input event during the restore loop would see incomplete
      // phone/language/description/checkbox values and fail this regression.
      assert.deepEqual(valuesOf(rebuilt), expected);
      assert.equal(rebuilt.fields.find(item => item.name === 'confirmed').checked, true);
      slots = Array.from(current.value);
      updates++;
    }});
    rebuilt.fields = [
      otp, field('phone', '', {form: 'verify', type: 'tel'}),
      field('language', 'ગુજરાતી', {form: 'verify', type: 'select-one', choices: ['ગુજરાતી', 'हिन्दी', 'English']}),
      field('description', '', {form: 'verify', type: 'textarea'}),
      field('confirmed', 'on', {form: 'verify', type: 'checkbox', checked: false}),
    ];
    helpers.restoreFields(rebuilt, helpers.captureFields(original));
    assert.deepEqual(slots, ['6', '0', '8', '2', '4', '1']);
    assert.equal(updates, 1);
    assert.deepEqual(otp.events, [{type: 'input', bubbles: true}]);
  });

  test('restores entries, open disclosures and emits input only after state is ready', () => {
    const helpers = uiContext();
    const original = intake(true);
    const saved = helpers.captureViewState(original);
    assert.equal(saved.route, '#request');
    assert.equal(saved.scrollY, 420);
    const rebuilt = intake(false);
    rebuilt.details[1].open = true;
    rebuilt.onInput = () => {
      assert.deepEqual(valuesOf(rebuilt), valuesOf(original));
      assert.deepEqual(rebuilt.details.map(item => item.open), [true, false]);
    };
    assert.equal(helpers.restoreViewState(rebuilt, saved).missingFiles, false);
    assert.deepEqual(rebuilt.events, [{type: 'input', bubbles: true}]);
  });

  test('does not restore values or emit events on another route or without a snapshot', () => {
    const helpers = uiContext();
    const saved = helpers.captureViewState(intake(true));
    const rebuilt = intake(false);
    const before = valuesOf(rebuilt);
    helpers.location.hash = '#find';
    assert.equal(helpers.restoreViewState(rebuilt, saved).missingFiles, false);
    assert.equal(helpers.restoreViewState(rebuilt, null).missingFiles, false);
    assert.deepEqual(valuesOf(rebuilt), before);
    assert.deepEqual(rebuilt.details.map(item => item.open), [false, false]);
    assert.deepEqual(rebuilt.events, []);
  });

  test('restores nested dynamic selects before dependent fields', () => {
    const helpers = uiContext();
    const original = container([
      field('kind', 'Change status', {form: 'update', type: 'select-one'}),
      field('status', 'Linked duplicate', {form: 'update', type: 'select-one'}),
      field('linked', 'GP-EXISTING42', {form: 'update'}),
      field('note', 'Same water point; preserve this explanation.', {form: 'update', type: 'textarea'}),
    ]);
    const saved = helpers.captureFields(original);
    const rebuilt = container();
    const changes = [];
    const note = field('note', '', {form: 'update', type: 'textarea'});
    const kind = field('kind', 'Add note', {form: 'update', type: 'select-one',
      choices: ['Add note', 'Change status'], onChange: selected => {
        changes.push('kind:' + selected.value);
        const status = field('status', 'Under review', {form: 'update', type: 'select-one',
          choices: ['Under review', 'Linked duplicate'], onChange: selectedStatus => {
            changes.push('status:' + selectedStatus.value);
            rebuilt.fields = [kind, selectedStatus, field('linked', '', {form: 'update'}), note];
          },
        });
        rebuilt.fields = [kind, status, note];
      },
    });
    rebuilt.fields = [kind, field('visibility', 'Internal note', {form: 'update', type: 'select-one'}), note];
    helpers.restoreFields(rebuilt, saved);
    assert.deepEqual(changes, ['kind:Change status', 'status:Linked duplicate']);
    assert.deepEqual(valuesOf(rebuilt), valuesOf(original));
  });

  test('uses form identity for repeated field names and restores both checked states', () => {
    const helpers = uiContext();
    const original = container([
      field('phone', '9876543210', {form: 'intake'}),
      field('phone', '6000000000', {form: 'lookup'}),
      field('confirmed', 'on', {form: 'first', type: 'checkbox', checked: true}),
      field('confirmed', 'on', {form: 'second', type: 'checkbox', checked: false}),
      field('query', 'પાણી', {form: ''}),
    ]);
    const rebuilt = container([
      field('phone', '', {form: 'lookup'}),
      field('confirmed', 'on', {form: 'second', type: 'checkbox', checked: true}),
      field('phone', '', {form: 'intake'}),
      field('confirmed', 'on', {form: 'first', type: 'checkbox', checked: false}),
      field('query', '', {form: ''}),
    ]);
    helpers.restoreFields(rebuilt, helpers.captureFields(original));
    const find = (name, form) => rebuilt.fields.find(item => item.name === name && (item.form?.id || '') === form);
    assert.equal(find('phone', 'intake').value, '9876543210');
    assert.equal(find('phone', 'lookup').value, '6000000000');
    assert.equal(find('confirmed', 'first').checked, true);
    assert.equal(find('confirmed', 'second').checked, false);
    assert.equal(find('query', '').value, 'પાણી');
  });

  test('skips removed fields without dropping remaining entries', () => {
    const helpers = uiContext();
    const original = container([field('removed', 'old'), field('description', 'Keep me')]);
    const rebuilt = container([field('description', '')]);
    helpers.restoreFields(rebuilt, helpers.captureFields(original));
    assert.equal(rebuilt.fields[0].value, 'Keep me');
  });

  test('restores selected files when DataTransfer is supported', () => {
    class FixtureDataTransfer {
      constructor() { this.files = []; this.items = {add: file => this.files.push(file)}; }
    }
    const helpers = uiContext({DataTransfer: FixtureDataTransfer});
    const file = {name: 'sample.jpg', type: 'image/jpeg', size: 1234};
    const original = container([field('photo', '', {type: 'file', files: [file]})]);
    const rebuilt = container([field('photo', '', {type: 'file'})]);
    const result = helpers.restoreFields(rebuilt, helpers.captureFields(original));
    assert.equal(result.missingFiles, false);
    assert.equal(rebuilt.fields[0].files.length, 1);
    assert.equal(rebuilt.fields[0].files[0], file);
  });

  test('reports unavailable file restoration while preserving text fields', () => {
    const helpers = uiContext();
    const original = container([
      field('photo', '', {type: 'file', files: [{name: 'sample.jpg'}]}), field('note', 'Keep the note'),
    ]);
    const rebuilt = container([field('photo', '', {type: 'file'}), field('note', '')]);
    assert.equal(helpers.restoreFields(rebuilt, helpers.captureFields(original)).missingFiles, true);
    assert.equal(rebuilt.fields[1].value, 'Keep the note');
    const emptyFile = container([field('photo', '', {type: 'file'})]);
    assert.equal(helpers.restoreFields(rebuilt, helpers.captureFields(emptyFile)).missingFiles, false);
  });
});

// workspace.js produces HTML; these tests inspect actual returned render output.
// App collaborators are stubbed so no browser, storage, API or outgoing action runs.
function workspaceContext(initialLanguage = 'en') {
  let language = initialLanguage;
  const controls = {ticketfilter: 'All', ticketsort: 'Due date', ticketquery: ''};
  const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
  const context = loadScript('workspace.js', {
    lang: () => language, esc: escape,
    t: (en, hindi) => language === 'hi' ? hindi : en,
    statusTag: (status, label = status, overdue = false) => `<em data-state="${escape(status)}" data-overdue="${overdue}">${escape(label)}</em>`,
    btn: (label, route) => `<a href="#${escape(route)}">${escape(label)}</a>`,
    main: {querySelector: selector => ({value: controls[selector.match(/name=(\w+)/)[1]]})},
  });
  return {context, controls, setLanguage: next => { language = next; }};
}

function sampleTicket(overrides = {}) {
  return {id: 'GP-TEST01', summary: 'પાણીનો નળ તૂટ્યો છે.', status: 'In progress',
    category: 'Water points', location: 'પટેલવાસ', owner: 'Ravi',
    created: '2026-12-01T10:00:00Z', due: '2026-12-11', ...overrides};
}

const rowIds = html => [...html.matchAll(/href="#item\/([^"#]+)"/g)].map(match => match[1]);

describe('Workspace helpers and rendering — unit tests', () => {
  test('marks supported original scripts without translating or accepting embedded markup', () => {
    const {context} = workspaceContext();
    for (const [original, language] of [['પાણીનો નળ તૂટ્યો છે.', 'gu'], ['नल टूट गया है।', 'hi'], ['A broken water tap', 'en']]) {
      const rendered = context.recordText(original);
      assert.ok(rendered.includes(original));
      assert.match(rendered, new RegExp('lang="' + language + '"'));
      assert.match(rendered, /translate="no" data-verbatim dir="auto"/);
    }
    const rendered = context.recordText('<img src=x onerror="alert(1)"> & more');
    assert.ok(!rendered.includes('<img'));
    assert.ok(rendered.includes('&lt;img') && rendered.includes('&quot;') && rendered.includes('&amp;'));
    for (const unclear of ['12345', 'GP-DEMO06', 'પાણી पानी', 'Water પાણી', 'éclairage']) {
      assert.ok(!context.recordText(unclear).includes(' lang='), unclear);
    }
  });

  test('rejects invalid dates and formats valid dates without inventing a time', () => {
    const {context} = workspaceContext();
    for (const invalid of [null, undefined, '', ' ', 'not a date', '2026-02-30',
      '2026-02-30T05:00:00Z', '2026-13-05', '09/12/2026', new Date(NaN)]) {
      assert.equal(context.formatRecordDate(invalid), '—', String(invalid));
    }
    assert.equal(context.formatRecordDate('2024-02-29'), '29 Feb 2024');
    assert.equal(context.formatRecordDate('2026-12-09'), '9 Dec 2026');
    assert.equal(context.formatRecordDate('2026-12-09', {time: true}), '9 Dec 2026');
  });

  test('uses India time at a date boundary and supports all three interface locales', () => {
    const {context, setLanguage} = workspaceContext();
    assert.equal(context.formatRecordDate('2026-12-09T20:00:00Z'), '10 Dec 2026');
    assert.match(context.formatRecordDate('2026-12-09T20:00:00Z', {time: true}), /1:30/);
    setLanguage('hi');
    assert.match(context.formatRecordDate('2026-12-09'), /\p{Script=Devanagari}/u);
    setLanguage('gu');
    assert.match(context.formatRecordDate('2026-12-09'), /\p{Script=Gujarati}/u);
    setLanguage('unsupported');
    assert.equal(context.formatRecordDate('2026-12-09'), '9 Dec 2026');
  });

  test('recognizes terminal statuses without treating reported work as closure', () => {
    const {context} = workspaceContext();
    for (const status of ['Closed', 'Out of scope', 'Linked duplicate', 'Linked as duplicate']) assert.equal(context.ticketFinished(status), true, status);
    for (const status of ['Work reported complete', 'Resident confirmed', 'In progress', 'Reopened']) assert.equal(context.ticketFinished(status), false, status);
  });

  test('terminal details show an outcome and no future-update promise', () => {
    const {context} = workspaceContext();
    for (const status of ['Closed', 'Out of scope', 'Linked duplicate', 'Linked as duplicate']) {
      const rendered = context.ticketDocument(sampleTicket({status, completedOn: '2026-12-08'}));
      assert.ok(!rendered.includes('Next update by'), status);
      assert.ok(!rendered.includes('2026-12-11'), status);
      assert.match(rendered, /No further update is scheduled\./);
      assert.match(rendered, /Outcome/);
      assert.match(rendered, /Work date/);
      assert.match(rendered, /8 Dec 2026/);
      assert.ok(!rendered.includes('Closure date'));
    }
    assert.match(context.ticketDocument(sampleTicket({status:'Closed'})), /Check the history for its recorded outcome/);
  });

  test('active details retain a readable next-update date and original-language heading', () => {
    const {context} = workspaceContext();
    const rendered = context.ticketDocument(sampleTicket({status:'Work reported complete'}));
    assert.match(rendered, /Next update by/);
    assert.match(rendered, /<time datetime="2026-12-11">11 Dec 2026<\/time>/);
    assert.match(rendered, /<h1><span translate="no" data-verbatim dir="auto" lang="gu">/);
    const malicious = context.ticketDocument(sampleTicket({summary:'<script>alert(1)</script>', location:'<b>location</b>'}));
    assert.ok(!malicious.includes('<script>') && !malicious.includes('<b>location</b>'));
  });

  test('list rows add descriptive context and suppress terminal due dates', () => {
    const {context} = workspaceContext();
    const rendered = context.ticketList([sampleTicket({status:'Closed'})], () => false, '2026-12-09');
    assert.match(rendered, /Water points/);
    assert.match(rendered, /પટેલવાસ/);
    assert.match(rendered, /No further update is scheduled\./);
    assert.ok(!rendered.includes('2026-12-11'));
  });

  test('retains pending, status, overdue and search filtering', () => {
    const {context, controls} = workspaceContext();
    const tickets = [
      sampleTicket({id:'GP-A', status:'In progress', due:'2026-12-08', owner:'Meera'}),
      sampleTicket({id:'GP-B', status:'Closed', due:'2026-12-09'}),
      sampleTicket({id:'GP-C', status:'Work reported complete'}),
      sampleTicket({id:'GP-D', status:'Resident confirmed'}),
    ];
    const overdue = ticket => ticket.status === 'In progress' && ticket.due < '2026-12-09';
    const render = () => context.ticketList(tickets, overdue, '2026-12-09');
    controls.ticketfilter = 'Pending';
    assert.deepEqual(rowIds(render()), ['GP-A', 'GP-C']);
    controls.ticketfilter = 'Closed';
    assert.deepEqual(rowIds(render()), ['GP-B']);
    controls.ticketfilter = 'Overdue';
    assert.deepEqual(rowIds(render()), ['GP-A']);
    controls.ticketfilter = 'All'; controls.ticketquery = '  MEERA  ';
    assert.deepEqual(rowIds(render()), ['GP-A']);
    controls.ticketquery = 'GP-C';
    assert.deepEqual(rowIds(render()), ['GP-C']);
    controls.ticketquery = 'no-match';
    assert.match(render(), /No matching tickets\./);
  });

  test('retains each sorting choice without mutating the input collection', () => {
    const {context, controls} = workspaceContext();
    const tickets = [
      sampleTicket({id:'GP-A', created:'2026-12-01T10:00:00Z', due:'2026-12-08', owner:'Meera'}),
      sampleTicket({id:'GP-B', created:'2026-12-03T10:00:00Z', due:'2026-12-09', owner:'Ravi'}),
      sampleTicket({id:'GP-C', created:'2026-12-02T10:00:00Z', due:'2026-12-11', owner:'Anita'}),
      sampleTicket({id:'GP-D', created:'2026-12-04T10:00:00Z', due:'', owner:'Suman'}),
    ];
    const expected = {
      'Due date': ['GP-A', 'GP-B', 'GP-C', 'GP-D'], 'Newest': ['GP-D', 'GP-B', 'GP-C', 'GP-A'],
      'Oldest': ['GP-A', 'GP-C', 'GP-B', 'GP-D'], 'Owner': ['GP-C', 'GP-A', 'GP-B', 'GP-D'],
    };
    for (const [choice, ids] of Object.entries(expected)) {
      controls.ticketsort = choice;
      assert.deepEqual(rowIds(context.ticketList(tickets, () => false, '2026-12-09')), ids, choice);
    }
    assert.deepEqual(tickets.map(ticket => ticket.id), ['GP-A', 'GP-B', 'GP-C', 'GP-D']);
  });

  test('uses localized Hindi metadata while retaining the original Gujarati summary', () => {
    const {context} = workspaceContext('hi');
    const rendered = context.ticketDocument(sampleTicket({status:'Closed'}));
    assert.match(rendered, /जिम्मेदार अधिकारी/);
    assert.match(rendered, /परिणाम/);
    assert.match(rendered, /कोई अगला अपडेट निर्धारित नहीं है।/);
    assert.match(rendered, /પાણીનો નળ તૂટ્યો છે\./);
    assert.match(rendered, /lang="gu"/);
  });
});
