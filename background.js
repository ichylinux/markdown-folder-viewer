// A missing file:// Markdown page (never there, or deleted and then reloaded)
// ends on Chrome's own error page, where no content script runs, so the
// folder pane would vanish with it. Send such a tab to the viewer instead: it
// keeps the folder tree on the left and says which file is missing.
const MARKDOWN = /\.(?:md|mdown|markdown)$/i;

// tabId -> the missing URL that tab was last sent away from. Going back from
// the viewer fails on that URL again; letting it through shows Chrome's page
// instead of bouncing the reader forward forever.
const redirected = new Map();

function missingTarget(details) {
  if (details.frameId !== 0 || details.error !== 'net::ERR_FILE_NOT_FOUND') return null;
  let url;
  try {
    url = new URL(details.url);
  } catch {
    return null;
  }
  if (url.protocol !== 'file:' || !MARKDOWN.test(url.pathname)) return null;
  url.hash = '';
  return url.href;
}

function onError(details) {
  const missing = missingTarget(details);
  if (!missing) return;
  if (redirected.get(details.tabId) === missing) {
    redirected.delete(details.tabId);
    return;
  }
  redirected.set(details.tabId, missing);
  chrome.tabs.update(details.tabId, {
    url: chrome.runtime.getURL('viewer.html') + '?missing=' + encodeURIComponent(missing),
  });
}

// A file page that loads means the reader moved on.
function onCommitted(details) {
  if (details.frameId === 0) redirected.delete(details.tabId);
}

const FILE_FILTER = { url: [{ schemes: ['file'] }] };
chrome.webNavigation.onErrorOccurred.addListener(onError, FILE_FILTER);
chrome.webNavigation.onCommitted.addListener(onCommitted, FILE_FILTER);
chrome.tabs.onRemoved.addListener(tabId => redirected.delete(tabId));
