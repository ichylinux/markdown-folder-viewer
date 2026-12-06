// background.js: a missing file:// Markdown page goes to the viewer, once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../background.js', import.meta.url), 'utf8');

function load() {
  const listeners = {};
  const updates = [];
  const event = name => ({ addListener: (fn, filter) => { listeners[name] = { fn, filter }; } });
  const chrome = {
    runtime: { getURL: path => 'chrome-extension://id/' + path },
    tabs: { update: (tabId, props) => updates.push({ tabId, url: props.url }), onRemoved: event('removed') },
    webNavigation: { onErrorOccurred: event('error'), onCommitted: event('committed') },
  };
  runInNewContext(source, { chrome, URL });
  return { listeners, updates };
}

const notFound = (url, extra = {}) => ({ tabId: 7, frameId: 0, url, error: 'net::ERR_FILE_NOT_FOUND', ...extra });
const viewer = url => 'chrome-extension://id/viewer.html?missing=' + encodeURIComponent(url);

test('listens to file:// navigations only', () => {
  const { listeners } = load();
  // The filters come from another realm, so compare their JSON.
  assert.equal(JSON.stringify(listeners.error.filter), '{"url":[{"schemes":["file"]}]}');
  assert.equal(JSON.stringify(listeners.committed.filter), '{"url":[{"schemes":["file"]}]}');
});

test('a missing Markdown page opens the viewer in missing mode', () => {
  const { listeners, updates } = load();
  listeners.error.fn(notFound('file:///home/me/notes/gone.md#part'));
  listeners.error.fn(notFound('file:///home/me/notes/A%20B.MARKDOWN', { tabId: 8 }));
  assert.deepEqual(updates, [
    { tabId: 7, url: viewer('file:///home/me/notes/gone.md') },
    { tabId: 8, url: viewer('file:///home/me/notes/A%20B.MARKDOWN') },
  ]);
});

test('other errors, frames, and files are left alone', () => {
  const { listeners, updates } = load();
  listeners.error.fn(notFound('file:///home/me/notes/gone.txt'));
  listeners.error.fn(notFound('file:///home/me/notes/gone.md', { frameId: 3 }));
  listeners.error.fn(notFound('file:///home/me/notes/gone.md', { error: 'net::ERR_ABORTED' }));
  listeners.error.fn(notFound('file:///home/me/notes/gone.md', { error: 'net::ERR_ACCESS_DENIED' }));
  assert.deepEqual(updates, []);
});

test('going back to the same missing page is not redirected again', () => {
  const { listeners, updates } = load();
  const url = 'file:///home/me/notes/gone.md';
  listeners.error.fn(notFound(url));
  listeners.error.fn(notFound(url)); // back from the viewer
  assert.equal(updates.length, 1);
  listeners.error.fn(notFound(url)); // forward again
  assert.equal(updates.length, 2);
});

test('a loaded file page or a closed tab resets that tab', () => {
  const { listeners, updates } = load();
  const url = 'file:///home/me/notes/gone.md';
  listeners.error.fn(notFound(url));
  listeners.committed.fn({ tabId: 7, frameId: 0, url: 'file:///home/me/notes/README.md' });
  listeners.error.fn(notFound(url));
  listeners.removed.fn(7);
  listeners.error.fn(notFound(url));
  assert.equal(updates.length, 3);
});
