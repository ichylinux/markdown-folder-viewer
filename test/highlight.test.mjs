// code-highlight.js and syntax-highlight.js are browser IIFEs; run them under a
// minimal global window for unit checks. Full DOM wiring is in test/dom/highlight.html.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
globalThis.window = globalThis;

function loadScript(rel) {
  vm.runInContext(readFileSync(join(root, rel), 'utf8'), vm.createContext(globalThis));
}

loadScript('code-highlight.js');
loadScript('syntax-highlight.js');

const { highlight, isSupported } = globalThis.MfvCodeHighlight;
const { highlightCodeBlocks } = globalThis.MfvHighlight;

test('kotlin grammar highlights keywords', () => {
  const out = highlight('fun main() {\n  val x = 1\n}', 'kotlin');
  assert.match(out, /mfv-sh-keyword/);
  assert.match(out, /fun/);
});

test('xml highlighter does not hang on malformed markup', () => {
  const t0 = Date.now();
  const out = highlight('<foo @\nbar', 'xml');
  assert.ok(Date.now() - t0 < 500, 'xml highlight took too long');
  assert.match(out, /foo/);
});

test('unknown languages are not supported', () => {
  assert.equal(isSupported('mermaid'), false);
  assert.equal(isSupported('not-a-real-lang'), false);
  assert.equal(highlight('x', 'zzunknown'), null);
});

test('highlightCodeBlocks skips mermaid wrappers and plain fences', () => {
  class TokenList {
    constructor(items) { this._items = [...items]; }
    [Symbol.iterator]() { return this._items[Symbol.iterator](); }
    add(c) { this._items.push(c); }
    contains(c) { return this._items.includes(c); }
  }

  function codeEl(lang, text, parent) {
    const classes = lang ? [`language-${lang}`] : [];
    const el = {
      classList: new TokenList(classes),
      textContent: text,
      innerHTML: text,
      closest(sel) {
        if (sel === '[data-mermaid="1"]') return parent && parent.mermaid ? parent : null;
        return null;
      },
    };
    Object.defineProperty(el, 'className', {
      get() { return classes.join(' '); },
      set(v) {
        classes.length = 0;
        classes.push(...v.split(/\s+/).filter(Boolean));
        el.classList._items = classes;
      },
    });
    return el;
  }

  const nodes = [
    codeEl('kotlin', 'val x = 1', null),
    codeEl('', 'plain', null),
    codeEl('javascript', 'const a = 1', { mermaid: true }),
    codeEl('zzunknown', 'nope', null),
  ];
  const article = {
    querySelectorAll(sel) {
      if (sel === 'pre > code[class*="language-"]') return nodes.filter(n => [...n.classList].some(c => c.startsWith('language-')));
      return [];
    },
  };

  highlightCodeBlocks(article);
  assert.equal(nodes[1].innerHTML, 'plain');
  assert.equal(nodes[2].innerHTML, 'const a = 1');
  assert.equal(nodes[3].innerHTML, 'nope');
  assert.match(nodes[0].innerHTML, /mfv-sh-keyword/);
});

const LANGUAGES = [
  'bash', 'css', 'csharp', 'dockerfile', 'go', 'gradle', 'html', 'ini', 'java', 'javascript',
  'json', 'kotlin', 'markdown', 'python', 'rust', 'shell', 'sql', 'typescript', 'xml', 'yaml',
];

const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const textOf = (html) => unesc(html.replace(/<[^>]*>/g, ''));

// Text of every span of one kind, in order.
function spans(src, lang, kind) {
  const out = highlight(src, lang);
  assert.equal(textOf(out), src, `${lang} changed the source text`);
  const re = new RegExp(`<span class="mfv-sh-${kind}">([^<]*)</span>`, 'g');
  return [...out.matchAll(re)].map((m) => unesc(m[1]));
}

test('every language finishes and preserves the source on arbitrary input', () => {
  const atoms = [
    '-', '-1', '1', '.5', '1e', '0x', '"', "'", '`', '"""', "'''", '\\', '\n', ' ', '/', '//',
    '/*', '*/', '#', '--', ';', '<', '</', '>', '<!--', '-->', '<![CDATA[', ']]>', '<script>',
    '</script>', '<style>', '<a b="c">', '<?', '${', '{', '}', '[', ']', '(', ')', ':', '=', ',',
    '&', '!', '$', '@"', "$'", 'r#"', "'a", 'x', 'return', 'True', '日本', '😀',
  ];
  let seed = 1;
  const rand = (n) => {
    seed = (seed * 48271) % 2147483647;
    return seed % n;
  };
  const inputs = [...atoms];
  for (let n = 0; n < 1500; n++) {
    inputs.push(Array.from({ length: 1 + rand(14) }, () => atoms[rand(atoms.length)]).join(''));
  }
  for (const lang of LANGUAGES) {
    // The vm timeout turns a scanner that never advances into a failure, not a hang.
    globalThis.__probe = { inputs, lang };
    const outs = vm.runInThisContext(
      '__probe.inputs.map((src) => MfvCodeHighlight.highlight(src, __probe.lang))', { timeout: 10_000 },
    );
    outs.forEach((out, n) => assert.equal(textOf(out), inputs[n], `${lang}: ${JSON.stringify(inputs[n])}`));
  }
  delete globalThis.__probe;
});

test('repeated openers stay fast at the size limit', () => {
  for (const unit of ['/[', '<!', 'r#"', '`${', '"""', '<script>', "'", '/*', '-', '<a ']) {
    const src = unit.repeat(Math.floor(200_000 / unit.length));
    for (const lang of ['javascript', 'rust', 'kotlin', 'html', 'yaml', 'json', 'shell']) {
      const t0 = Date.now();
      highlight(src, lang);
      assert.ok(Date.now() - t0 < 5000, `${lang} slow on ${unit}`);
    }
  }
});

test('json negative numbers', () => {
  assert.deepEqual(spans('{"a": -1, "b": [-2.5e-3, -]}', 'json', 'number'), ['-1', '-2.5e-3']);
});

test('xml keeps tag order and treats text, scripts and CDATA as text', () => {
  assert.match(highlight('<a href="x"></a>', 'xml'), /^&lt;<span class="mfv-sh-tag">a<\/span>/);
  assert.deepEqual(spans("<a>Don't</a>\n<b>hi</b>", 'html', 'tag'), ['a', 'a', 'b', 'b']);
  assert.deepEqual(spans("<a>Don't</a>", 'html', 'string'), []);
  const script = '<script>if (a<b) x="1"</script><p>';
  assert.deepEqual(spans(script, 'html', 'tag'), ['script', 'script', 'p']);
  assert.deepEqual(spans(script, 'html', 'attr'), []);
  assert.deepEqual(spans('<x><![CDATA[<y z="1">]]></x>', 'xml', 'tag'), ['x', 'x']);
  assert.deepEqual(spans('<p>1 < 2</p>', 'html', 'tag'), ['p', 'p']);
  assert.deepEqual(spans('<a path="C:\\dir\\"><b>', 'xml', 'tag'), ['a', 'b']);
  // <style> is raw text in HTML but an ordinary element in Android resources.
  assert.deepEqual(spans('<style>a<b</style>', 'html', 'tag'), ['style', 'style']);
  assert.deepEqual(spans('<style><item>x</item></style>', 'xml', 'tag'), ['style', 'item', 'item', 'style']);
});

test('comments follow each language', () => {
  const comments = (src, lang) => spans(src, lang, 'comment');
  assert.deepEqual(comments('curl https://x.io/a | sh\nrm /tmp/*\nls # ok', 'bash'), ['# ok']);
  assert.deepEqual(comments('echo $# ${a#b} ${#a};# end', 'bash'), ['# end']);
  assert.deepEqual(comments("# don't cache\nRUN x", 'dockerfile'), ["# don't cache"]);
  assert.deepEqual(spans("# don't cache\nRUN x", 'dockerfile', 'keyword'), ['RUN']);
  assert.deepEqual(comments("-- it's\nSELECT 1 /* x */", 'sql'), ["-- it's", '/* x */']);
  assert.deepEqual(comments("; c's\nk=a;b", 'ini'), ["; c's"]);
  assert.deepEqual(comments('url: http://x/#frag # note', 'yaml'), ['# note']);
  assert.deepEqual(comments('x = 1 # a', 'python'), ['# a']);
});

test('strings follow each language', () => {
  const strings = (src, lang) => spans(src, lang, 'string');
  assert.deepEqual(strings("k: it's\nb: 'it''s'\nc: [\"x\", 'y']\n- !!str \"z\"", 'yaml'),
    ["'it''s'", '"x"', "'y'", '"z"']);
  assert.deepEqual(spans("k: it's\nb: true", 'yaml', 'keyword'), ['true']);
  assert.deepEqual(strings('{"a":"b"}', 'yaml'), ['"a"', '"b"']);
  assert.deepEqual(strings('[remote "origin"]\nk = "v"\nn = it\'s', 'ini'), ['"origin"', '"v"']);
  assert.deepEqual(strings("fn f<'a>(x: &'a str) { '\\n'; 'b'; r#\"a\"\\\"#; }", 'rust'),
    ["'\\n'", "'b'", 'r#"a"\\"#']);
  assert.deepEqual(strings('val s = """a "b" // c"""\nval t = "u"', 'kotlin'), ['"""a "b" // c"""', '"u"']);
  assert.deepEqual(strings('var p = @"C:\\dir\\"; var q = "r";', 'csharp'), ['@"C:\\dir\\"', '"r"']);
  assert.deepEqual(strings('return `http://a`; }', 'js'), ['`http://a`']);
  assert.deepEqual(strings("`a ${b ? `http://c` : '`'} d`; e", 'ts'), ["`a ${b ? `http://c` : '`'} d`"]);
  assert.deepEqual(strings('x := `C:\\`\ny := "z"', 'go'), ['`C:\\`', '"z"']);
  assert.deepEqual(strings("WHERE a LIKE 'x\\' AND b='it''s'", 'sql'), ["'x\\'", "'it''s'"]);
  assert.deepEqual(strings("IFS='\\' don\\'t $'a\\'b' \"c\"", 'bash'), ["'\\'", "$'a\\'b'", '"c"']);
  assert.deepEqual(strings('a = "open\nb = "c"', 'python'), ['"open', '"c"']);
});

test('javascript regex literals are told apart from division and JSX', () => {
  const src = 'const r = /["\'/]/g; let y = 1;\nfoo()';
  assert.deepEqual(spans(src, 'js', 'string'), ['/["\'/]/g']);
  assert.deepEqual(spans(src, 'js', 'keyword'), ['const', 'let']);
  assert.deepEqual(spans('a / b / c; (a) / 2 / d; i++ / 2 / e', 'js', 'string'), []);
  assert.deepEqual(spans('return /a"/.test(b)', 'js', 'string'), ['/a"/']);
  assert.deepEqual(spans('<b>x</b><i>y</i>', 'js', 'string'), []);
});

test('keywords match case where the language does', () => {
  const keywords = (src, lang) => spans(src, lang, 'keyword');
  assert.deepEqual(keywords('x = None or True', 'python'), ['None', 'or', 'True']);
  assert.deepEqual(keywords('function f(){ a instanceof B }', 'js'), ['function', 'instanceof']);
  assert.deepEqual(keywords('type A = B; class C implements D {}', 'ts'), ['type', 'class', 'implements']);
  assert.deepEqual(keywords('fun f(s: String): Object', 'kotlin'), ['fun']);
  assert.deepEqual(keywords('SELECT a from b', 'sql'), ['SELECT', 'from']);
});
