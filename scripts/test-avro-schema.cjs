const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { gunzipSync } = require('node:zlib');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');
const targets = process.argv.slice(2);
if (!targets.length) targets.push('src/index.template.html', 'dist/index.html', 'dist/index.self-extract.html', 'avro-viewer.html');

// Run the actual application, including event handlers, with small DOM adapters.
// This checks state/output, not browser layout or native keyboard behavior.
function load(relative) {
  let source = fs.readFileSync(path.resolve(root, relative), 'utf8');
  const payload = source.match(/<script id="self-extract-payload"[^>]*>([\s\S]*?)<\/script>/);
  if (payload) source = gunzipSync(Buffer.from(payload[1].trim(), 'base64')).toString('utf8');
  let created = 0;
  const output = { clipboard: [], storage: [], downloads: [], blobs: [] };
  function element(tag = 'div') {
    created++;
    const listeners = new Map();
    const el = {
      tagName: tag.toUpperCase(), children: [], dataset: {}, style: {}, attributes: {}, className: '', textContent: '', value: '', disabled: false, open: false,
      append(...items) { this.children.push(...items); },
      replaceChildren(...items) { this.children = items; this.textContent = ''; },
      setAttribute(name, value) { this.attributes[name] = String(value); },
      getAttribute(name) { return this.attributes[name]; },
      addEventListener(name, fn) { if (!listeners.has(name)) listeners.set(name, []); listeners.get(name).push(fn); },
      async dispatch(name) { for (const fn of listeners.get(name) || []) await fn({ target: this, preventDefault() {}, stopPropagation() {} }); },
      async click() { if (this.tagName === 'A') output.downloads.push({href:this.href,name:this.download}); if (!this.disabled) await this.dispatch('click'); },
      contains(node) { return this === node || this.children.some(child => child.contains(node)); },
      querySelectorAll(selector) { return descendants(this).filter(node => matches(node, selector)); },
      querySelector(selector) { return this.querySelectorAll(selector)[0] || null; },
      focus() { document.activeElement = this; },
      showModal() {}, close() {}, getBoundingClientRect() { return { left: 0, top: 0, right: 100, bottom: 100 }; }
    };
    el.classList = {
      contains(name) { return el.className.split(/\s+/).includes(name); },
      add(...names) { el.className = [...new Set([...el.className.split(/\s+/).filter(Boolean), ...names])].join(' '); },
      remove(...names) { el.className = el.className.split(/\s+/).filter(name => !names.includes(name)).join(' '); },
      toggle(name, force) { const value = force ?? !this.contains(name); value ? this.add(name) : this.remove(name); return value; }
    };
    return el;
  }
  function matches(node, selector) {
    const sortIndex = selector.match(/^\[data-sort-index="(\d+)"\]$/);
    if (sortIndex) return node.dataset.sortIndex === sortIndex[1];
    if (selector.startsWith('.')) return node.classList.contains(selector.slice(1));
    if (selector === '[data-i18n]') return !!node.dataset.i18n;
    if (selector === '[data-i18n-title]') return !!node.dataset.i18nTitle;
    if (selector === '[data-i18n-aria-label]') return !!node.dataset.i18nAriaLabel;
    if (selector === 'details[data-schema-path]') return node.tagName === 'DETAILS' && node.dataset.schemaPath !== undefined;
    return node.tagName.toLowerCase() === selector;
  }
  const elements = new Map(), staticNodes = [];
  for (const match of source.matchAll(/<([a-z][\w-]*)\b([^>]*)>/gi)) {
    const id = match[2].match(/\bid="([^"]+)"/), i18n = match[2].match(/\bdata-i18n="([^"]+)"/);
    if (!id && !i18n) continue;
    const el = element(match[1]);
    if (id) elements.set('#' + id[1], el);
    if (i18n) el.dataset.i18n = i18n[1];
    el.className = match[2].match(/\bclass="([^"]+)"/)?.[1] || '';
    el.disabled = /\bdisabled\b/.test(match[2]);
    staticNodes.push(el);
  }
  const document = {
    body: element('body'), documentElement: element('html'), createElement: element, addEventListener() {},
    querySelector(selector) { assert(elements.has(selector), `Missing DOM target ${selector}`); return elements.get(selector); },
    querySelectorAll(selector) {
      const scoped = selector.match(/^(#[\w-]+) (.+)$/);
      if (scoped) return this.querySelector(scoped[1]).querySelectorAll(scoped[2]);
      return staticNodes.filter(node => matches(node, selector));
    }
  };
  const context = vm.createContext({
    TextDecoder, TextEncoder, Uint8Array, DataView, Blob, Response, DecompressionStream,
    document, window: { addEventListener() {}, scrollTo() {} },
    URL: {createObjectURL(blob) { output.blobs.push(blob); return 'blob:synthetic'; }, revokeObjectURL() {}},
    navigator: { language: 'en', clipboard: { writeText: async text => output.clipboard.push(text) } },
    localStorage: { getItem() { return null; }, setItem(key, value) { output.storage.push([key, value]); } },
    setTimeout() {}, clearTimeout() {}, requestAnimationFrame: fn => fn(),
    __APP_CONFIG_JSON__: { slug: 'avro-viewer', name: 'Avro Viewer', nameJa: 'Avro Viewer', version: '1.0.0' },
    __BUILD_MANIFEST_JSON__: {}, __EMBEDDED_ASSET_BUNDLE_JSON__: {}
  });
  const script = [...source.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].filter(m => !m[0].startsWith('<script data-bk-info-actions')).at(-1)[1];
  const end = script.lastIndexOf('    })();');
  assert(end > 0);
  vm.runInContext(script.slice(0, end) + '\n globalThis.api={state,readHeader,scanBlocks,decodeBlock,buildNames,rootFields,buildFileState,renderSchema,renderActive,activateFile,closeFile,inspectFile,addFiles,buildCurrentCsv,renderData,copyCsv,downloadCsv,t};\n' + script.slice(end), context);
  return { ...context.api, elements, output, source, document, created: () => created };
}
function descendants(node) { return node.children.flatMap(child => [child, ...descendants(child)]); }
const nodes = (api, className) => descendants(api.elements.get('#schemaTree')).filter(node => node.classList.contains(className));
const disclosures = api => nodes(api, 'schema-node').filter(node => node.tagName === 'DETAILS');
function long(value) { let n = BigInt(value); n = (n << 1n) ^ (n >> 63n); const out = []; do { const b = Number(n & 127n); n >>= 7n; out.push(b | (n ? 128 : 0)); } while (n); return Buffer.from(out); }
const bytes = value => Buffer.concat([long(value.length), Buffer.from(value)]);
const string = value => bytes(Buffer.from(value, 'utf8'));
function ocf(schema, data = [], schemaText = JSON.stringify(schema), name = 'example.avro') {
  const sync = Buffer.from('0123456789abcdef');
  const metadata = Buffer.concat([long(2), string('avro.schema'), bytes(Buffer.from(schemaText)), string('avro.codec'), bytes(Buffer.from('null')), long(0)]);
  const datum = Buffer.concat(data);
  const container = Buffer.concat([Buffer.from([79, 98, 106, 1]), metadata, sync, ...(data.length ? [long(data.length), long(datum.length), datum, sync] : [])]);
  assert(container.length < 16384, 'fixtures stay small and synthetic');
  const file = new Blob([container]); file.name = name; file.lastModified = 0; return file;
}
async function open(api, schema, data = [], schemaText, name) {
  const file = ocf(schema, data, schemaText, name), current = api.buildFileState(file);
  current.header = await api.readHeader(file); Object.assign(current, await api.scanBlocks(file, current.header));
  current.ctx = { names: api.buildNames(current.header.schema) }; current.fields = api.rootFields(current.header.schema);
  current.rows = current.blocks.length ? (await api.decodeBlock(current, current.blocks[0])).map((value, index) => ({ recordNumber: index + 1, value })) : [];
  current.inspection = 'ready'; api.state.files.push(current); api.state.activeId = current.id; return current;
}
const selfSchema = { type: 'record', name: 'Node', namespace: 'example', fields: [{ name: 'value', type: 'long' }, { name: 'next', type: ['null', 'Node'] }] };
const mutualSchema = { type: 'record', name: 'A', namespace: 'example', fields: [{ name: 'child', type: ['null', { type: 'record', name: 'B', fields: [{ name: 'parent', type: ['null', 'A'] }] }] }] };
const pairSchema = { type: 'record', name: 'Pair', fields: [{ name: 'first', type: { type: 'record', name: 'Child', fields: [{ name: 'value', type: { type: 'int', logicalType: 'date' } }] } }, { name: 'second', type: 'Child' }] };

for (const target of targets) {
  test(`${target}: self-recursive schema has a finite named reference and unchanged data`, async () => {
    const api = load(target), current = await open(api, selfSchema, [Buffer.concat([long(42), long(0)])]);
    assert.doesNotThrow(() => api.renderSchema(current));
    assert(api.created() < 500, 'tree does not expand recursively');
    assert.deepEqual(nodes(api, 'schema-name').map(node => node.textContent), ['Node', 'value', 'next', '[0]', '[1]']);
    assert.equal(nodes(api, 'schema-reference')[0]?.textContent, 'Reference: example.Node');
    assert.equal(api.elements.get('#schemaRaw').textContent, JSON.stringify(selfSchema, null, 2));
    assert.equal(api.buildCurrentCsv(current), '__record,value,next\r\n1,42,null');
  });
  test(`${target}: mutual recursion is bounded without hiding nonrecursive siblings`, async () => {
    const api = load(target), current = await open(api, mutualSchema, [long(0)]);
    assert.doesNotThrow(() => api.renderSchema(current));
    assert(api.created() < 500);
    assert.equal(nodes(api, 'schema-reference')[0]?.textContent, 'Reference: example.A');
    assert.equal(api.elements.get('#schemaRaw').textContent, JSON.stringify(mutualSchema, null, 2));
    assert.equal(api.buildCurrentCsv(current), '__record,child\r\n1,null');
    const pair = await open(api, pairSchema, [Buffer.concat([long(0), long(1)])]);
    api.renderSchema(pair);
    assert.deepEqual(nodes(api, 'schema-name').map(node => node.textContent), ['Pair', 'first', 'value', 'second', 'value']);
    assert.deepEqual(nodes(api, 'schema-logical').map(node => node.textContent), ['date', 'date']);
    assert.equal(nodes(api, 'schema-reference').length, 0);
  });
  test(`${target}: Raw is populated even if tree rendering fails unexpectedly`, async () => {
    const api = load(target), current = await open(api, pairSchema);
    current.ctx.names.get = () => { throw new Error('synthetic tree-only failure'); };
    assert.throws(() => api.renderSchema(current), /synthetic tree-only failure/);
    assert.equal(api.elements.get('#schemaRaw').textContent, JSON.stringify(pairSchema, null, 2));
  });
  test(`${target}: native compound disclosures start expanded with localized controls`, async () => {
    const api = load(target), current = await open(api, pairSchema);
    api.renderActive();
    assert.equal(disclosures(api).length, 3);
    assert(disclosures(api).every(node => node.open && node.children[0].tagName === 'SUMMARY'));
    assert(nodes(api, 'schema-node').filter(node => node.tagName !== 'DETAILS').every(node => !node.children.some(child => child.tagName === 'SUMMARY')));
    assert.equal(api.elements.get('#expandSchemaButton')?.textContent, 'Expand all');
    assert.equal(api.elements.get('#collapseSchemaButton')?.textContent, 'Collapse all');
    assert.equal(api.elements.get('#collapseSchemaButton')?.disabled, false);
    await api.elements.get('#collapseSchemaButton').click();
    assert(disclosures(api).every(node => !node.open));
    await api.elements.get('#languageButton').click();
    assert.equal(api.elements.get('#expandSchemaButton').textContent, 'すべて展開');
    assert.equal(api.elements.get('#collapseSchemaButton').textContent, 'すべて折りたたむ');
    assert(disclosures(api).every(node => !node.open));
    await api.elements.get('#expandSchemaButton').click();
    assert(disclosures(api).every(node => node.open));
    assert.equal(api.output.storage.length, 1, 'only the requested language change persists');
    assert.equal(api.elements.get('#schemaRaw').textContent, JSON.stringify(pairSchema, null, 2));
  });
  test(`${target}: collapse state survives file, view and language switches without leaking`, async () => {
    const api = load(target), first = await open(api, pairSchema);
    api.renderActive();
    const initial = disclosures(api); assert.equal(initial.length, 3);
    initial[1].open = false;
    // Native toggle may still be queued when another file becomes active.
    const second = await open(api, pairSchema, [], undefined, 'second.avro');
    api.renderActive();
    assert(disclosures(api).every(node => node.open), 'new file is expanded');
    await initial[1].dispatch('toggle');
    await api.elements.get('#collapseSchemaButton').click();
    api.activateFile(first.id);
    assert.deepEqual(disclosures(api).map(node => node.open), [true, false, true]);
    await api.elements.get('#schemaRawButton').click();
    assert.equal(api.elements.get('#expandSchemaButton').disabled, true);
    assert.equal(api.elements.get('#collapseSchemaButton').disabled, true);
    await api.elements.get('#languageButton').click();
    await api.elements.get('#schemaTreeButton').click();
    assert.deepEqual(disclosures(api).map(node => node.open), [true, false, true]);
    api.activateFile(second.id);
    assert(disclosures(api).every(node => !node.open));
    api.closeFile(second.id);
    assert.deepEqual(disclosures(api).map(node => node.open), [true, false, true]);
  });
  test(`${target}: individual toggles and repeated bulk actions preserve sibling independence`, async () => {
    const api = load(target), current = await open(api, pairSchema);
    api.renderActive();
    const initial = disclosures(api); assert.equal(initial.length, 3);
    initial[1].open = false; await initial[1].dispatch('toggle');
    api.renderSchema(current);
    assert.deepEqual(disclosures(api).map(node => node.open), [true, false, true]);
    await api.elements.get('#collapseSchemaButton').click();
    await api.elements.get('#collapseSchemaButton').click();
    assert(disclosures(api).every(node => !node.open));
    await api.elements.get('#expandSchemaButton').click();
    await api.elements.get('#expandSchemaButton').click();
    api.renderSchema(current);
    assert(disclosures(api).every(node => node.open));
    initial[1].open = false; await initial[1].dispatch('toggle');
    api.renderSchema(current);
    assert(disclosures(api).every(node => node.open), 'detached stale toggle cannot overwrite current state');
  });
  test(`${target}: primitive, empty, pending and failed files have no actionable tree controls`, async () => {
    const api = load(target);
    assert.equal(api.elements.get('#expandSchemaButton')?.disabled, true);
    assert.equal(api.elements.get('#copySchemaButton').disabled, true);
    for (const schema of ['string', { type: 'record', name: 'Empty', fields: [] }, { type: 'enum', name: 'Choice', symbols: ['A', 'B'] }, { type: 'fixed', name: 'Id', size: 4 }]) {
      const current = await open(api, schema); api.renderActive();
      assert.equal(disclosures(api).length, 0);
      assert.equal(api.elements.get('#expandSchemaButton').disabled, true);
      assert.equal(api.elements.get('#collapseSchemaButton').disabled, true);
      assert.equal(api.elements.get('#copySchemaButton').disabled, false);
      assert.equal(api.elements.get('#schemaRaw').textContent, JSON.stringify(schema, null, 2));
    }
    const pending = api.buildFileState(ocf(pairSchema)); api.state.files.push(pending); api.state.activeId = pending.id; api.renderActive();
    assert.equal(api.elements.get('#copySchemaButton').disabled, true);
    assert.equal(api.elements.get('#schemaRaw').textContent, '');
    pending.error = 'invalid'; pending.inspection = 'error'; api.renderActive();
    assert.equal(disclosures(api).length, 0);
    assert.equal(api.elements.get('#collapseSchemaButton').disabled, true);
    await api.elements.get('#copySchemaButton').dispatch('click');
    assert.deepEqual(api.output.clipboard, []);
    for (const current of [...api.state.files]) api.closeFile(current.id);
    assert.equal(api.elements.get('#schemaRaw').textContent, '');
    assert.equal(api.elements.get('#schemaTree').children.length, 0);
  });
  test(`${target}: Copy schema retains exact source text after every inspection action`, async () => {
    const api = load(target), original = '  \n' + JSON.stringify(selfSchema, null, 4) + '\n  ';
    const current = await open(api, selfSchema, [Buffer.concat([long(42), long(0)])], original);
    const before = Buffer.from(await current.file.arrayBuffer());
    api.renderActive();
    await api.elements.get('#collapseSchemaButton').click();
    await api.elements.get('#schemaRawButton').click();
    await api.elements.get('#copySchemaButton').click();
    await api.elements.get('#schemaTreeButton').click();
    await api.elements.get('#languageButton').click();
    await api.elements.get('#expandSchemaButton').click();
    await api.elements.get('#copySchemaButton').click();
    assert.deepEqual(api.output.clipboard, [original, original]);
    assert.equal(nodes(api, 'schema-reference')[0]?.textContent, '参照: example.Node');
    assert.equal(current.header.schemaText, original);
    assert.equal(JSON.stringify(current.header.schema), JSON.stringify(selfSchema));
    assert.deepEqual(Buffer.from(await current.file.arrayBuffer()), before);
  });
  test(`${target}: arrays, maps and unions preserve traversal order and logical labels`, async () => {
    const api = load(target), schema = { type: 'record', name: 'Bundle', fields: [
      { name: 'items', type: { type: 'array', items: { type: 'long', logicalType: 'timestamp-millis' } } },
      { name: 'lookup', type: { type: 'map', values: ['null', 'string'] } },
      { name: 'optional', type: ['null', { type: 'fixed', name: 'Amount', size: 4, logicalType: 'decimal', precision: 9, scale: 2 }] }
    ] };
    const current = await open(api, schema); api.renderActive();
    assert.equal(disclosures(api).length, 5);
    assert.deepEqual(nodes(api, 'schema-name').map(node => node.textContent), ['Bundle', 'items', 'items', 'lookup', 'values', '[0]', '[1]', 'optional', '[0]', '[1]']);
    assert.deepEqual(nodes(api, 'schema-logical').map(node => node.textContent), ['timestamp-millis', 'decimal']);
    assert.equal(new Set(disclosures(api).map(node => node.dataset.schemaPath)).size, 5);
    await api.elements.get('#collapseSchemaButton').click();
    assert(disclosures(api).every(node => !node.open));
  });

  test(`${target}: multi-file inspection survives recursive and invalid inputs and reopen resets state`, async () => {
    const api = load(target), recursive = ocf(selfSchema, [Buffer.concat([long(42), long(0)])]);
    const invalid = new Blob(['invalid']); invalid.name = 'invalid.avro'; invalid.lastModified = 0;
    const normal = ocf('string', [string('hello')], undefined, 'normal.avro');
    await api.addFiles([recursive, invalid, normal]);
    assert.deepEqual(Array.from(api.state.files, file => file.inspection), ['ready', 'error', 'ready']);
    assert.equal(api.state.files[0].rows[0].value.value, 42);
    assert.equal(api.state.files[2].rows[0].value, 'hello');
    assert.equal(nodes(api, 'schema-reference').length, 1);
    await api.elements.get('#collapseSchemaButton').click();
    assert(disclosures(api).every(node => !node.open));
    api.closeFile(api.state.files[0].id);
    await api.addFiles([recursive]);
    assert(disclosures(api).every(node => node.open));
    assert.equal(api.state.files.at(-1).collapsedSchemaPaths.size, 0);
  });
  test(`${target}: wide schemas and HTML-like labels stay complete plain text`, async () => {
    const api = load(target), schema = { type: 'record', name: 'Wide', fields: Array.from({ length: 80 }, (_, index) => ({ name: `field_${index}`, type: { type: 'array', items: 'string' } })) };
    const current = await open(api, schema); api.renderActive();
    assert.equal(disclosures(api).length, 81);
    assert.equal(nodes(api, 'schema-name').length, 161);
    await api.elements.get('#collapseSchemaButton').click();
    api.renderSchema(current); assert(disclosures(api).every(node => !node.open));
    const labels = { type: 'record', name: 'Literal', fields: [{ name: '<img src=x onerror=alert(1)>', type: 'string' }] };
    const labeled = await open(api, labels); api.renderActive();
    assert.equal(nodes(api, 'schema-name')[1].textContent, labels.fields[0].name);
    assert.equal(nodes(api, 'schema-name')[1].children.length, 0);
    assert.equal(nodes(api, 'schema-name')[1].innerHTML, undefined);
  });

  test(`${target}: cross-namespace references use the declaration namespace for labels and children`, async () => {
    const api = load(target), schema = { type: 'record', name: 'Root', namespace: 'one', fields: [
      { name: 'original', type: { type: 'record', name: 'Child', fields: [{ name: 'next', type: ['null', 'Child'] }] } },
      { name: 'other', type: { type: 'record', name: 'Other', namespace: 'two', fields: [
        { name: 'reused', type: 'one.Child' }
      ] } }
    ] };
    let current = await open(api, schema); api.renderActive();
    assert.deepEqual(nodes(api, 'schema-reference').map(node => node.textContent), ['Reference: one.Child', 'Reference: one.Child']);
    schema.fields[1].type.fields.unshift({ name: 'local', type: { type: 'record', name: 'Child', fields: [{ name: 'localOnly', type: 'string' }] } });
    current = await open(api, schema); api.renderActive();
    assert.deepEqual(nodes(api, 'schema-reference').map(node => node.textContent), ['Reference: one.Child', 'Reference: one.Child']);
    assert.equal(nodes(api, 'schema-name').filter(node => node.textContent === 'localOnly').length, 1, 'reused one.Child must not resolve next against two.Child');
    assert.equal(nodes(api, 'schema-name').filter(node => node.textContent === 'next').length, 2);
  });

}

// Native button activation/Tab behavior is verified separately in Chromium.
// These tests run real rendering/click handlers and check the replacement DOM.
for (const target of targets) {
  test(`${target}: table sorting uses native buttons and preserves focus through all three states`, async () => {
    const api = load(target), schema = {type:'record',name:'Sortable',fields:[{name:'amount',type:'int'},{name:'label',type:'string'}]};
    const current = await open(api, schema, [Buffer.concat([long(3),string('third')]),Buffer.concat([long(1),string('first')]),Buffer.concat([long(2),string('second')])]);
    api.renderData(current);
    const wrap = api.elements.get('#dataTableWrap');
    const buttons = () => wrap.querySelectorAll('.sort-button');
    assert.equal(buttons().length, 2, 'every sortable header must contain a native button');
    assert(buttons().every(button => button.tagName === 'BUTTON' && button.type === 'button'));
    assert.equal(buttons()[0].getAttribute('aria-label'), 'Sort amount ascending');
    const initial = current.rows.map(row => row.recordNumber);
    for (const [direction, order, ariaSort, nextLabel] of [[1,[2,3,1],'ascending','Sort amount descending'],[-1,[1,3,2],'descending','Clear sorting for amount'],[null,[1,2,3],undefined,'Sort amount ascending']]) {
      const prior = buttons()[0]; prior.focus(); await prior.click();
      const replacement = buttons()[0];
      assert.notEqual(replacement, prior, 'rendering replaces the activated button');
      assert.equal(api.document.activeElement, replacement, 'keyboard focus returns to the same header');
      assert.equal(current.sort?.dir ?? null, direction);
      assert.equal(replacement.getAttribute('aria-label'), nextLabel);
      const th = wrap.querySelectorAll('th')[1];
      assert.equal(th.getAttribute('scope'), 'col');
      assert.equal(th.getAttribute('aria-sort'), ariaSort);
      assert.deepEqual(api.buildCurrentCsv(current).split('\r\n').slice(1).map(line => Number(line.split(',')[0])), order);
      assert.deepEqual(current.rows.map(row => row.recordNumber), initial, 'source rows remain unchanged');
    }
    api.document.activeElement = api.elements.get('#columnsButton');
    await buttons()[1].click();
    assert.equal(api.document.activeElement, api.elements.get('#columnsButton'), 'nonfocused activation does not steal focus');
  });
  test(`${target}: sort controls localize labels and preserve literal field names`, async () => {
    const api = load(target), name = 'long_<b>literal</b>_$&_{field}';
    const current = await open(api, {type:'record',name:'LiteralSort',fields:[{name,type:'int'}]}, [long(2),long(1)]);
    api.state.language = 'ja'; api.renderData(current);
    const button = api.elements.get('#dataTableWrap').querySelectorAll('.sort-button')[0];
    assert(button, 'a native sort button is rendered');
    assert.equal(button.textContent, name);
    assert.equal(button.children.length, 0);
    assert.equal(button.getAttribute('aria-label'), `${name}を昇順に並べ替え`);
    button.focus(); await button.click();
    assert.equal(api.document.activeElement.getAttribute('aria-label'), `${name}を降順に並べ替え`);
  });
}

for (const target of targets) {
  const unavailable = [
    ['missing header', {header:null}], ['pending', {inspection:'pending'}],
    ['reading', {inspection:'reading'}], ['loading page', {loading:true}],
    ['inspection error', {inspection:'error',error:'bad container'}],
    ['read error', {dataError:'bad block'}], ['stored error', {error:'bad container'}]
  ];
  test(`${target}: CSV controls disable for unready input and restore for valid input`, async () => {
    const api = load(target), current = await open(api, {type:'record',name:'Exportable',fields:[{name:'value',type:'int'}]}, [long(42)]);
    const ready = {...current};
    for (const [label, patch] of unavailable) {
      Object.assign(current, ready, patch); api.renderData(current);
      assert.equal(api.elements.get('#copyCsvButton').disabled, true, label);
      assert.equal(api.elements.get('#downloadCsvButton').disabled, true, label);
      Object.assign(current, ready); api.renderData(current);
      assert.equal(api.elements.get('#copyCsvButton').disabled, false, `${label}: copy restored`);
      assert.equal(api.elements.get('#downloadCsvButton').disabled, false, `${label}: save restored`);
    }
    api.state.files=[]; api.state.activeId=null; api.renderActive();
    assert.equal(api.elements.get('#copyCsvButton').disabled, true, 'no active file');
    assert.equal(api.elements.get('#downloadCsvButton').disabled, true, 'no active file');
  });
  test(`${target}: actual CSV callbacks cannot export unready or malformed inputs`, async () => {
    const api = load(target), current = await open(api, {type:'record',name:'Exportable',fields:[{name:'value',type:'int'}]}, [long(42)]);
    const ready = {...current};
    for (const [label, patch] of unavailable) {
      Object.assign(current, ready, patch);
      await api.copyCsv(); api.downloadCsv();
      assert.equal(api.output.clipboard.length, 0, label);
      assert.equal(api.output.downloads.length, 0, label);
      assert.equal(api.output.blobs.length, 0, label);
    }
    api.state.files=[]; api.state.activeId=null;
    await api.copyCsv(); api.downloadCsv();
    assert.equal(api.output.clipboard.length, 0); assert.equal(api.output.downloads.length, 0);
  });
  test(`${target}: a valid zero-record container still exports its schema header`, async () => {
    const api = load(target), current = await open(api, {type:'record',name:'EmptyValid',fields:[{name:'value',type:'int'}]});
    api.renderData(current);
    assert.equal(current.rows.length, 0);
    assert.equal(api.elements.get('#copyCsvButton').disabled, false);
    assert.equal(api.elements.get('#downloadCsvButton').disabled, false);
    api.elements.get('#outputFilename').value='valid-empty.csv';
    await api.copyCsv(); api.downloadCsv();
    assert.equal(api.output.clipboard.at(-1), '__record,value');
    assert.equal(await api.output.blobs.at(-1).text(), '__record,value');
    assert.equal(api.output.downloads.at(-1).name, 'valid-empty.csv');
  });
}

// Hold a single file read so the test controls completion order without timers.
const knownFile = () => new File([fs.readFileSync(path.join(__dirname, 'fixtures/avro-known-205.avro'))], 'known.avro');
function holdRead(file, offset) {
  const started = Promise.withResolvers(), release = Promise.withResolvers();
  const slice = file.slice.bind(file);
  file.slice = (start, end) => {
    const part = slice(start, end);
    if (start === offset) {
      delete file.slice;
      return { async arrayBuffer() {
        started.resolve();
        await release.promise;
        return part.arrayBuffer();
      } };
    }
    return part;
  };
  return { started: started.promise, resolve: release.resolve, reject: release.reject };
}

for (const target of targets) {
  test(`${target}: two Next actions keep page 3 in Table, Record and both CSV exports when page 2 finishes last`, async () => {
    const api = load(target), el = id => api.elements.get('#' + id);
    await api.addFiles([knownFile()]);
    const [current] = api.state.files;
    const slow = holdRead(current.file, current.blocks[1].dataOffset);
    const second = el('nextButton').click();
    await slow.started;
    await el('nextButton').click();
    slow.resolve();
    await second;

    const expected = [201, 202, 203, 204, 205];
    assert.equal(el('pageInfo').textContent, 'Page 3 of 3');
    assert.equal(el('pageRangeLabel').textContent, '201–205 / 205');
    assert.deepEqual(el('dataTableWrap').querySelectorAll('.line-number').map(node => Number(node.textContent)), expected);
    await el('recordModeButton').click();
    assert.deepEqual(el('recordList').querySelectorAll('.record-line').map(node => node.textContent), expected.map(n => 'Record ' + n));
    await el('copyCsvButton').click();
    await el('downloadCsvButton').click();
    const csv = api.output.clipboard.at(-1);
    assert.deepEqual(csv.split('\r\n').slice(1).map(line => Number(line.split(',')[0])), expected);
    assert.equal(await api.output.blobs.at(-1).text(), csv);
  });

  test(`${target}: an old failure cannot end loading or enable CSV while a page jump is pending`, async () => {
    const api = load(target), el = id => api.elements.get('#' + id);
    await api.addFiles([knownFile()]);
    const [current] = api.state.files;
    const old = holdRead(current.file, current.blocks[1].dataOffset);
    const second = el('nextButton').click();
    await old.started;
    const latest = holdRead(current.file, current.blocks[2].dataOffset);
    el('pageJump').value = '3';
    const third = el('pageJump').dispatch('change');
    await latest.started;
    old.reject(new Error('old page'));
    await second;
    assert.equal(current.loading, true);
    assert.equal(current.dataError, '');
    assert.equal(el('copyCsvButton').disabled, true);
    assert.equal(el('downloadCsvButton').disabled, true);
    await api.copyCsv();
    api.downloadCsv();
    assert.equal(api.output.clipboard.length + api.output.downloads.length, 0);
    latest.resolve();
    await third;
    assert.equal(current.loading, false);
    assert.equal(current.rows[0].recordNumber, 201);
    assert.equal(el('downloadCsvButton').disabled, false);
  });

  test(`${target}: resizing the page supersedes the initial read even if it fails later`, async () => {
    const api = load(target), file = knownFile();
    const { blocks } = await api.scanBlocks(file, await api.readHeader(file));
    const initial = holdRead(file, blocks[0].dataOffset);
    const opening = api.addFiles([file]);
    await initial.started;
    const size = api.elements.get('#pageSizeSelect');
    size.value = '50';
    await size.dispatch('change');
    initial.reject(new Error('old initial read'));
    await opening;
    const [current] = api.state.files;
    assert.equal(current.dataError, '');
    assert.equal(current.rows.length, 50);
    assert.equal(current.rows.at(-1).recordNumber, 50);
    assert.equal(api.elements.get('#copyCsvButton').disabled, false);
  });

  test(`${target}: a late success cannot erase a newer error or redraw another file`, async () => {
    const api = load(target), next = api.elements.get('#nextButton');
    await api.addFiles([knownFile(), ocf('string', [string('other')], undefined, 'other.avro')]);
    const [current, other] = api.state.files;
    const old = holdRead(current.file, current.blocks[1].dataOffset);
    const second = next.click();
    await old.started;
    const latest = holdRead(current.file, current.blocks[2].dataOffset);
    const third = next.click();
    await latest.started;
    latest.reject(new Error('new page'));
    await third;
    api.activateFile(other.id);
    old.resolve();
    await second;
    assert.equal(current.dataError, 'new page');
    assert.equal(current.rows.length, 0);
    assert.equal(api.elements.get('#pageInfo').textContent, 'Page 1 of 1');
    await api.copyCsv();
    assert.equal(api.output.clipboard.at(-1), '__record,__value\r\n1,other');
    api.activateFile(current.id);
    assert.equal(api.elements.get('#downloadCsvButton').disabled, true);
    await api.elements.get('#prevButton').click();
    assert.equal(current.rows[0].recordNumber, 101);
    assert.equal(current.dataError, '');
  });

  test(`${target}: closing a file during inspection skips its remaining blocks and opens the next file`, async () => {
    const api = load(target), file = knownFile();
    const { blocks } = await api.scanBlocks(file, await api.readHeader(file));
    const firstSync = holdRead(file, blocks[0].dataOffset + blocks[0].size);
    const opening = api.addFiles([file, ocf('string', [string('next')], undefined, 'next.avro')]);
    await firstSync.started;
    api.closeFile(api.state.files[0].id);
    const slice = file.slice.bind(file);
    let extraReads = 0;
    file.slice = (...args) => { extraReads++; return slice(...args); };
    firstSync.resolve();
    await opening;
    assert.equal(extraReads, 0);
    assert.equal(api.state.files.length, 1);
    assert.equal(api.state.files[0].rows[0].value, 'next');
    assert.equal(api.elements.get('#downloadCsvButton').disabled, false);
  });

  test(`${target}: same-named files can load independently and closing one leaves the other page intact`, async () => {
    const api = load(target), next = api.elements.get('#nextButton');
    await api.addFiles([knownFile(), knownFile()]);
    const [first, second] = api.state.files;
    const a = holdRead(first.file, first.blocks[1].dataOffset);
    const firstRead = next.click();
    await a.started;
    api.activateFile(second.id);
    const b = holdRead(second.file, second.blocks[2].dataOffset);
    const jump = api.elements.get('#pageJump');
    jump.value = '3';
    const secondRead = jump.dispatch('change');
    await b.started;
    a.resolve();
    await firstRead;
    assert.equal(api.elements.get('#pageInfo').textContent, 'Page 3 of 3');
    assert.equal(api.elements.get('#copyCsvButton').disabled, true);
    api.closeFile(second.id);
    b.resolve();
    await secondRead;
    assert.equal(api.state.activeId, first.id);
    assert.equal(api.elements.get('#pageInfo').textContent, 'Page 2 of 3');
    assert.equal(api.elements.get('#dataTableWrap').querySelector('.line-number').textContent, '101');
    assert.equal(api.elements.get('#copyCsvButton').disabled, false);
  });
}
