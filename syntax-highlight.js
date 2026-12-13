// Post-sanitize syntax highlighting for fenced code blocks (not Mermaid).
window.MfvHighlight = (() => {
  const highlighter = typeof window !== 'undefined' ? window.MfvCodeHighlight : null;

  function languageOf(code) {
    for (const cls of code.classList) {
      const m = /^language-([\w+-]+)$/i.exec(cls);
      if (m) return m[1].toLowerCase();
    }
    return '';
  }

  function highlightCodeBlocks(article) {
    if (!highlighter || !article) return;
    for (const code of article.querySelectorAll('pre > code[class*="language-"]')) {
      if (code.closest('[data-mermaid="1"]')) continue;
      const lang = languageOf(code);
      if (!lang || lang === 'mermaid') continue;
      if (!highlighter.isSupported(lang)) continue;
      if (code.classList.contains('mfv-sh')) continue;
      const html = highlighter.highlight(code.textContent, lang);
      if (html === null) continue;
      code.classList.add('mfv-sh');
      code.innerHTML = html;
    }
  }

  return { highlightCodeBlocks };
})();