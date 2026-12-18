const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function setup(apiCall) {
  const html = fs.readFileSync(require.resolve('../index.html'), 'utf8');
  const source = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
  class Element {
    children = [];
    dataset = {};
    value = '';
    get childElementCount() { return this.children.length; }
    set innerHTML(_) { assert.fail('Untrusted HTML'); }
    replaceChildren() { this.children = []; }
    appendChild(child) { this.children.push(child); }
  }
  const ids = Object.fromEntries(Array.from(html.matchAll(/id="(message[^"]*)"/g), m => [m[1], new Element()]));
  const document = { getElementById: id => ids[id], createElement: () => new Element() };
  vm.runInNewContext(source, { document, apiCall, BUCKET: 'test', AbortController });
  return ids;
}

test('feed fetches only when opened, renders plain text, filters loaded pages and clears on close', async () => {
  const calls = [];
  const item = { id:'one', type:'production_task', status:'confirmed', createdAt: new Date().toISOString(),
    text:'<img onerror=alert(1)> GTIN', mid:'mid.demo' };
  const ui = setup(async (action, params) => {
    assert.equal(action, 'list-messages');
    calls.push(params);
    return params.cursor ? { items:[{...item, text:'Отчёт', id:'two', status:'post_started'}], cursor:null }
      : {items:[item], cursor:'next'};
  });
  assert.equal(calls.length, 0);
  ui.messages.open = true;
  await ui.messages.ontoggle();
  const list = ui['message-list'];
  assert.equal(list.children[0].children[1].textContent, item.text);
  assert.equal(ui['message-more'].hidden, false);
  await ui['message-more'].onclick();
  assert.equal(calls[1].cursor, 'next');
  assert.equal(list.childElementCount, 2);
  ui['message-filter'].value = 'confirmed';
  ui['message-filter'].onchange();
  assert.equal(list.childElementCount, 1);
  ui['message-query'].value = 'Отчёт';
  ui['message-query'].oninput();
  assert.equal(list.childElementCount, 0);
  ui.messages.open = false;
  ui.messages.ontoggle();
  assert.equal(list.childElementCount, 0);
  assert.equal(ui['message-query'].value, '');
  assert.equal(calls.length, 2);
});

test('refresh drops old messages when access is revoked', async () => {
  const ui = setup(async () => { throw {status:403}; });
  ui.messages.open = true;
  await ui.messages.ontoggle();
  assert.match(ui['message-count'].textContent, /Нет доступа/);
  assert.equal(ui['message-list'].childElementCount, 0);
});
