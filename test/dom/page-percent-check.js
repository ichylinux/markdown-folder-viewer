// Runs after page.js on a page whose file name has a bare "%" and whose
// document has no heading: the title falls back to the raw file name and the
// rest of page.js (focus, pane messages) still gets set up.
(() => {
  const problems = [];
  const article = document.querySelector('article.mfv-document');
  const pane = document.querySelector('iframe.mfv-pane');

  if (!location.pathname.endsWith('/100%.html')) problems.push('path is not malformed: ' + location.pathname);
  if (document.title !== '100%.html') problems.push('document title: ' + document.title);
  if (!article) problems.push('rendered article missing');
  else if (document.activeElement !== article) problems.push('reading surface is not focused');

  if (!pane) problems.push('sidebar iframe missing');
  else {
    // A fragment-only URL shows that the message was handled without leaving.
    window.dispatchEvent(new MessageEvent('message', {
      origin: new URL(chrome.runtime.getURL('')).origin,
      source: pane.contentWindow,
      data: {
        type: 'mfv-open',
        token: new URL(pane.src).searchParams.get('nonce'),
        url: location.href.split('#')[0] + '#opened',
      },
    }));
    if (location.hash !== '#opened') problems.push('pane message was not handled');
  }

  const out = document.createElement('pre');
  out.id = 'result';
  out.textContent = JSON.stringify({ cases: [{ name: 'page:malformed-percent-path', problems }] });
  document.body.appendChild(out);
})();
