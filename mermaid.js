// stateDiagram / stateDiagram-v2 and flowchart / graph subsets: parsing,
// layout, and SVG.
window.MfvMermaid = (() => {
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const svgEl = name => document.createElementNS(SVG_NS, name);
  // A hostile file can nest `state { }` until the call stack overflows.
  // Stop at the same depth as the markdown renderer and fall back to source.
  const MAX_DEPTH = 32;
  let markerSeq = 0;

  function reset() {
    markerSeq = 0;
  }

  function lex(src) {
    const tokens = [];
    let i = 0;
    let line = 1;
    const push = (type, from, to, value) => tokens.push({ type, line, from, to, value });

    while (i < src.length) {
      const c = src[i];
      if (c === '\r') {
        const n = src[i + 1] === '\n' ? 2 : 1;
        push('NEWLINE', i, i + n);
        i += n;
        line++;
        continue;
      }
      if (c === '\n') {
        push('NEWLINE', i, i + 1);
        i++;
        line++;
        continue;
      }
      if (c === ' ' || c === '\t') {
        i++;
        continue;
      }
      if (c === '%' && src[i + 1] === '%') {
        while (i < src.length && src[i] !== '\n' && src[i] !== '\r') i++;
        continue;
      }
      if (src.startsWith('[*]', i)) {
        push('START', i, i + 3, '[*]');
        i += 3;
        continue;
      }
      if (c === '{') { push('LBRACE', i, i + 1); i++; continue; }
      if (c === '}') { push('RBRACE', i, i + 1); i++; continue; }
      if (c === ':') { push('COLON', i, i + 1); i++; continue; }
      if (c === '"') {
        const start = i;
        i++;
        let value = '';
        while (i < src.length && src[i] !== '"' && src[i] !== '\n' && src[i] !== '\r') value += src[i++];
        if (src[i] !== '"') {
          push('ERROR', start, i);
          continue;
        }
        i++;
        push('STRING', start, i, value);
        continue;
      }
      if (src.startsWith('-->', i)) {
        push('ARROW', i, i + 3);
        i += 3;
        continue;
      }
      if (src.startsWith('--', i)) {
        push('CONCURRENT', i, i + 2);
        i += 2;
        continue;
      }
      if (/[A-Za-z0-9_]/.test(c)) {
        const start = i;
        i++;
        while (i < src.length && /[A-Za-z0-9_]/.test(src[i])) i++;
        while (src[i] === '-' && /[A-Za-z0-9_]/.test(src[i + 1] || '')) {
          i++;
          while (i < src.length && /[A-Za-z0-9_]/.test(src[i])) i++;
        }
        push('ID', start, i, src.slice(start, i));
        continue;
      }
      push('ERROR', i, i + 1);
      i++;
    }
    return tokens;
  }

  function skipNl(p) {
    while (p.i < p.tokens.length && p.tokens[p.i].type === 'NEWLINE') p.i++;
  }

  function expectEnd(p) {
    if (p.i >= p.tokens.length) return null;
    const t = p.tokens[p.i];
    if (t.type === 'NEWLINE') {
      p.i++;
      return null;
    }
    const prev = p.tokens[p.i - 1];
    if (prev && t.line !== prev.line) return null;
    return { line: t.line };
  }

  function restOfLine(p, colon) {
    const line = colon.line;
    let end = colon.to;
    p.i++;
    while (p.i < p.tokens.length && p.tokens[p.i].line === line && p.tokens[p.i].type !== 'NEWLINE') {
      end = p.tokens[p.i].to;
      p.i++;
    }
    return p.src.slice(colon.to, end);
  }

  function declare(region, id, label) {
    let state = region.states.get(id);
    if (!state) {
      state = { id, label: label || id, child: null };
      region.states.set(id, state);
    } else if (label) state.label = label;
    return state;
  }

  function parseBlock(p, depth) {
    if (depth > MAX_DEPTH) {
      const t = p.tokens[p.i];
      return { line: t ? t.line : 1 };
    }
    const region = { direction: 'TD', states: new Map(), edges: [] };
    while (p.i < p.tokens.length) {
      skipNl(p);
      if (p.i >= p.tokens.length) break;
      if (p.tokens[p.i].type === 'RBRACE') break;
      const err = parseStatement(p, region, depth);
      if (err) return err;
    }
    return region;
  }

  function parseTransition(p, region) {
    const fromTok = p.tokens[p.i];
    const from = fromTok.type === 'START' ? '[*]' : fromTok.value;
    p.i++;
    const arrow = p.tokens[p.i];
    if (!arrow || arrow.type !== 'ARROW' || arrow.line !== fromTok.line) return { line: fromTok.line };
    p.i++;
    const toTok = p.tokens[p.i];
    if (!toTok || toTok.line !== fromTok.line || (toTok.type !== 'ID' && toTok.type !== 'START')) {
      return { line: fromTok.line };
    }
    const to = toTok.type === 'START' ? '[*]' : toTok.value;
    p.i++;
    let label = '';
    const colon = p.tokens[p.i];
    if (colon && colon.type === 'COLON' && colon.line === fromTok.line) {
      const after = p.tokens[p.i + 1];
      if (after && after.type === 'COLON' && after.line === colon.line) return { line: colon.line };
      label = restOfLine(p, colon).trim();
    }
    const err = expectEnd(p);
    if (err) return err;
    if (from !== '[*]') declare(region, from);
    if (to !== '[*]') declare(region, to);
    region.edges.push({ from, to, label });
    return null;
  }

  function parseDirection(p, region) {
    const kw = p.tokens[p.i];
    p.i++;
    const dir = p.tokens[p.i];
    if (!dir || dir.type !== 'ID' || dir.line !== kw.line) return { line: kw.line };
    const value = dir.value.toUpperCase();
    if (!/^(TD|TB|BT|LR|RL)$/.test(value)) return { line: kw.line };
    p.i++;
    const err = expectEnd(p);
    if (err) return err;
    region.direction = value;
    return null;
  }

  function parseStateDecl(p, region, depth) {
    const kw = p.tokens[p.i];
    p.i++;
    const next = p.tokens[p.i];
    if (!next || next.line !== kw.line) return { line: kw.line };
    let state;
    if (next.type === 'STRING') {
      const label = next.value;
      p.i++;
      const asTok = p.tokens[p.i];
      if (!asTok || asTok.type !== 'ID' || asTok.value.toLowerCase() !== 'as' || asTok.line !== kw.line) {
        return { line: kw.line };
      }
      p.i++;
      const idTok = p.tokens[p.i];
      if (!idTok || idTok.type !== 'ID' || idTok.line !== kw.line) return { line: kw.line };
      p.i++;
      state = declare(region, idTok.value, label);
    } else if (next.type === 'ID') {
      p.i++;
      state = declare(region, next.value);
    } else return { line: kw.line };

    const brace = p.tokens[p.i];
    if (brace && brace.type === 'LBRACE' && brace.line === kw.line) {
      if (state.child) return { line: kw.line };
      if (depth + 1 > MAX_DEPTH) return { line: kw.line };
      p.i++;
      const child = parseBlock(p, depth + 1);
      if (child.line) return child;
      skipNl(p);
      const close = p.tokens[p.i];
      if (!close || close.type !== 'RBRACE') return { line: kw.line };
      p.i++;
      state.child = child;
    }
    return expectEnd(p);
  }

  function parseDesc(p, region) {
    const idTok = p.tokens[p.i];
    p.i++;
    const colon = p.tokens[p.i];
    if (!colon || colon.type !== 'COLON' || colon.line !== idTok.line) return { line: idTok.line };
    const after = p.tokens[p.i + 1];
    if (after && after.type === 'COLON' && after.line === colon.line) return { line: colon.line };
    const label = restOfLine(p, colon).trim();
    if (!label) return { line: idTok.line };
    const err = expectEnd(p);
    if (err) return err;
    declare(region, idTok.value, label);
    return null;
  }

  function parseStatement(p, region, depth) {
    const t = p.tokens[p.i];
    if (t.type === 'ERROR' || t.type === 'CONCURRENT') return { line: t.line };
    const next = p.tokens[p.i + 1];
    const arrowNext = next && next.type === 'ARROW' && next.line === t.line;
    if (t.type === 'START' || (t.type === 'ID' && arrowNext)) return parseTransition(p, region);
    if (t.type === 'ID' && t.value.toLowerCase() === 'direction') return parseDirection(p, region);
    if (t.type === 'ID' && t.value.toLowerCase() === 'state') return parseStateDecl(p, region, depth);
    if (t.type === 'ID' && next && next.type === 'COLON' && next.line === t.line) return parseDesc(p, region);
    return { line: t.line };
  }

  function parse(src) {
    const tokens = lex(src);
    const p = { tokens, i: 0, src };
    skipNl(p);
    if (p.i >= tokens.length) return null;
    const head = tokens[p.i];
    if (head.type !== 'ID' || !/^statediagram(-v2)?$/i.test(head.value)) return null;
    p.i++;
    const headErr = expectEnd(p);
    if (headErr) return headErr;
    const region = parseBlock(p, 0);
    if (region.line) return region;
    skipNl(p);
    if (p.i < tokens.length) return { line: tokens[p.i].line };
    return { region };
  }

  // Overestimate of a 12px font so boxes and the viewBox contain the glyphs
  // (ASCII ~7px, other letters wider). Transition labels keep their full text.
  // State and flowchart node labels share this estimate and wrap onto further lines once the
  // estimate passes the box budget; they are never cut.
  const LABEL_BUDGET = 190;
  const LABEL_LINE_HEIGHT = 16;
  // Pieces a label may break between: a run of non-CJK text or one CJK
  // character, kept with its opening/closing punctuation and trailing spaces.
  const LABEL_PIECE = /[（「『【〔《〈［｛]*(?:[^\s\p{scx=Han}\p{scx=Hira}\p{scx=Kana}\u3000-\u303f\uff00-\uffef]+|[^])[）」』】〕》〉］｝、。，．：；！？・ー…]*\s*/gu;

  function textWidth(label) {
    let width = 0;
    for (const ch of label) width += ch.codePointAt(0) > 0xff ? 14 : 7;
    return width + 8;
  }

  // Joining the lines gives the label back: a space at a break stays at the
  // end of its line.
  function wrapLabel(label) {
    if (textWidth(label) <= LABEL_BUDGET) return [label];
    const lines = [];
    let line = '';
    const fits = text => textWidth(text.trimEnd()) <= LABEL_BUDGET;
    const add = piece => {
      if (line && !fits(line + piece)) {
        lines.push(line);
        line = '';
      }
      line += piece;
    };
    for (const piece of label.match(LABEL_PIECE)) {
      if (fits(piece)) add(piece);
      else for (const ch of piece) add(ch);
    }
    lines.push(line);
    return lines;
  }

  function linesWidth(lines) {
    return Math.max(...lines.map(line => textWidth(line.trimEnd())));
  }

  function stateWidth(lines) {
    return Math.max(90, linesWidth(lines) + 16);
  }

  // Fills `text` with the lines, the first one on `baseline`.
  function drawLines(text, lines, x, baseline) {
    text.setAttribute('x', x);
    text.setAttribute('y', baseline);
    if (lines.length === 1) {
      text.textContent = lines[0];
      return;
    }
    lines.forEach((line, i) => {
      const span = svgEl('tspan');
      span.setAttribute('x', x);
      span.setAttribute('y', baseline + i * LABEL_LINE_HEIGHT);
      span.textContent = line;
      text.appendChild(span);
    });
  }

  function textBounds(x, y, label, anchor) {
    const w = textWidth(label);
    const h = 16;
    const left = anchor === 'start' ? x : x - w / 2;
    return { x: left, y: y - h / 2, w, h };
  }

  function assignLayers(region) {
    const ids = [...region.states.keys()];
    const layer = new Map();
    const preds = new Map(ids.map(id => [id, 0]));
    const outs = new Map(ids.map(id => [id, []]));
    for (const edge of region.edges) {
      if (edge.from === '[*]' || edge.to === '[*]') continue;
      if (!preds.has(edge.to) || !outs.has(edge.from)) continue;
      preds.set(edge.to, preds.get(edge.to) + 1);
      outs.get(edge.from).push(edge.to);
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
    for (const id of ids) {
      if (layer.has(id)) continue;
      let at = 0;
      for (const edge of region.edges) {
        if (edge.to === id && layer.has(edge.from)) at = Math.max(at, layer.get(edge.from) + 1);
      }
      layer.set(id, at);
    }
    return layer;
  }

  function placeDots(state, vertical) {
    const cx = state.x + state.w / 2;
    const cy = state.y + state.h / 2;
    if (state.hasStart) {
      state.start = vertical
        ? { x: state.x - 26, y: cy, r: 7 }
        : { x: cx, y: state.y - 26, r: 7 };
    }
    if (state.hasEnd) {
      state.end = vertical
        ? { x: state.x + state.w + 26, y: cy, r: 8 }
        : { x: cx, y: state.y + state.h + 26, r: 8 };
    }
  }

  function normalize(region) {
    let minX = 0;
    let minY = 0;
    let maxX = 0;
    let maxY = 0;
    let any = false;
    const box = (x, y, w, h) => {
      if (!any) {
        minX = x;
        minY = y;
        maxX = x + w;
        maxY = y + h;
        any = true;
        return;
      }
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + w);
      maxY = Math.max(maxY, y + h);
    };
    for (const state of region.states.values()) {
      box(state.x, state.y, state.w, state.h);
      if (state.label) {
        const label = stateLabelBounds(state);
        box(label.x, label.y, label.w, label.h);
      }
      if (state.start) box(state.start.x - state.start.r, state.start.y - state.start.r, state.start.r * 2, state.start.r * 2);
      if (state.end) box(state.end.x - state.end.r, state.end.y - state.end.r, state.end.r * 2, state.end.r * 2);
    }
    for (const edge of region.edges) {
      const placed = placeEdge(region, edge, 0, 0);
      if (!placed) continue;
      if (placed.bounds) box(placed.bounds.x, placed.bounds.y, placed.bounds.w, placed.bounds.h);
      if (!edge.label) continue;
      const label = textBounds(placed.labelX, placed.labelY, edge.label, placed.anchor);
      box(label.x, label.y, label.w, label.h);
    }
    if (!any) {
      region.w = 0;
      region.h = 0;
      return;
    }
    for (const state of region.states.values()) {
      state.x -= minX;
      state.y -= minY;
      if (state.start) {
        state.start.x -= minX;
        state.start.y -= minY;
      }
      if (state.end) {
        state.end.x -= minX;
        state.end.y -= minY;
      }
    }
    region.w = maxX - minX;
    region.h = maxY - minY;
  }

  function layout(region, depth) {
    if (depth > MAX_DEPTH) return { line: 1 };
    for (const state of region.states.values()) {
      if (state.child && state.child.states.size === 0) state.child = null;
      if (state.child) {
        const err = layout(state.child, depth + 1);
        if (err) return err;
      }
      state.hasStart = region.edges.some(edge => edge.from === '[*]' && edge.to === state.id);
      state.hasEnd = region.edges.some(edge => edge.from === state.id && edge.to === '[*]');
      state.lines = wrapLabel(state.label);
      const extra = (state.lines.length - 1) * LABEL_LINE_HEIGHT;
      if (state.child) {
        state.w = Math.max(stateWidth(state.lines) + 28, state.child.w + 28);
        state.h = state.child.h + 36 + extra;
        state.childOx = (state.w - state.child.w) / 2;
        state.childOy = 24 + extra;
      } else {
        state.w = stateWidth(state.lines);
        state.h = 36 + extra;
      }
    }

    const vertical = region.direction !== 'LR' && region.direction !== 'RL';
    const reverse = region.direction === 'BT' || region.direction === 'RL';
    const layerOf = assignLayers(region);
    const ids = [...region.states.keys()];
    let maxLayer = 0;
    for (const id of ids) maxLayer = Math.max(maxLayer, layerOf.get(id));
    const rows = [];
    for (const id of ids) {
      const index = reverse ? maxLayer - layerOf.get(id) : layerOf.get(id);
      (rows[index] ||= []).push(region.states.get(id));
    }

    let main = 0;
    rows.forEach(row => {
      if (!row || !row.length) return;
      let cross = 0;
      let rowMain = 0;
      const items = row.map(state => {
        const before = state.hasStart ? 36 : 0;
        const tail = selfTail(region, state);
        const endPad = state.hasEnd ? 40 : 0;
        // Loops bulge to the right: the cross axis when vertical, the main
        // axis when horizontal. The end marker stays on the cross axis.
        const after = vertical ? Math.max(endPad, tail) : endPad;
        const mainSize = (vertical ? state.h : state.w) + (vertical ? 0 : tail);
        const crossSize = (vertical ? state.w : state.h) + before + after;
        rowMain = Math.max(rowMain, mainSize);
        const item = { state, before, mainSize, cross };
        cross += crossSize + 36;
        return item;
      });
      for (const item of items) {
        const mainPos = main + (rowMain - item.mainSize) / 2;
        const crossPos = item.cross + item.before;
        if (vertical) {
          item.state.x = crossPos;
          item.state.y = mainPos;
        } else {
          item.state.x = mainPos;
          item.state.y = crossPos;
        }
        placeDots(item.state, vertical);
      }
      main += rowMain + 56;
    });
    region.drawOrder = rows.filter(row => row && row.length).flat();
    normalize(region);
    return null;
  }

  function centerOf(state, ox, oy) {
    return {
      x: ox + state.x + state.w / 2,
      y: oy + state.y + state.h / 2,
      hw: state.w / 2,
      hh: state.h / 2,
    };
  }

  function dotOf(dot, ox, oy) {
    return { x: ox + dot.x, y: oy + dot.y, hw: dot.r, hh: dot.r };
  }

  function borderPoint(from, to) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    if (!dx && !dy) return null;
    const t = Math.min(dx ? from.hw / Math.abs(dx) : Infinity, dy ? from.hh / Math.abs(dy) : Infinity);
    return { x: from.x + dx * t, y: from.y + dy * t };
  }

  function selfTail(region, state) {
    let tail = 0;
    for (const edge of region.edges) {
      if (edge.from !== state.id || edge.to !== state.id) continue;
      tail = Math.max(tail, 34 + (edge.label ? textWidth(edge.label) : 0));
    }
    return tail;
  }

  // Baseline of the first label line, relative to the top of the state box.
  function firstBaseline(state) {
    if (state.child) return 16;
    return state.h / 2 + 4 - (state.lines.length - 1) * LABEL_LINE_HEIGHT / 2;
  }

  function stateLabelBounds(state) {
    const w = linesWidth(state.lines);
    const x = state.x + (state.w - w) / 2;
    return { x, y: state.y + firstBaseline(state) - 12, w, h: state.lines.length * LABEL_LINE_HEIGHT };
  }

  function selfLoop(state, ox, oy) {
    const right = ox + state.x + state.w;
    const top = oy + state.y;
    const y1 = top + state.h * 0.28;
    const y2 = top + state.h * 0.72;
    const bulge = 28;
    const outer = right + bulge;
    return {
      kind: 'path',
      d: `M${right},${y1} C${outer},${y1} ${outer},${y2} ${right},${y2}`,
      labelX: outer + 6,
      labelY: top + state.h / 2,
      anchor: 'start',
      bounds: { x: right, y: y1, w: bulge, h: y2 - y1 },
    };
  }

  function placeEdge(region, edge, ox, oy) {
    if (edge.from === edge.to && edge.from !== '[*]') {
      const state = region.states.get(edge.from);
      return state ? selfLoop(state, ox, oy) : null;
    }
    const from = endpoint(region, edge.from, edge.to, ox, oy, 'from');
    const to = endpoint(region, edge.to, edge.from, ox, oy, 'to');
    if (!from || !to) return null;
    const p1 = borderPoint(from, to);
    const p2 = borderPoint(to, from);
    if (!p1 || !p2) return null;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) || 1;
    return {
      kind: 'line',
      p1,
      p2,
      labelX: (p1.x + p2.x) / 2 + (-dy / len) * 10,
      labelY: (p1.y + p2.y) / 2 + (dx / len) * 10,
      anchor: 'middle',
    };
  }

  function endpoint(region, id, other, ox, oy, role) {
    if (id === '[*]') {
      const host = region.states.get(other);
      const dot = host && (role === 'from' ? host.start : host.end);
      return dot ? dotOf(dot, ox, oy) : null;
    }
    const state = region.states.get(id);
    return state ? centerOf(state, ox, oy) : null;
  }

  // Each diagram gets its own marker id, so several diagrams on one page do
  // not share (and overwrite) a single arrowhead definition.
  function arrowMarker(svg, kind) {
    const defs = svgEl('defs');
    const marker = svgEl('marker');
    const markerId = `mermaid-${kind}-arrow-${++markerSeq}`;
    marker.setAttribute('id', markerId);
    marker.setAttribute('markerWidth', '8');
    marker.setAttribute('markerHeight', '8');
    marker.setAttribute('refX', '7');
    marker.setAttribute('refY', '3');
    marker.setAttribute('orient', 'auto-start-reverse');
    const poly = svgEl('path');
    poly.setAttribute('d', 'M0,0 L0,6 L7,3 z');
    poly.setAttribute('fill', 'currentColor');
    marker.appendChild(poly);
    defs.appendChild(marker);
    svg.appendChild(defs);
    return `url(#${markerId})`;
  }

  function drawEdge(svg, placed, marker) {
    if (placed.kind === 'path') {
      const path = svgEl('path');
      path.setAttribute('d', placed.d);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', 'currentColor');
      path.setAttribute('stroke-width', '1.5');
      path.setAttribute('marker-end', marker);
      svg.appendChild(path);
      return;
    }
    const line = svgEl('line');
    line.setAttribute('x1', placed.p1.x);
    line.setAttribute('y1', placed.p1.y);
    line.setAttribute('x2', placed.p2.x);
    line.setAttribute('y2', placed.p2.y);
    line.setAttribute('stroke', 'currentColor');
    line.setAttribute('stroke-width', '1.5');
    line.setAttribute('marker-end', marker);
    svg.appendChild(line);
  }

  function drawRegion(svg, region, ox, oy, marker, labels, depth) {
    if (depth > MAX_DEPTH) return { line: 1 };
    for (const edge of region.edges) {
      const placed = placeEdge(region, edge, ox, oy);
      if (!placed) continue;
      drawEdge(svg, placed, marker);
      if (!edge.label) continue;
      const text = svgEl('text');
      text.setAttribute('x', placed.labelX);
      text.setAttribute('y', placed.labelY);
      text.setAttribute('text-anchor', placed.anchor);
      text.setAttribute('dominant-baseline', 'middle');
      text.setAttribute('font-size', '12');
      text.setAttribute('fill', 'currentColor');
      text.textContent = edge.label;
      labels.push(text);
    }

    for (const state of region.drawOrder) {
      const x = ox + state.x;
      const y = oy + state.y;
      const g = svgEl('g');
      const rect = svgEl('rect');
      rect.setAttribute('x', x);
      rect.setAttribute('y', y);
      rect.setAttribute('width', state.w);
      rect.setAttribute('height', state.h);
      rect.setAttribute('rx', '7');
      rect.setAttribute('fill', 'var(--panel)');
      rect.setAttribute('stroke', 'var(--accent)');
      const text = svgEl('text');
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('font-size', '12');
      text.setAttribute('fill', 'currentColor');
      drawLines(text, state.lines, x + state.w / 2, y + firstBaseline(state));
      g.append(rect, text);
      svg.appendChild(g);
      if (state.child) {
        const err = drawRegion(svg, state.child, x + state.childOx, y + state.childOy, marker, labels, depth + 1);
        if (err) return err;
      }
      if (state.start) {
        const circle = svgEl('circle');
        circle.setAttribute('cx', ox + state.start.x);
        circle.setAttribute('cy', oy + state.start.y);
        circle.setAttribute('r', state.start.r);
        circle.setAttribute('fill', 'currentColor');
        svg.appendChild(circle);
      }
      if (state.end) {
        const circle = svgEl('circle');
        circle.setAttribute('cx', ox + state.end.x);
        circle.setAttribute('cy', oy + state.end.y);
        circle.setAttribute('r', state.end.r);
        circle.setAttribute('fill', 'var(--bg)');
        circle.setAttribute('stroke', 'currentColor');
        const inner = svgEl('circle');
        inner.setAttribute('cx', ox + state.end.x);
        inner.setAttribute('cy', oy + state.end.y);
        inner.setAttribute('r', '4');
        inner.setAttribute('fill', 'currentColor');
        svg.append(circle, inner);
      }
    }
    return null;
  }

  function renderSvg(region) {
    const laid = layout(region, 0);
    if (laid) return laid;
    const pad = 18;
    const width = Math.ceil(region.w + pad * 2);
    const height = Math.ceil(region.h + pad * 2);
    const svg = svgEl('svg');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('width', width);
    svg.setAttribute('height', height);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Mermaid state diagram');
    const marker = arrowMarker(svg, 'state');
    const labels = [];
    const drawn = drawRegion(svg, region, pad, pad, marker, labels, 0);
    if (drawn) return drawn;
    for (const label of labels) svg.appendChild(label);
    return svg;
  }

  function renderStateDiagram(src) {
    const parsed = parse(src);
    if (!parsed) return null;
    if (parsed.line) return { line: parsed.line };
    if (parsed.region.states.size === 0) return null;
    const drawn = renderSvg(parsed.region);
    if (drawn.line) return { line: drawn.line };
    return { svg: drawn };
  }

  // ---- flowchart / graph ----

  // Same limit as Mermaid; `A & B --> C & D` multiplies edges, so a short
  // hostile line could otherwise ask for millions.
  const MAX_FLOW_EDGES = 500;
  const FLOW_KEYWORD = /^(?:subgraph|end|direction|style|linkStyle|classDef|class|click|accTitle|accDescr)(?![\w-])/;
  const FLOW_ID = /^[\p{L}\p{N}_]+(?:[-.][\p{L}\p{N}_]+)*/u;
  // [shape, opener, closer], longest opener first. The label may not contain
  // the closing bracket unless it is quoted.
  const FLOW_SHAPES = [
    ['double', '(((', ')))'],
    ['circle', '((', '))'],
    ['stadium', '([', '])'],
    ['subroutine', '[[', ']]'],
    ['cylinder', '[(', ')]'],
    ['rect', '[/', '/]'],
    ['rect', '[/', '\\]'],
    ['rect', '[\\', '\\]'],
    ['rect', '[\\', '/]'],
    ['hexagon', '{{', '}}'],
    ['round', '(', ')'],
    ['rect', '[', ']'],
    ['diamond', '{', '}'],
    ['rect', '>', ']'],
  ].map(([shape, open, close]) => {
    const quote = text => text.replace(/[^\w]/g, '\\$&');
    const stop = quote(close.includes(']') ? ']' : close[0]);
    return { shape, re: new RegExp(`^${quote(open)}(?:\\s*"([^"]*)"\\s*|([^${stop}]*?))${quote(close)}`) };
  });
  const FLOW_LINK = /^([<xo](?=[-=]))?(?:(--+[>xo](?=[\s|])|--+>|---+)|(==+[>xo]|===+)|(-\.+-[>xo]?))/;
  const FLOW_TEXT_LINK = /^([<xo](?=[-=]))?(?:--(?![->])(.+?)(--+[->xo])|==(?![=>])(.+?)(==+[=>xo])|-\.(?![.-])(.+?)(\.+-[>xo]?))/;

  function flowLabel(raw) {
    return raw.trim().replace(/^"([^]*)"$/, '$1').replace(/^`([^]*)`$/, '$1').trim();
  }

  function flowLines(label) {
    return label.split(/<br\s*\/?>|\\n/i).flatMap(part => wrapLabel(part.trim()));
  }

  // Lines outside the subset (subgraph, style, ...) are skipped.
  function parseFlowchart(src) {
    const lines = src.split(/\r\n?|\n/).map(line => line.trim()).filter(line => line && !line.startsWith('%%'));
    const head = lines.length && lines[0].match(/^(?:flowchart|graph)\s+(TD|TB|LR|RL|BT)\b/i);
    if (!head) return null;
    const nodes = new Map();
    const edges = [];

    for (const line of lines.slice(1)) {
      if (FLOW_KEYWORD.test(line)) continue;
      let rest = line;
      const eat = re => {
        const m = rest.match(re);
        if (m) rest = rest.slice(m[0].length);
        return m;
      };
      const readNode = () => {
        const m = eat(FLOW_ID);
        if (!m) return null;
        const id = m[0];
        if (!nodes.has(id)) nodes.set(id, { id, label: id, shape: 'rect' });
        eat(/^\s+(?=[[({])/);
        for (const { shape, re } of FLOW_SHAPES) {
          const body = eat(re);
          if (!body) continue;
          Object.assign(nodes.get(id), { shape, label: flowLabel(body[1] ?? body[2]) });
          break;
        }
        eat(/^:::[\w-]+/);
        return id;
      };
      const readGroup = () => {
        const ids = [];
        do {
          eat(/^\s+/);
          const id = readNode();
          if (!id) break;
          ids.push(id);
        } while (eat(/^\s*&/));
        eat(/^\s+/);
        return ids;
      };
      const readLink = () => {
        if (eat(/^~~~+/)) return { hidden: true, label: '' };
        let m = eat(FLOW_LINK);
        let body, label = '';
        if (m) {
          body = m[2] || m[3] || m[4];
          const piped = eat(/^\s*\|([^|]*)\|/);
          if (piped) label = flowLabel(piped[1]);
        } else {
          m = eat(FLOW_TEXT_LINK);
          if (!m) return null;
          body = m[3] || m[5] || m[7];
          label = flowLabel(m[2] || m[4] || m[6]);
        }
        return {
          label,
          start: Boolean(m[1]),
          end: /[>xo]$/.test(body),
          thick: body.includes('='),
          dotted: body.includes('.'),
        };
      };

      let from = readGroup();
      while (from.length) {
        if (eat(/^;\s*/)) {
          from = readGroup();
          continue;
        }
        const link = readLink();
        if (!link) break;
        const to = readGroup();
        if (edges.length + from.length * to.length > MAX_FLOW_EDGES) return null;
        for (const a of from) for (const b of to) edges.push({ ...link, from: a, to: b });
        from = to;
      }
    }
    return nodes.size ? { direction: head[1].toUpperCase(), nodes: [...nodes.values()], edges } : null;
  }

  function sizeFlowNode(node) {
    node.lines = flowLines(node.label);
    const tw = linesWidth(node.lines);
    const th = node.lines.length * LABEL_LINE_HEIGHT;
    node.w = Math.max(110, tw + 16);
    node.h = th + 24;
    if (node.shape === 'circle' || node.shape === 'double') {
      const ring = node.shape === 'double' ? 8 : 0;
      node.w = node.h = (node.label ? Math.max(40, Math.hypot(tw, th) + 8) : 20) + ring;
    } else if (node.shape === 'diamond') {
      // A tw x th box fits in a rhombus when tw/w + th/h <= 1.
      node.h = th * 2 + 24;
      node.w = Math.max(110, tw / (1 - th / node.h) + 8);
    } else if (node.shape === 'stadium' || node.shape === 'hexagon' || node.shape === 'subroutine') {
      node.w = Math.max(110, tw + 40);
    } else if (node.shape === 'cylinder') {
      node.h += 16;
    }
  }

  // Ranks nodes along the flow. Edges closing a cycle (found depth first in
  // source order, as Mermaid does) are laid out backwards.
  function rankFlow(nodes, edges) {
    const outs = new Map(nodes.map(node => [node, []]));
    for (const edge of edges) if (edge.a !== edge.b) outs.get(edge.a).push(edge);
    const state = new Map();
    const order = [];
    const visit = node => {
      state.set(node, 1);
      for (const edge of outs.get(node)) {
        if (state.get(edge.b) === 1) edge.back = true;
        else if (!state.has(edge.b)) visit(edge.b);
      }
      state.set(node, 2);
      order.unshift(node);
    };
    for (const node of nodes) if (!state.has(node)) visit(node);

    for (const node of nodes) Object.assign(node, { rank: 0, next: [], prev: [] });
    for (const edge of edges) {
      if (edge.a === edge.b) continue;
      const [top, bottom] = edge.back ? [edge.b, edge.a] : [edge.a, edge.b];
      top.next.push(bottom);
      bottom.prev.push(top);
    }
    for (const node of order) for (const next of node.next) next.rank = Math.max(next.rank, node.rank + 1);
    tightenFlow(nodes);
    // A node with more edges ahead than behind sits right before its nearest target.
    for (const node of order.reverse()) {
      if (node.next.length > node.prev.length) node.rank = Math.min(...node.next.map(next => next.rank)) - 1;
    }
  }

  // Longest paths leave a side branch at the start however far away it joins.
  // Grow a group of nodes one rank apart, moving the group by the smallest
  // slack to the next node until everything connected is in it.
  function tightenFlow(nodes) {
    const placed = new Set();
    for (const root of nodes) {
      if (placed.has(root)) continue;
      const group = new Set([root]);
      for (;;) {
        let slack = Infinity;
        let found = null;
        for (const node of group) {
          for (const next of node.next) {
            const free = next.rank - node.rank - 1;
            if (!group.has(next) && free < Math.abs(slack)) [slack, found] = [free, next];
          }
          for (const prev of node.prev) {
            const free = node.rank - prev.rank - 1;
            if (!group.has(prev) && free < Math.abs(slack)) [slack, found] = [-free, prev];
          }
        }
        if (!found) break;
        for (const node of group) node.rank += slack;
        group.add(found);
      }
      const first = Math.min(...[...group].map(node => node.rank));
      for (const node of group) {
        node.rank -= first;
        node.part = root;
        placed.add(node);
      }
    }
  }

  function flowCrossings(rows) {
    let count = 0;
    for (const row of rows) {
      const ends = row.flatMap(item => item.down.map(next => [item.at, next.at]));
      for (let i = 0; i < ends.length; i++) {
        for (let j = i + 1; j < ends.length; j++) {
          if ((ends[i][0] - ends[j][0]) * (ends[i][1] - ends[j][1]) < 0) count++;
        }
      }
    }
    return count;
  }

  const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;

  function orderFlow(rows) {
    const number = () => rows.forEach(row => row.forEach((item, i) => { item.at = i; }));
    number();
    let best = rows.map(row => [...row]);
    let least = flowCrossings(rows);
    for (let pass = 0; pass < 12 && least; pass++) {
      const down = pass % 2 === 0;
      for (const row of down ? rows : [...rows].reverse()) {
        for (const item of row) {
          const near = down ? item.up : item.down;
          item.key = near.length ? mean(near.map(other => other.at)) : item.at;
        }
        row.sort((a, b) => a.key - b.key);
        row.forEach((item, i) => { item.at = i; });
      }
      const count = flowCrossings(rows);
      if (count < least) {
        least = count;
        best = rows.map(row => [...row]);
      }
    }
    best.forEach((row, i) => { rows[i] = row; });
    number();
  }

  // Moves a row as close as possible to the wanted positions while keeping
  // its order and spacing (least squares, by pooling items that collide).
  function settleFlowRow(row, wanted, weights = row.map(() => 1)) {
    let offset = 0;
    const offsets = row.map((item, i) => {
      if (i) offset += (row[i - 1].cross + item.cross) / 2 + 24;
      return offset;
    });
    const pools = [];
    row.forEach((item, i) => {
      let pool = { sum: (wanted[i] - offsets[i]) * weights[i], weight: weights[i], count: 1 };
      while (pools.length && pools.at(-1).sum / pools.at(-1).weight > pool.sum / pool.weight) {
        const last = pools.pop();
        pool = { sum: last.sum + pool.sum, weight: last.weight + pool.weight, count: last.count + pool.count };
      }
      pools.push(pool);
    });
    let i = 0;
    for (const pool of pools) {
      for (let n = 0; n < pool.count; n++, i++) row[i].c = pool.sum / pool.weight + offsets[i];
    }
  }

  function settleFlow(rows) {
    for (const row of rows) settleFlowRow(row, row.map(() => 0));
    // Follow one side, then balance both, then straighten chains on the way
    // down, where items without a predecessor give way.
    for (let pass = 0; pass < 25; pass++) {
      const down = pass % 2 === 0;
      const last = pass === 24;
      for (const row of down ? rows : [...rows].reverse()) {
        settleFlowRow(row, row.map(item => {
          const side = down ? item.up : item.down;
          const near = (pass < 16 || last) && side.length ? side : [...item.up, ...item.down];
          return near.length ? mean(near.map(other => other.c)) : item.c;
        }), row.map(item => last && !item.up.length ? 0.01 : 1));
      }
    }
  }

  // Mirroring a connected part changes no crossings, so pick the side that
  // reads from the top left to the bottom right; a part that leans neither
  // way keeps its source order. Returns whether anything was mirrored.
  function leanFlow(rows, nodes) {
    const index = new Map(nodes.map((node, i) => [node, i]));
    const parts = new Map();
    for (const row of rows) {
      const own = new Map();
      for (const item of row) {
        if (!own.has(item.part)) own.set(item.part, []);
        own.get(item.part).push(item);
      }
      for (const [part, items] of own) {
        if (!parts.has(part)) parts.set(part, []);
        parts.get(part).push(items);
      }
    }
    const mirrored = new Set();
    for (const [part, own] of parts) {
      const center = items => mean(items.map(item => item.c));
      let lean = center(own.at(-1)) - center(own[0]);
      if (Math.abs(lean) < 1) {
        lean = 0;
        for (const items of own) {
          const known = items.filter(item => index.has(item));
          for (let i = 1; i < known.length; i++) lean += Math.sign(index.get(known[i]) - index.get(known[i - 1]));
        }
      }
      if (lean < 0) mirrored.add(part);
    }
    for (const row of rows) {
      const items = [...row];
      row.length = 0;
      while (items.length) {
        const { part } = items[0];
        const end = items.findIndex(item => item.part !== part);
        const run = items.splice(0, end === -1 ? items.length : end);
        row.push(...(mirrored.has(part) ? run.reverse() : run));
      }
    }
    return mirrored.size > 0;
  }

  // Positions are (m, c): m runs along the flow, c across it. Every rank is a
  // band of m; an edge crosses the bands it passes in a slot of its own, so
  // it never runs through a node or a label.
  function layoutFlow(nodes, edges, vertical) {
    rankFlow(nodes, edges);
    // With labels, the ranks between the nodes' ranks hold the labels.
    const labeled = edges.some(edge => edge.label && edge.a !== edge.b);
    const scale = labeled ? 2 : 1;
    const gap = labeled ? 26 : vertical ? 50 : 40;
    const rows = [];
    const place = (item, rank) => {
      (rows[rank] ||= []).push(Object.assign(item, { row: rank, up: [], down: [] }));
      return item;
    };
    for (const node of nodes) {
      node.main = vertical ? node.h : node.w;
      node.breadth = vertical ? node.w : node.h;
      const loops = edges.filter(edge => edge.a === node && edge.b === node);
      for (const edge of loops) {
        edge.lines = edge.label ? flowLines(edge.label) : [];
        edge.w = edge.label ? linesWidth(edge.lines) : 0;
        edge.h = edge.lines.length * LABEL_LINE_HEIGHT;
      }
      // Loops sit on the far side; padding both sides keeps the node centered.
      const tail = loops.length ? 30 + Math.max(...loops.map(edge => vertical ? edge.w : edge.h)) : 0;
      node.cross = node.breadth + tail * 2;
      place(node, node.rank * scale);
    }
    for (const edge of edges) {
      if (edge.a === edge.b) continue;
      const [top, bottom] = edge.back ? [edge.b, edge.a] : [edge.a, edge.b];
      const middle = Math.floor((top.row + bottom.row) / 2);
      edge.path = [top];
      for (let rank = top.row + 1; rank < bottom.row; rank++) {
        const slot = { main: 0, cross: 4, part: top.part };
        if (edge.label && rank === middle) {
          slot.lines = flowLines(edge.label);
          slot.w = linesWidth(slot.lines);
          slot.h = slot.lines.length * LABEL_LINE_HEIGHT + 4;
          slot.main = vertical ? slot.h : slot.w;
          slot.cross = vertical ? slot.w : slot.h;
          edge.slot = slot;
        }
        edge.path.push(place(slot, rank));
      }
      edge.path.push(bottom);
      for (let i = 1; i < edge.path.length; i++) {
        edge.path[i - 1].down.push(edge.path[i]);
        edge.path[i].up.push(edge.path[i - 1]);
      }
    }

    orderFlow(rows);
    // Unconnected parts sit side by side instead of interleaving.
    const partOrder = new Map();
    for (const node of nodes) if (!partOrder.has(node.part)) partOrder.set(node.part, partOrder.size);
    for (const row of rows) row.sort((x, y) => partOrder.get(x.part) - partOrder.get(y.part));
    settleFlow(rows);
    if (leanFlow(rows, nodes)) settleFlow(rows);

    let m = 0;
    const bands = rows.map(row => {
      const size = Math.max(...row.map(item => item.main));
      const band = { from: m, to: m + size };
      for (const item of row) item.m = m + size / 2;
      m += size + gap;
      return band;
    });
    const items = rows.flat();
    const left = Math.min(...items.map(item => item.c - item.cross / 2));
    for (const item of items) item.c -= left;
    return { bands, main: m - gap, cross: Math.max(...items.map(item => item.c + item.cross / 2)) };
  }

  // Distance along the flow from a node's center to its outline, `off` away
  // from the center line.
  function flowReach(node, off, vertical) {
    const half = node.main / 2;
    if (node.shape === 'circle' || node.shape === 'double') return Math.sqrt(half * half - off * off);
    if (node.shape === 'diamond') return half * (1 - Math.abs(off) / (node.breadth / 2));
    if (node.shape === 'stadium' && !vertical) {
      const r = node.h / 2;
      return half - r + Math.sqrt(r * r - off * off);
    }
    return half;
  }

  function flowEdgePath(edge, bands, vertical, at) {
    const top = edge.path[0];
    const bottom = edge.path.at(-1);
    const off = edge.offset;
    const points = [[top.m + flowReach(top, off, vertical), top.c + off]];
    let d = '';
    const line = (m, c) => {
      if (Math.abs(m - points.at(-1)[0]) > 0.01) points.push([m, c]);
    };
    line(bands[top.row].to, top.c + off);
    const segments = [];
    for (const item of edge.path.slice(1)) {
      const c = item === bottom ? item.c + off : item.c;
      segments.push({ straight: points.splice(0), curve: [bands[item.row].from, c] });
      points.push([bands[item.row].from, c]);
      line(item === bottom ? item.m - flowReach(item, off, vertical) : bands[item.row].to, c);
    }
    // One list of commands, walked backwards for an edge laid out backwards.
    const stops = [];
    for (const segment of segments) {
      for (const point of segment.straight) stops.push({ point });
      stops.at(-1).curved = true;
    }
    for (const point of points) stops.push({ point });
    if (edge.back) {
      stops.reverse();
      for (let i = 0; i < stops.length; i++) stops[i].curved = Boolean(stops[i + 1]?.curved);
    }
    stops.forEach(({ point }, i) => {
      if (!i) d = `M${at(...point)}`;
      else if (stops[i - 1].curved) {
        const prev = stops[i - 1].point;
        const mid = (prev[0] + point[0]) / 2;
        d += ` C${at(mid, prev[1])} ${at(mid, point[1])} ${at(...point)}`;
      } else d += ` L${at(...point)}`;
    });
    return d;
  }

  function drawFlowNode(node, x, y) {
    const g = svgEl('g');
    const { w, h } = node;
    const l = x - w / 2, r = x + w / 2, t = y - h / 2, b = y + h / 2;
    const add = (name, attrs) => {
      const shape = svgEl(name);
      for (const key of Object.keys(attrs)) shape.setAttribute(key, attrs[key]);
      shape.setAttribute('fill', 'var(--panel)');
      shape.setAttribute('stroke', 'var(--accent)');
      g.appendChild(shape);
    };
    let shift = 0;
    if (node.shape === 'circle' || node.shape === 'double') {
      add('circle', { cx: x, cy: y, r: w / 2 });
      if (node.shape === 'double') add('circle', { cx: x, cy: y, r: w / 2 - 4 });
    } else if (node.shape === 'diamond') {
      add('path', { d: `M${x},${t} L${r},${y} L${x},${b} L${l},${y} Z` });
    } else if (node.shape === 'hexagon') {
      add('path', { d: `M${l + 12},${t} L${r - 12},${t} L${r},${y} L${r - 12},${b} L${l + 12},${b} L${l},${y} Z` });
    } else if (node.shape === 'cylinder') {
      const rx = w / 2;
      add('path', { d: `M${l},${t + 7} A${rx},7 0 0 1 ${r},${t + 7} L${r},${b - 7} A${rx},7 0 0 1 ${l},${b - 7} Z M${l},${t + 7} A${rx},7 0 0 0 ${r},${t + 7}` });
      shift = 5;
    } else {
      const rx = { stadium: h / 2, round: 14, subroutine: 0 }[node.shape] ?? 7;
      add('rect', { x: l, y: t, width: w, height: h, rx });
      if (node.shape === 'subroutine') add('path', { d: `M${l + 8},${t} L${l + 8},${b} M${r - 8},${t} L${r - 8},${b}` });
    }
    if (node.label) g.appendChild(flowText(node.lines, x, y + shift));
    return g;
  }

  function flowText(lines, x, y) {
    const text = svgEl('text');
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('font-size', '12');
    text.setAttribute('fill', 'currentColor');
    drawLines(text, lines, x, y + 4 - (lines.length - 1) * LABEL_LINE_HEIGHT / 2);
    return text;
  }

  function renderFlowchart(src) {
    const chart = parseFlowchart(src);
    if (!chart) return null;
    const { nodes, edges, direction } = chart;
    const byId = new Map(nodes.map(node => [node.id, node]));
    const pairs = new Map();
    for (const node of nodes) sizeFlowNode(node);
    for (const edge of edges) {
      edge.a = byId.get(edge.from);
      edge.b = byId.get(edge.to);
      if (edge.hidden) continue;
      const key = [edge.from, edge.to].sort().join(' ');
      if (!pairs.has(key)) pairs.set(key, []);
      pairs.get(key).push(edge);
    }
    // Edges between the same two nodes run side by side.
    for (const pair of pairs.values()) {
      const room = Math.min(...pair.flatMap(edge => [edge.a, edge.b]).map(node => Math.min(node.w, node.h))) - 8;
      const step = Math.min(12, room / pair.length);
      pair.forEach((edge, i) => { edge.offset = (i - (pair.length - 1) / 2) * step; });
    }

    const vertical = direction !== 'LR' && direction !== 'RL';
    const reverse = direction === 'RL' || direction === 'BT';
    const laid = layoutFlow(nodes, edges, vertical);
    const pad = 18;
    const innerW = vertical ? laid.cross : laid.main;
    const innerH = vertical ? laid.main : laid.cross;
    // The stylesheet stretches a diagram narrower than 300px.
    const width = Math.ceil(Math.max(300, innerW + pad * 2));
    const height = Math.ceil(innerH + pad * 2);
    const left = (width - innerW) / 2;
    const xy = (m, c) => {
      const along = reverse ? laid.main - m : m;
      return vertical ? [left + c, pad + along] : [left + along, pad + c];
    };
    const at = (m, c) => xy(m, c).map(value => Math.round(value * 100) / 100).join(',');

    const svg = svgEl('svg');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    // Natural size; CSS max-width shrinks it in narrow columns but never
    // blows a small chart up to the full column width.
    svg.setAttribute('width', width);
    svg.setAttribute('height', height);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Mermaid flowchart');
    const marker = arrowMarker(svg, 'flow');

    const labels = [];
    for (const edge of edges) {
      if (edge.hidden) continue;
      let d;
      if (edge.a === edge.b) {
        const { m, c, main, breadth } = edge.a;
        const side = c + breadth / 2;
        const pull = main * 0.2;
        const inset = breadth * ({ diamond: 0.2, circle: 0.042, double: 0.042 }[edge.a.shape] ?? 0);
        d = `M${at(m - pull, side - inset)} C${at(m - pull, side + 26)} ${at(m + pull, side + 26)} ${at(m + pull, side - inset)}`;
        if (edge.label) {
          const [x, y] = xy(m, side + 24 + (vertical ? edge.w : edge.h) / 2);
          labels.push(flowText(edge.lines, x, y));
        }
      } else {
        d = flowEdgePath(edge, laid.bands, vertical, at);
      }
      const path = svgEl('path');
      path.setAttribute('d', d);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', 'currentColor');
      path.setAttribute('stroke-width', edge.thick ? '2.2' : '1.5');
      if (edge.dotted) path.setAttribute('stroke-dasharray', '4 4');
      if (edge.start) path.setAttribute('marker-start', marker);
      if (edge.end) path.setAttribute('marker-end', marker);
      svg.appendChild(path);
      if (edge.slot) {
        const { slot } = edge;
        const [x, y] = xy(slot.m, slot.c);
        const back = svgEl('rect');
        back.setAttribute('x', x - slot.w / 2);
        back.setAttribute('y', y - slot.h / 2);
        back.setAttribute('width', slot.w);
        back.setAttribute('height', slot.h);
        back.setAttribute('fill', 'var(--bg)');
        labels.push(back, flowText(slot.lines, x, y));
      }
    }
    for (const label of labels) svg.appendChild(label);
    for (const node of nodes) svg.appendChild(drawFlowNode(node, ...xy(node.m, node.c)));
    return svg;
  }

  return { reset, renderStateDiagram, renderFlowchart };
})();
