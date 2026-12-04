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
    for (const node of article.querySelectorAll('[data-mermaid="1"]')) {
      const src = node.textContent;
      const svg = renderFlowchart(src) || renderStateDiagram(src);
      if (!svg) continue; // leave the source visible when unsupported
      const box = document.createElement('div');
      box.className = 'mermaid-box';
      box.appendChild(svg);
      node.replaceWith(box);
    }
  }

  function renderFlowchart(src) {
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
    const w = lr ? Math.max(680, arr.length * 170) : Math.max(420, arr.reduce((m, n) => Math.max(m, n.label.length * 8 + 60), 0));
    const h = lr ? Math.max(160, arr.reduce((m, n) => Math.max(m, n.label.length * 8 + 60), 0)) : arr.length * 90 + 30;

    const svg = svgEl('svg');
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    // Natural size; CSS max-width shrinks it in narrow columns but never
    // blows a small chart up to the full column width.
    svg.setAttribute('width', w);
    svg.setAttribute('height', h);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Mermaid flowchart');

    const markerEnd = arrowMarker(svg);

    const pos = {};
    arr.forEach((n, i) => {
      pos[n.id] = lr
        ? { x: 30 + i * (w - 150) / Math.max(1, arr.length - 1), y: h / 2 }
        : { x: w / 2 - 55, y: 30 + i * 90 };
    });

    for (const [a, b] of edges) {
      if (!pos[a] || !pos[b]) continue;
      const line = svgEl('line');
      // LR: right edge to left edge; TD: bottom edge to top edge.
      line.setAttribute('x1', lr ? pos[a].x + 110 : pos[a].x + 55);
      line.setAttribute('y1', lr ? pos[a].y : pos[a].y + 18);
      line.setAttribute('x2', lr ? pos[b].x - 2 : pos[b].x + 55);
      line.setAttribute('y2', lr ? pos[b].y : pos[b].y - 18);
      line.setAttribute('stroke', 'currentColor');
      line.setAttribute('stroke-width', '1.5');
      line.setAttribute('marker-end', markerEnd);
      svg.appendChild(line);
    }

    for (const n of arr) {
      const p = pos[n.id];
      const g = svgEl('g');
      const rect = svgEl('rect');
      rect.setAttribute('x', p.x);
      rect.setAttribute('y', p.y - 20);
      rect.setAttribute('width', '110');
      rect.setAttribute('height', '40');
      rect.setAttribute('rx', '7');
      rect.setAttribute('fill', 'var(--panel)');
      rect.setAttribute('stroke', 'var(--accent)');
      const text = svgEl('text');
      text.setAttribute('x', p.x + 55);
      text.setAttribute('y', p.y + 4);
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('font-size', '12');
      text.setAttribute('fill', 'currentColor');
      text.textContent = n.label.slice(0, 24);
      g.append(rect, text);
      svg.appendChild(g);
    }
    return svg;
  }

  // Mermaid `stateDiagram` / `stateDiagram-v2` subset: states, `state "Label"
  // as id`, `id : Label`, a `direction`, and `-->` transitions including the
  // `[*]` start and end markers. Anything else keeps the source visible, as
  // with unsupported flowcharts.
  function renderStateDiagram(src) {
    const lines = src.split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('%%'));
    if (!lines.length || !/^stateDiagram(-v2)?$/i.test(lines[0])) return null;

    const states = new Map();
    const edges = [];
    let direction = 'TD';
    const declare = (id, label) => {
      const state = states.get(id) || { id, label: id };
      if (label) state.label = label;
      states.set(id, state);
    };

    for (const line of lines.slice(1)) {
      let m;
      if ((m = line.match(/^direction\s+(TD|TB|BT|LR|RL)$/i))) direction = m[1].toUpperCase();
      else if ((m = line.match(/^state\s+"([^"]*)"\s+as\s+([\w-]+)$/i))) declare(m[2], m[1]);
      else if ((m = line.match(/^state\s+([\w-]+)$/i))) declare(m[1]);
      else if ((m = line.match(/^([\w-]+)\s*:\s*(.+)$/))) declare(m[1], m[2].trim());
      else if ((m = line.match(/^(\[\*\]|[\w-]+)\s*-->\s*(\[\*\]|[\w-]+)$/))) {
        if (m[1] !== '[*]') declare(m[1]);
        if (m[2] !== '[*]') declare(m[2]);
        edges.push([m[1], m[2]]);
      } else return null;
    }
    if (!states.size) return null;

    // Lay states out in rows: the longest path from a state with no incoming
    // transition. `[*]` edges are markers beside a state, not extra rows.
    const ids = [...states.keys()];
    const layer = new Map();
    const preds = new Map(ids.map(id => [id, 0]));
    const outs = new Map(ids.map(id => [id, []]));
    for (const [a, b] of edges) {
      if (a === '[*]' || b === '[*]') continue;
      preds.set(b, preds.get(b) + 1);
      outs.get(a).push(b);
    }
    const queue = ids.filter(id => preds.get(id) === 0);
    for (const id of queue) layer.set(id, 0);
    for (let i = 0; i < queue.length; i++) {
      const id = queue[i];
      for (const next of outs.get(id)) {
        if (layer.get(id) + 1 > (layer.get(next) ?? 0)) layer.set(next, layer.get(id) + 1);
        preds.set(next, preds.get(next) - 1);
        if (preds.get(next) === 0) queue.push(next);
      }
    }
    // States left in a cycle go after any predecessor that could be placed.
    for (const id of ids) {
      if (layer.has(id)) continue;
      let at = 0;
      for (const [a, b] of edges) if (b === id && layer.has(a)) at = Math.max(at, layer.get(a) + 1);
      layer.set(id, at);
    }

    const rows = [];
    for (const id of ids) (rows[layer.get(id)] ||= []).push(id);

    const vertical = direction !== 'LR' && direction !== 'RL';
    const reverse = direction === 'BT' || direction === 'RL';
    const nodeH = 36;
    const labelWidth = label => Math.max(90, Math.min(210, label.length * 7.2 + 26));
    const maxWidth = Math.max(...ids.map(id => labelWidth(states.get(id).label)));
    const cell = maxWidth + 110;
    // Boxes are wider than they are tall, so a left-to-right flow needs a
    // wider step between layers than a top-down one.
    const step = vertical ? 96 : maxWidth + 60;
    // `along` runs with the flow, `cross` across it. Final x/y come later.
    const shapes = [];
    const startDots = new Map();
    const endDots = new Map();
    rows.forEach((row, li) => row.forEach((id, i) => {
      const state = states.get(id);
      const w = labelWidth(state.label);
      const along = 20 + li * step;
      const cross = (i - (row.length - 1) / 2) * cell;
      const halfAlong = (vertical ? nodeH : w) / 2;
      const halfCross = (vertical ? w : nodeH) / 2;
      const box = { kind: 'state', state, along, cross, halfAlong, halfCross };
      shapes.push(box);
      if (edges.some(([a, b]) => a === '[*]' && b === id)) {
        const dot = { kind: 'start', state, along, cross: cross - halfCross - 26, halfAlong: 7, halfCross: 7 };
        shapes.push(dot);
        startDots.set(id, dot);
      }
      if (edges.some(([a, b]) => a === id && b === '[*]')) {
        const dot = { kind: 'end', state, along, cross: cross + halfCross + 26, halfAlong: 8, halfCross: 8 };
        shapes.push(dot);
        endDots.set(id, dot);
      }
    }));

    let a0 = Infinity, a1 = -Infinity, c0 = Infinity, c1 = -Infinity;
    for (const s of shapes) {
      a0 = Math.min(a0, s.along - s.halfAlong);
      a1 = Math.max(a1, s.along + s.halfAlong);
      c0 = Math.min(c0, s.cross - s.halfCross);
      c1 = Math.max(c1, s.cross + s.halfCross);
    }
    const PAD = 18;
    const toXY = s => {
      const along = reverse ? a0 + a1 - s.along : s.along;
      const x = (vertical ? s.cross - c0 : along - a0) + PAD;
      const y = (vertical ? along - a0 : s.cross - c0) + PAD;
      return { x, y, hw: vertical ? s.halfCross : s.halfAlong, hh: vertical ? s.halfAlong : s.halfCross };
    };

    const width = Math.round((vertical ? c1 - c0 : a1 - a0) + PAD * 2);
    const height = Math.round((vertical ? a1 - a0 : c1 - c0) + PAD * 2);
    const svg = svgEl('svg');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('width', width);
    svg.setAttribute('height', height);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Mermaid state diagram');
    const markerEnd = arrowMarker(svg);

    const geo = new Map(shapes.map(s => [s, toXY(s)]));
    const stateShapes = new Map(shapes.filter(s => s.kind === 'state').map(s => [s.state.id, s]));
    // The point on `from`'s rectangle border along the line towards `to`.
    const borderPoint = (from, to) => {
      const dx = to.x - from.x, dy = to.y - from.y;
      if (!dx && !dy) return null;
      const t = Math.min(dx ? from.hw / Math.abs(dx) : Infinity, dy ? from.hh / Math.abs(dy) : Infinity);
      return { x: from.x + dx * t, y: from.y + dy * t };
    };
    for (const [a, b] of edges) {
      const from = geo.get(a === '[*]' ? startDots.get(b) : stateShapes.get(a));
      const to = geo.get(b === '[*]' ? endDots.get(a) : stateShapes.get(b));
      if (!from || !to) continue;
      const p1 = borderPoint(from, to), p2 = borderPoint(to, from);
      if (!p1 || !p2) continue;
      const line = svgEl('line');
      line.setAttribute('x1', p1.x);
      line.setAttribute('y1', p1.y);
      line.setAttribute('x2', p2.x);
      line.setAttribute('y2', p2.y);
      line.setAttribute('stroke', 'currentColor');
      line.setAttribute('stroke-width', '1.5');
      line.setAttribute('marker-end', markerEnd);
      svg.appendChild(line);
    }

    for (const s of shapes) {
      const p = geo.get(s);
      if (s.kind === 'state') {
        const g = svgEl('g');
        const rect = svgEl('rect');
        rect.setAttribute('x', p.x - p.hw);
        rect.setAttribute('y', p.y - p.hh);
        rect.setAttribute('width', p.hw * 2);
        rect.setAttribute('height', p.hh * 2);
        rect.setAttribute('rx', '7');
        rect.setAttribute('fill', 'var(--panel)');
        rect.setAttribute('stroke', 'var(--accent)');
        const text = svgEl('text');
        text.setAttribute('x', p.x);
        text.setAttribute('y', p.y + 4);
        text.setAttribute('text-anchor', 'middle');
        text.setAttribute('font-size', '12');
        text.setAttribute('fill', 'currentColor');
        text.textContent = s.state.label.slice(0, 30);
        g.append(rect, text);
        svg.appendChild(g);
      } else {
        const r = s.halfAlong;
        const circle = svgEl('circle');
        circle.setAttribute('cx', p.x);
        circle.setAttribute('cy', p.y);
        circle.setAttribute('r', r);
        if (s.kind === 'start') {
          circle.setAttribute('fill', 'currentColor');
        } else {
          circle.setAttribute('fill', 'var(--bg)');
          circle.setAttribute('stroke', 'currentColor');
          const inner = svgEl('circle');
          inner.setAttribute('cx', p.x);
          inner.setAttribute('cy', p.y);
          inner.setAttribute('r', 4);
          inner.setAttribute('fill', 'currentColor');
          svg.append(circle, inner);
          continue;
        }
        svg.appendChild(circle);
      }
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

  return { makeToc, renderMermaid, isReload, scrollKeeper, focusReadingSurface, sidebarResizer };
})();
