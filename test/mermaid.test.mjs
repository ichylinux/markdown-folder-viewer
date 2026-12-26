// mermaid.js is a browser script. A stub document is enough to build the SVG
// tree and assert on attributes; glyph bounds are checked in the browser.
import test from 'node:test';
import assert from 'node:assert/strict';

function el(tag) {
  return {
    tag,
    attrs: {},
    children: [],
    textContent: '',
    setAttribute(name, value) { this.attrs[name] = String(value); },
    getAttribute(name) { return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null; },
    appendChild(child) { this.children.push(child); return child; },
    append(...kids) { this.children.push(...kids); },
    querySelectorAll(sel) {
      const match = /^([a-z][\w-]*)(?:\[([^\]]+)\])?$/i.exec(sel);
      if (!match) throw new Error('unsupported selector ' + sel);
      const out = [];
      const walk = (node) => {
        for (const child of node.children) {
          if (child.tag === match[1] && (!match[2] || child.getAttribute(match[2]) != null)) out.push(child);
          walk(child);
        }
      };
      walk(this);
      return out;
    },
  };
}

globalThis.window = {};
globalThis.document = { createElementNS: (_ns, tag) => el(tag) };
await import('../mermaid.js');
const { renderStateDiagram } = globalThis.window.MfvMermaid;

function texts(svg) {
  return svg.querySelectorAll('text').map(node => node.textContent);
}

function edgeCount(svg) {
  return svg.querySelectorAll('line[marker-end]').length + svg.querySelectorAll('path[marker-end]').length;
}

function textWidth(label) {
  let width = 0;
  for (const ch of label) width += ch.codePointAt(0) > 0xff ? 14 : 7;
  return width + 8;
}

function assertLabelInside(svg, label) {
  const text = svg.querySelectorAll('text').find(node => node.textContent === label);
  assert.ok(text, label);
  const x = Number(text.getAttribute('x'));
  const y = Number(text.getAttribute('y'));
  const view = svg.getAttribute('viewBox').split(/\s+/).map(Number);
  const width = textWidth(label);
  const left = text.getAttribute('text-anchor') === 'start' ? x : x - width / 2;
  assert.ok(left >= view[0] - 0.01, `left ${left}`);
  assert.ok(left + width <= view[0] + view[2] + 0.01, `right ${left + width} view ${view[2]}`);
  assert.ok(y - 8 >= view[1] - 0.01, `top ${y - 8}`);
  assert.ok(y + 8 <= view[1] + view[3] + 0.01, `bottom ${y + 8} view ${view[3]}`);
}

test('unsupported state syntax returns the line that stopped the parse', () => {
  assert.deepEqual(renderStateDiagram('stateDiagram-v2\n[*] --> A\nnote right of A'), { line: 3 });
  assert.deepEqual(renderStateDiagram('stateDiagram-v2\nclassDef bad fill:red\n[*] --> A'), { line: 2 });
  assert.deepEqual(renderStateDiagram('stateDiagram-v2\nstate Both {\n  --\n}\n'), { line: 3 });
  assert.deepEqual(renderStateDiagram('stateDiagram-v2\nA --> [*] --> B'), { line: 2 });
});

test('comments, blank lines, and CRLF still render', () => {
  const src = 'stateDiagram-v2\r\n\r\n%% a comment\r\n\r\nA --> B: ok\r\n';
  const result = renderStateDiagram(src);
  assert.ok(result.svg);
  assert.equal(result.line, undefined);
  assert.ok(texts(result.svg).includes('ok'));
  assert.equal(edgeCount(result.svg), 1);
});

test('a transition without spaces around the arrow keeps its label', () => {
  const result = renderStateDiagram('stateDiagram-v2\nA-->B:x');
  assert.ok(result.svg);
  assert.ok(texts(result.svg).includes('x'));
});

test('a transition label may contain quotes', () => {
  const result = renderStateDiagram('stateDiagram-v2\nA --> B: say "hi"');
  assert.ok(result.svg);
  assert.ok(texts(result.svg).includes('say "hi"'));
});

test('an empty quoted state label still renders', () => {
  const result = renderStateDiagram('stateDiagram-v2\nstate "" as a\na --> b');
  assert.ok(result.svg);
  assert.equal(result.svg.querySelectorAll('rect').length, 2);
});

test('three nested composite states render', () => {
  const src = [
    'stateDiagram-v2',
    'state L1 {',
    '  state L2 {',
    '    state L3 {',
    '      A --> B: go',
    '    }',
    '  }',
    '}',
  ].join('\n');
  const result = renderStateDiagram(src);
  assert.ok(result.svg);
  assert.equal(result.svg.querySelectorAll('rect').length, 5);
  for (const label of ['L1', 'L2', 'L3', 'A', 'B', 'go']) {
    assert.ok(texts(result.svg).includes(label), label);
  }
});

function labelLines(text) {
  return text.children.length ? text.children.map(span => span.textContent) : [text.textContent];
}

test('state labels are shown in full, wrapped inside a box of bounded width', () => {
  const reported = 'セッショントーク（PdM が ASK を書く）';
  for (const label of ['状態名です', reported, '遷移'.repeat(15), '遷移'.repeat(30), 'x'.repeat(80), 'waiting for the reviewer to approve it']) {
    for (const body of ['', ' {\n  B --> C\n}']) {
      const { svg } = renderStateDiagram(`stateDiagram-v2\nstate "${label}" as A${body}`);
      const rect = svg.querySelectorAll('rect')[0];
      const text = svg.querySelectorAll('text').find(node => labelLines(node).join('') === label);
      assert.ok(text, label);
      const lines = labelLines(text);
      assert.equal(lines.length > 1, textWidth(label) > 190, label);
      for (const line of lines) {
        assert.ok(textWidth(line.trimEnd()) <= 190, line);
        assert.ok(Number(rect.getAttribute('width')) >= textWidth(line.trimEnd()), line);
      }
    }
  }
});

test('wrapped state labels break at words and keep brackets attached', () => {
  const linesOf = label => labelLines(renderStateDiagram(`stateDiagram-v2\nstate "${label}" as A`).svg.querySelectorAll('text')[0]);
  assert.deepEqual(linesOf('セッショントーク（PdM が ASK を書く）'), ['セッショントーク（PdM が ', 'ASK を書く）']);
  assert.deepEqual(linesOf('waiting for the reviewer to approve it'), ['waiting for the reviewer ', 'to approve it']);
  assert.deepEqual(linesOf('あ'.repeat(12) + '（い）'), ['あ'.repeat(12), '（い）']);
  assert.deepEqual(linesOf('あ'.repeat(13) + '。い'), ['あ'.repeat(12), 'あ。い']);
});

test('a self transition widens the gap before the next state', () => {
  const gap = src => {
    const rects = renderStateDiagram(src).svg.querySelectorAll('rect');
    const left = rects[0];
    const right = rects[1];
    return Number(right.getAttribute('x')) - (Number(left.getAttribute('x')) + Number(left.getAttribute('width')));
  };
  const plain = gap('stateDiagram-v2\nstate A\nstate B');
  const looped = gap('stateDiagram-v2\nA --> A: loop\nstate B');
  assert.ok(looped > plain);
  assert.ok(looped >= plain + 34);
});

test('a horizontal self transition shifts the next column by the loop tail', () => {
  const nextX = src => Number(renderStateDiagram(src).svg.querySelectorAll('rect')[1].getAttribute('x'));
  const label = 'loop';
  const plain = nextX('stateDiagram-v2\ndirection LR\nA --> B');
  const looped = nextX('stateDiagram-v2\ndirection LR\nA --> A: loop\nA --> B');
  assert.ok(looped >= plain + 34 + textWidth(label));
});

test('a self transition is drawn', () => {
  const plain = renderStateDiagram('stateDiagram-v2\nA --> A');
  assert.ok(plain.svg);
  assert.equal(plain.svg.querySelectorAll('line[marker-end]').length, 0);
  assert.equal(plain.svg.querySelectorAll('path[marker-end]').length, 1);
  const labeled = renderStateDiagram('stateDiagram-v2\nA --> A: loop');
  assert.ok(labeled.svg);
  assert.equal(edgeCount(labeled.svg), 1);
  assert.ok(texts(labeled.svg).includes('loop'));
  assertLabelInside(labeled.svg, 'loop');
});

function deep(n) {
  const lines = ['stateDiagram-v2'];
  for (let i = 0; i < n; i++) lines.push(`state S${i} {`);
  lines.push('A --> B');
  for (let i = 0; i < n; i++) lines.push('}');
  return lines.join('\n');
}

test('nesting at the depth cap still renders', () => {
  const result = renderStateDiagram(deep(32));
  assert.ok(result.svg);
  assert.equal(result.line, undefined);
});

test('nesting past the depth cap returns a line and does not throw', () => {
  for (const n of [33, 5000]) {
    const src = deep(n);
    let result;
    assert.doesNotThrow(() => { result = renderStateDiagram(src); });
    assert.equal(result.svg, undefined);
    assert.equal(result.line, 34);
  }
});

test('long transition labels sit inside the viewBox', () => {
  const ascii = 'label'.repeat(8);
  const wide = '遷移'.repeat(6);
  for (const label of ['a'.repeat(20), ascii, wide]) {
    const result = renderStateDiagram(`stateDiagram-v2\nA --> B: ${label}`);
    assert.ok(result.svg, label);
    assertLabelInside(result.svg, label);
  }
});

test('stateDiagram without v2 and every direction render', () => {
  const v1 = renderStateDiagram('stateDiagram\nA --> B: go');
  assert.ok(v1.svg);
  assert.ok(texts(v1.svg).includes('go'));
  for (const dir of ['TD', 'TB', 'BT', 'LR', 'RL']) {
    const result = renderStateDiagram(`stateDiagram-v2\ndirection ${dir}\nA --> B: go`);
    assert.ok(result.svg, dir);
    assert.equal(result.svg.querySelectorAll('rect').length, 2, dir);
    assert.equal(result.svg.querySelectorAll('line[marker-end]').length, 1, dir);
  }
});
