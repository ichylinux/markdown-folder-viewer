window.MfvRender = (() => {
  function makeToc(headings, article) {
    article.querySelector('.toc')?.remove();
    if (!headings.length) return;
    // Not part of the document itself, so it starts collapsed.
    const box = document.createElement('details');
    box.className = 'toc';
    const title = document.createElement('summary');
    title.className = 'toc-title';
    title.textContent = 'Contents';
    box.appendChild(title);
    const ul = document.createElement('ul');
    for (const h of headings) {
      const li = document.createElement('li');
      li.style.marginLeft = ((h.level - 1) * 12) + 'px';
      const a = document.createElement('a');
      a.href = '#' + h.id;
      a.textContent = h.text;
      li.appendChild(a);
      ul.appendChild(li);
    }
    box.appendChild(ul);
    article.insertBefore(box, article.firstChild);
  }

  let mermaidMarkerSeq = 0;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const svgEl = name => document.createElementNS(SVG_NS, name);

  // Each diagram gets its own marker id, so several diagrams on one page do
  // not share (and overwrite) a single arrowhead definition.
  function arrowMarker(svg) {
    const defs = svgEl('defs');
    const marker = svgEl('marker');
    const markerId = 'mermaid-arrow-' + (++mermaidMarkerSeq);
    marker.setAttribute('id', markerId);
    marker.setAttribute('markerWidth', '8');
    marker.setAttribute('markerHeight', '8');
    marker.setAttribute('refX', '7');
    marker.setAttribute('refY', '3');
    marker.setAttribute('orient', 'auto');
    const poly = svgEl('path');
    poly.setAttribute('d', 'M0,0 L0,6 L7,3 z');
    poly.setAttribute('fill', 'currentColor');
    marker.appendChild(poly);
    defs.appendChild(marker);
    svg.appendChild(defs);
    return `url(#${markerId})`;
  }

  function renderMermaid(article) {
    mermaidMarkerSeq = 0;
    const mermaid = window.MfvMermaid;
    if (mermaid) mermaid.reset();
    for (const node of article.querySelectorAll('[data-mermaid="1"]')) {
      try {
        renderMermaidNode(node, mermaid);
      } catch {
        // Leave this diagram's source in place so one failure does not stop the others.
      }
    }
  }

  function renderSyntaxHighlight(article) {
    window.MfvHighlight?.highlightCodeBlocks(article);
  }

  function renderMermaidNode(node, mermaid) {
    const pre = node.querySelector('pre');
    const src = pre ? pre.textContent : node.textContent;
    const svg = renderFlowchart(src, mermaid);
    if (svg) {
      const box = document.createElement('div');
      box.className = 'mermaid-box';
      box.appendChild(svg);
      node.replaceWith(box);
      return;
    }
    const state = mermaid ? mermaid.renderStateDiagram(src) : null;
    if (state && state.svg) {
      const box = document.createElement('div');
      box.className = 'mermaid-box';
      box.appendChild(state.svg);
      node.replaceWith(box);
      return;
    }
    // State-diagram syntax this subset does not draw keeps the source, with
    // the line that stopped the parse. Other diagrams stay as they were.
    if (state && state.line) {
      const message = `未対応の Mermaid 記法です（${state.line} 行目）`;
      const existing = pre ? pre.previousElementSibling : node.firstElementChild;
      if (existing && existing.textContent === message) return;
      const note = document.createElement('p');
      note.textContent = message;
      if (pre) pre.before(note);
      else node.prepend(note);
    }
  }

  function renderFlowchart(src, mermaid) {
    const lines = src.split('\n').map(s => s.trim()).filter(Boolean);
    if (!lines.length || !/^flowchart\s+(TD|TB|LR|RL|BT)|^graph\s+(TD|TB|LR|RL|BT)/i.test(lines[0])) return null;
    const edges = [], nodes = new Map();
    const getNode = (id, label) => {
      if (!nodes.has(id)) nodes.set(id, { id, label: label || id });
      else if (label) nodes.get(id).label = label;
    };
    for (const l of lines.slice(1)) {
      const m = l.match(/^([\w-]+)\s*(?:\[([^\]]*)\]|\(([^)]*)\)|\{([^}]*)\})?\s*(?:-->|---|==>|-.->)\s*([\w-]+)\s*(?:\[([^\]]*)\]|\(([^)]*)\)|\{([^}]*)\})?/);
      if (m) {
        const label1 = m[2] || m[3] || m[4], label2 = m[6] || m[7] || m[8];
        getNode(m[1], label1);
        getNode(m[5], label2);
        edges.push([m[1], m[5]]);
        continue;
      }
      const solo = l.match(/^([\w-]+)\s*(?:\[([^\]]*)\]|\(([^)]*)\)|\{([^}]*)\})/);
      if (solo) getNode(solo[1], solo[2] || solo[3] || solo[4]);
    }
    if (!nodes.size) return null;

    const arr = [...nodes.values()];
    const lr = /\bLR\b/i.test(lines[0]);
    // Boxes start at 110x40 and grow to hold the whole (wrapped) label.
    for (const n of arr) {
      n.lines = mermaid.wrapLabel(n.label);
      n.w = Math.max(110, mermaid.linesWidth(n.lines) + 16);
      n.h = 40 + (n.lines.length - 1) * mermaid.LABEL_LINE_HEIGHT;
    }
    const maxW = Math.max(...arr.map(n => n.w));
    const maxH = Math.max(...arr.map(n => n.h));
    const w = lr ? Math.max(680, arr.length * (maxW + 60)) : Math.max(420, maxW + 60);
    const h = lr ? Math.max(160, maxH + 60) : arr.reduce((sum, n) => sum + n.h + 50, 30);

    const svg = svgEl('svg');
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    // Natural size; CSS max-width shrinks it in narrow columns but never
    // blows a small chart up to the full column width.
    svg.setAttribute('width', w);
    svg.setAttribute('height', h);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Mermaid flowchart');

    const markerEnd = arrowMarker(svg);

    // Box centers.
    const pos = {};
    let top = 10;
    arr.forEach((n, i) => {
      pos[n.id] = lr
        ? { x: 30 + maxW / 2 + i * (w - 40 - maxW) / Math.max(1, arr.length - 1), y: h / 2 }
        : { x: w / 2, y: top + n.h / 2 };
      top += n.h + 50;
    });

    for (const [a, b] of edges) {
      if (!pos[a] || !pos[b]) continue;
      const line = svgEl('line');
      // LR: right edge to left edge; TD: bottom edge to top edge.
      line.setAttribute('x1', lr ? pos[a].x + nodes.get(a).w / 2 : pos[a].x);
      line.setAttribute('y1', lr ? pos[a].y : pos[a].y + nodes.get(a).h / 2 - 2);
      line.setAttribute('x2', lr ? pos[b].x - nodes.get(b).w / 2 - 2 : pos[b].x);
      line.setAttribute('y2', lr ? pos[b].y : pos[b].y - nodes.get(b).h / 2 + 2);
      line.setAttribute('stroke', 'currentColor');
      line.setAttribute('stroke-width', '1.5');
      line.setAttribute('marker-end', markerEnd);
      svg.appendChild(line);
    }

    for (const n of arr) {
      const p = pos[n.id];
      const g = svgEl('g');
      const rect = svgEl('rect');
      rect.setAttribute('x', p.x - n.w / 2);
      rect.setAttribute('y', p.y - n.h / 2);
      rect.setAttribute('width', n.w);
      rect.setAttribute('height', n.h);
      rect.setAttribute('rx', '7');
      rect.setAttribute('fill', 'var(--panel)');
      rect.setAttribute('stroke', 'var(--accent)');
      const text = svgEl('text');
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('font-size', '12');
      text.setAttribute('fill', 'currentColor');
      mermaid.drawLines(text, n.lines, p.x, p.y + 4 - (n.lines.length - 1) * mermaid.LABEL_LINE_HEIGHT / 2);
      g.append(rect, text);
      svg.appendChild(g);
    }
    return svg;
  }

  // The document lives in an inner scroller that is filled in by script, so
  // Chrome cannot restore its position on reload. Remember it per tab instead.
  function isReload() {
    try {
      const type = performance.getEntriesByType('navigation')[0]?.type;
      return type === 'reload' || type === 'back_forward';
    } catch {
      return false;
    }
  }

  // Saves `scroller`'s position under the current key and can put it back.
  // Late layout changes (images, diagrams) would clamp the position, so the
  // target is re-applied for a short while unless the user scrolls first.
  // The key is the file's base key plus the URL fragment, so back/forward
  // between in-page anchors returns to each entry's own position.
  function scrollKeeper(scroller) {
    let base = null;
    let key = null;
    let content = null;
    let restoring = false;
    let frame = 0;
    let traversing = false;
    let stop = () => {};

    try { history.scrollRestoration = 'manual'; } catch { /* unavailable */ }

    function save() {
      try { sessionStorage.setItem(key, String(scroller.scrollTop)); } catch { /* storage unavailable */ }
    }

    scroller.addEventListener('scroll', () => {
      if (!key || restoring || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (key) save();
      });
    });

    function savedScroll(storageKey) {
      try {
        const raw = sessionStorage.getItem(storageKey);
        if (raw !== null) return Number(raw) || 0;
      } catch { /* storage unavailable */ }
      return null;
    }

    function scrollToFragment() {
      if (!location.hash) return;
      try {
        document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
      } catch { /* malformed fragment */ }
    }

    function applyRestore(target) {
      stop();
      restoring = true;
      const apply = () => { if (Math.abs(scroller.scrollTop - target) > 1) scroller.scrollTop = target; };
      const observer = new ResizeObserver(apply);
      const interrupts = ['wheel', 'touchstart', 'keydown', 'mousedown'];
      const timer = setTimeout(() => stop(), 3000);
      stop = () => {
        clearTimeout(timer);
        observer.disconnect();
        for (const type of interrupts) scroller.removeEventListener(type, stop);
        restoring = false;
        stop = () => {};
      };
      for (const type of interrupts) scroller.addEventListener(type, stop, { passive: true });
      // When the content is itself the scroller its own box never resizes, so
      // watch its children too.
      observer.observe(content);
      for (const child of content.children) observer.observe(child);
      apply();
    }

    // The fragment jump scrolls before `hashchange`, so the old entry's
    // position has to be written now and saving paused until the key moves.
    window.navigation?.addEventListener('navigate', e => {
      if (!e.hashChange || !key) return;
      cancelAnimationFrame(frame);
      frame = 0;
      stop();
      save();
      key = null;
      traversing = e.navigationType === 'traverse';
    });

    window.addEventListener('hashchange', () => {
      if (!base) return;
      key = base + location.hash;
      if (!traversing) return save();
      traversing = false;
      const target = savedScroll(key);
      if (target !== null) applyRestore(target);
      else scrollToFragment();
    });

    // Start tracking `doc` (the scroller or its child) under `baseKey`; with
    // `restore`, jump to the position saved for the current entry first.
    function track(baseKey, doc, restore) {
      stop();
      base = baseKey;
      key = baseKey + location.hash;
      content = doc;
      const target = restore ? savedScroll(key) : null;
      if (target) applyRestore(target);
    }

    return { track };
  }

  // Arrow, Page, Space, Home, and End scroll the focused overflow box.
  // A reload leaves focus on the body, so the surface takes it. A pointer
  // click inside `from` (the viewer's sidebar) does too. A keyboard activation
  // (`pointer: false`) stays on that control so Enter can walk the tree.
  // `scroller` is `.reader` in the viewer and the article on a file page.
  // File pages omit `from`: their sidebar lives in another frame.
  function focusReadingSurface(scroller, { from, pointer = true } = {}) {
    if (!scroller || scroller.hidden) return;
    if (!scroller.getAttribute('aria-label') && !scroller.getAttribute('aria-labelledby')) {
      scroller.setAttribute('aria-label', 'Document');
    }
    const active = document.activeElement;
    const idle = !active || active === document.body || active === document.documentElement;
    const fromPane = !!(from && active && active.closest && active.closest(from));
    if (!idle && !fromPane) return;
    if (fromPane && !pointer) return;
    scroller.tabIndex = -1;
    scroller.focus({ preventScroll: true });
  }

  // Draggable divider after `sidebar` that sets `layout`'s --sidebar-width.
  // file:// pages reload on every navigation, so the width is stored.
  function sidebarResizer(layout, sidebar) {
    const KEY = 'mfv-sidebar-width';
    const MIN = 160;
    const handle = document.createElement('div');
    handle.className = 'mfv-resizer';
    handle.tabIndex = 0;
    handle.title = 'Drag to resize the sidebar (double-click to reset)';
    handle.setAttribute('role', 'separator');
    handle.setAttribute('aria-orientation', 'vertical');
    handle.setAttribute('aria-label', 'Resize sidebar');
    sidebar.after(handle);

    const width = () => Math.round(sidebar.getBoundingClientRect().width);
    function set(px) {
      layout.style.setProperty('--sidebar-width', Math.round(Math.max(MIN, px)) + 'px');
      handle.setAttribute('aria-valuenow', String(width()));
    }
    function save() {
      try { localStorage.setItem(KEY, String(width())); } catch { /* storage unavailable */ }
    }

    try {
      const stored = Number(localStorage.getItem(KEY));
      if (stored) set(stored);
    } catch { /* storage unavailable: default width */ }

    handle.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault();
      handle.focus();
      // Capture keeps the drag going while the pointer is over an iframe.
      handle.setPointerCapture(e.pointerId);
      const startX = e.clientX;
      const startWidth = width();
      document.documentElement.classList.add('mfv-resizing');
      const move = ev => set(startWidth + ev.clientX - startX);
      const end = () => {
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', end);
        handle.removeEventListener('pointercancel', end);
        document.documentElement.classList.remove('mfv-resizing');
        save();
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', end);
      handle.addEventListener('pointercancel', end);
    });

    handle.addEventListener('keydown', e => {
      const step = e.shiftKey ? 64 : 16;
      if (e.key === 'ArrowLeft') set(width() - step);
      else if (e.key === 'ArrowRight') set(width() + step);
      else return;
      e.preventDefault();
      save();
    });

    handle.addEventListener('dblclick', () => {
      layout.style.removeProperty('--sidebar-width');
      handle.setAttribute('aria-valuenow', String(width()));
      try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
    });

    handle.setAttribute('aria-valuenow', String(width()));
  }

  return { makeToc, renderMermaid, renderSyntaxHighlight, isReload, scrollKeeper, focusReadingSurface, sidebarResizer };
})();
