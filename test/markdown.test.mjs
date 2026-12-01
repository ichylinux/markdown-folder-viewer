// markdown.js is a browser script that publishes window.MiniMarkdown.
// The stub window lets it load under Node; sanitize() needs a real DOM and is
// therefore not covered here (it is exercised in the browser).
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = {};
await import('../markdown.js');
const { render } = globalThis.window.MiniMarkdown;

const html = src => render(src).html;

test('underscores in link targets are not turned into emphasis', () => {
  const out = html('see [doc](https://example.com/my_file_name_en.md)');
  assert.match(out, /<a href="https:\/\/example\.com\/my_file_name_en\.md">doc<\/a>/);
  assert.doesNotMatch(out, /<em>/);
});

test('asterisks in link targets are preserved', () => {
  const out = html('[x](https://e.com/a*b*c)');
  assert.match(out, /href="https:\/\/e\.com\/a\*b\*c"/);
  assert.doesNotMatch(out, /<em>/);
});

test('underscores inside inline code are preserved', () => {
  const out = html('run `my_var_name` now');
  assert.equal(out, '<p>run <code>my_var_name</code> now</p>');
});

test('underscores inside plain-text identifiers stay visible', () => {
  const src = '- 場所: app/controllers/shipments_controller.rb:23 / app/models/shipping_calendar.rb:72, 86, 246-262, 268';
  assert.equal(
    html(src),
    '<ul><li>場所: app/controllers/shipments_controller.rb:23 / app/models/shipping_calendar.rb:72, 86, 246-262, 268</li></ul>',
  );
  assert.equal(html('see my_file_name.txt'), '<p>see my_file_name.txt</p>');
});

test('underscore emphasis still applies outside identifiers', () => {
  assert.equal(html('this is _italic_ text'), '<p>this is <em>italic</em> text</p>');
  assert.equal(html('これは_強調_です'), '<p>これは<em>強調</em>です</p>');
  assert.equal(html('(see _this_)'), '<p>(see <em>this</em>)</p>');
});

test('emphasis inside link text still works', () => {
  const out = html('[**bold** text](https://e.com/a_b)');
  assert.match(out, /<a href="https:\/\/e\.com\/a_b"><strong>bold<\/strong> text<\/a>/);
});

test('code span inside link text is preserved', () => {
  const out = html('[see `a_b`](x.md)');
  assert.match(out, /<a href="x\.md">see <code>a_b<\/code><\/a>/);
});

test('html in the source is escaped, never emitted as markup', () => {
  const out = html('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>');
  assert.doesNotMatch(out, /<script/i);
  assert.doesNotMatch(out, /<img/i);
  assert.match(out, /&lt;script&gt;/);
});

test('single-line raw img with a folder-relative src is rendered', () => {
  const out = html('<img width="480px" alt="Diagram" src="../images/amdahls-law.svg">');
  assert.match(out, /<img src="\.\.\/images\/amdahls-law\.svg" alt="Diagram" width="480px">/);
});

test('single-line raw img with an unsafe src is escaped', () => {
  assert.doesNotMatch(html('<img alt="x" src="https://evil.example/p.png">'), /<img/i);
  assert.doesNotMatch(html('<img alt="x" src="/etc/passwd">'), /<img/i);
});

test('single-line raw img does not decode entity smuggling in src', () => {
  assert.doesNotMatch(html('<img alt="x" src="https&#58;//evil.example/p.png">'), /<img/i);
  assert.doesNotMatch(html('<img alt="x" src="&#47;/evil.example/x.png">'), /<img/i);
});

test('single-line raw img keeps empty alt for decorative images', () => {
  assert.match(html('<img alt="" src="a.png">'), /<img src="a\.png" alt="">/);
});

test('single-line raw img without alt emits empty alt', () => {
  assert.match(html('<img src="a.png">'), /<img src="a\.png" alt="">/);
});

test('raw img src may contain amp entities in query strings', () => {
  assert.match(
    html('<img alt="x" src="a.png?x=1&amp;y=2">'),
    /<img src="a\.png\?x=1&amp;y=2" alt="x">/,
  );
  assert.match(html('<img alt="i" src="img/a&amp;b.png">'), /<img src="img\/a&amp;b\.png" alt="i">/);
});

test('markdown image src keeps a literal ampersand (no double escaping)', () => {
  assert.match(html('![i](img/a&b.png)'), /<img alt="i" src="img\/a&amp;b\.png">/);
  assert.match(html('[l](img/a&b.md)'), /href="img\/a&amp;b\.md"/);
});

test('raw img line parsing scales roughly linearly', () => {
  const short = '<img ' + 'a'.repeat(2_000) + '>';
  const long = '<img ' + 'a'.repeat(20_000) + '>';
  for (let k = 0; k < 3; k++) render(short);
  const times = [];
  for (let k = 0; k < 3; k++) {
    const t0 = performance.now();
    render(long);
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  const longMs = times[1];
  assert.doesNotMatch(render(short).html, /<img/i);
  assert.doesNotMatch(render(long).html, /<img/i);
  assert.ok(longMs < 250, `long probe ${longMs.toFixed(1)}ms`);
});

test('script-capable url schemes are dropped at render time', () => {
  const out = html('[x](javascript:alert) and ![y](data:image/png;base64,AA)');
  assert.doesNotMatch(out, /href=/);
  assert.doesNotMatch(out, /src=/);
  assert.match(out, /<a>x<\/a>/);
});

test('control characters cannot smuggle a scheme past the check', () => {
  const out = html('[x](java\tscript:alert)');
  assert.doesNotMatch(out, /href="javascript:/i);
});

test('remote images render as links so opening a file makes no request', () => {
  const out = html('![logo](https://tracker.example/pixel.png)');
  assert.match(out, /<a href="https:\/\/tracker\.example\/pixel\.png">logo<\/a>/);
  assert.doesNotMatch(out, /<img/);
  assert.doesNotMatch(out, /src=/);
});

test('protocol-relative images are not loaded either', () => {
  const out = html('![logo](//tracker.example/pixel.png)');
  assert.doesNotMatch(out, /<img/);
  assert.match(out, /<a href="\/\/tracker\.example\/pixel\.png">logo<\/a>/);
});

test('images outside the folder are not loaded from disk', () => {
  const out = html('![a](/etc/passwd)');
  assert.doesNotMatch(out, /<img/);
  assert.doesNotMatch(out, /src=/);
});

test('folder-relative images keep their src', () => {
  assert.match(html('![a](img/x.png)'), /<img alt="a" src="img\/x\.png">/);
  assert.match(html('![a](../x.png)'), /src="\.\.\/x\.png"/);
});

test('links allow only relative, http(s), mailto and tel targets', () => {
  for (const url of ['javascript:x', 'JaVaScRiPt:x', 'data:text/html,x', 'file:///etc/passwd',
    'blob:https://e.example/x', 'vbscript:x', 'chrome://settings', 'chrome-extension://abc/viewer.html',
    'filesystem:https://e.example/x']) {
    assert.doesNotMatch(html(`[l](${url})`), /href=/, url);
  }
  assert.match(html('[m](mailto:a@b.example)'), /href="mailto:a@b\.example"/);
  assert.match(html('[t](tel:+123)'), /href="tel:\+123"/);
  assert.match(html('[h](https://e.example/x)'), /href="https:\/\/e\.example\/x"/);
  assert.match(html('[r](notes/a.md)'), /href="notes\/a\.md"/);
  assert.match(html('[p](//e.example/a)'), /href="\/\/e\.example\/a"/);
});

test('deeply nested details is capped instead of overflowing the stack', () => {
  const src = '<details>\n'.repeat(4000) + 'x\n' + '</details>\n'.repeat(4000);
  const out = render(src).html;
  assert.ok(out.includes('<pre>'), 'remaining nesting is shown as text');
  assert.ok(out.split('<details>').length - 1 <= 40, 'recursion stops at the depth cap');
});

test('deeply nested blockquotes is capped instead of overflowing the stack', () => {
  const out = render('>'.repeat(4000) + ' x').html;
  assert.ok(out.includes('<pre>'), 'remaining nesting is shown as text');
  assert.ok(out.split('<blockquote>').length - 1 <= 40, 'recursion stops at the depth cap');
});

test('normal relative and http links keep their href', () => {
  assert.match(html('[a](x.md)'), /href="x\.md"/);
  assert.match(html('[b](https://e.com/?a=1&b=2)'), /href="https:\/\/e\.com\/\?a=1&amp;b=2"/);
});

test('horizontal rule after a paragraph line is treated as a setext heading', () => {
  assert.equal(html('Title\n---'), '<h2 id="title">Title</h2>');
});

test('horizontal rule after a blank line is an <hr>', () => {
  assert.equal(html('text\n\n---'), '<p>text</p><hr>');
});

test('setext heading levels', () => {
  assert.equal(html('Big\n==='), '<h1 id="big">Big</h1>');
  assert.equal(html('Small\n---'), '<h2 id="small">Small</h2>');
});

test('table directly after a paragraph is not swallowed', () => {
  const out = html('intro\n| a | b |\n| --- | --- |\n| 1 | 2 |');
  assert.match(out, /<p>intro<\/p><table>/);
});

test('atx headings get unique ids and feed the table of contents', () => {
  const { html: out, headings } = render('# One\n\n# One\n\n## Two');
  assert.deepEqual(headings.map(h => h.id), ['one', 'one-1', 'two']);
  assert.match(out, /<h1 id="one">One<\/h1>/);
});

test('fenced code is escaped and keeps its language class', () => {
  const out = html('```js\nconst a = "<b>" ;\n```');
  assert.match(out, /<pre><code class="language-js">const a = &quot;&lt;b&gt;&quot; ;<\/code><\/pre>/);
});

test('mermaid fences are marked for the flowchart renderer', () => {
  const out = html('```mermaid\nflowchart TD\nA[Start] --> B[End]\n```');
  assert.match(out, /data-mermaid="1"/);
  assert.match(out, /A\[Start\] --&gt; B\[End\]/);
});

test('lists, quotes and ordered lists render', () => {
  assert.equal(html('- a\n- b'), '<ul><li>a</li><li>b</li></ul>');
  assert.equal(html('1. a\n2. b'), '<ol><li>a</li><li>b</li></ol>');
  assert.equal(html('> quoted'), '<blockquote><p>quoted</p></blockquote>');
});

test('ordered list items keep numbering across continuation lines and nested lists', () => {
  assert.equal(
    html('1. **a**\n   text\n   - x\n   - y\n   after\n2. b\n   more'),
    '<ol><li><strong>a</strong><br>text<ul><li>x</li><li>y</li></ul><p>after</p></li><li>b<br>more</li></ol>',
  );
});

test('ordered lists that do not start at 1 keep their start number', () => {
  assert.equal(html('### h\n3. c\n4. d'), '<h3 id="h">h</h3><ol start="3"><li>c</li><li>d</li></ol>');
});

test('blank lines between items make a loose list', () => {
  assert.equal(html('1. a\n\n2. b'), '<ol><li><p>a</p></li><li><p>b</p></li></ol>');
  assert.equal(html('- a\n\n  more\n- b'), '<ul><li><p>a</p><p>more</p></li><li><p>b</p></li></ul>');
});

test('paragraph line breaks use <br>', () => {
  assert.equal(html('line1\nline2'), '<p>line1<br>line2</p>');
});

test('windows and mac line endings are normalized', () => {
  assert.equal(html('# A\r\n\r\ntext\rtext'), '<h1 id="a">A</h1><p>text<br>text</p>');
});

test('details/summary blocks render as collapsible markup', () => {
  const out = html('<details>\n<summary>✅ v1 — <b>x</b></summary>\n\n- [x] item\n\n</details>');
  assert.equal(out, '<details><summary>✅ v1 — &lt;b&gt;x&lt;/b&gt;</summary><ul><li>[x] item</li></ul></details>');
});

test('details supports open attribute, nesting and fenced </details>', () => {
  const out = html('<details open>\n<summary>a</summary>\n<details>\n<summary>b</summary>\ntext\n</details>\n```\n</details>\n```\n</details>\n\nafter');
  assert.match(out, /^<details open><summary>a<\/summary><details><summary>b<\/summary><p>text<\/p><\/details><pre><code>&lt;\/details&gt;<\/code><\/pre><\/details><p>after<\/p>$/);
});

test('unclosed details does not swallow the render', () => {
  assert.equal(html('<details>\n<summary>s</summary>\nbody'), '<details><summary>s</summary><p>body</p></details>');
});

test('single-line HTML comments are not rendered', () => {
  assert.equal(html('<!-- generated-by: gsd-doc-writer -->\n# Title'), '<h1 id="title">Title</h1>');
});

test('multi-line HTML comments are not rendered', () => {
  assert.equal(html('<!--\nhidden\n-->\ntext'), '<p>text</p>');
});

test('HTML comment between paragraph lines does not leak', () => {
  const out = html('a\n<!-- c -->\nb');
  assert.doesNotMatch(out, /&lt;!--/);
});
