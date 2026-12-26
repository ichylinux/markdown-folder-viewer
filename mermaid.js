// stateDiagram / stateDiagram-v2 subset. Lexing, parsing, layout, and SVG
// live here so render.js can keep the flowchart renderer unchanged.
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

  function arrowMarker(svg) {
    const defs = svgEl('defs');
    const marker = svgEl('marker');
    const markerId = 'mermaid-state-arrow-' + (++markerSeq);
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
    const marker = arrowMarker(svg);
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

  return { reset, renderStateDiagram, wrapLabel, linesWidth, drawLines, LABEL_LINE_HEIGHT };
})();
