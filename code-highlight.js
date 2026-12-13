// Lightweight fenced-code highlighter (zero runtime npm). Post-sanitize only.
window.MfvCodeHighlight = (() => {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const ALIASES = {
    js: 'javascript',
    ts: 'typescript',
    sh: 'shell',
    html: 'xml',
    yml: 'yaml',
    kt: 'kotlin',
    cs: 'csharp',
  };

  const LANGS = new Set([
    'bash', 'css', 'csharp', 'dockerfile', 'go', 'gradle', 'ini', 'java', 'javascript',
    'json', 'kotlin', 'markdown', 'python', 'rust', 'shell', 'sql', 'typescript', 'xml', 'yaml',
  ]);

  // Keywords shared by the C-like languages; each language adds its own below.
  const CLANG = [
    'break', 'case', 'catch', 'class', 'const', 'continue', 'default', 'defer', 'do', 'else',
    'enum', 'export', 'extends', 'false', 'final', 'finally', 'fn', 'for', 'fun', 'func',
    'goto', 'if', 'impl', 'import', 'in', 'interface', 'is', 'let', 'match', 'new', 'null',
    'object', 'override', 'package', 'private', 'protected', 'public', 'return', 'sealed',
    'static', 'struct', 'super', 'switch', 'this', 'throw', 'true', 'try', 'typealias',
    'typeof', 'val', 'var', 'void', 'when', 'where', 'while', 'yield', 'async', 'await',
    'from', 'as', 'mut', 'pub', 'use', 'mod', 'trait', 'undefined',
    'namespace', 'using', 'bool', 'byte', 'double', 'float', 'int', 'long', 'short',
    'string', 'uint', 'ulong', 'ushort', 'dynamic', 'record', 'virtual', 'abstract', 'data',
  ];
  const JS = ['function', 'instanceof', 'delete', 'of', 'with', 'debugger'];

  const PY = new Set([
    'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del',
    'elif', 'else', 'except', 'False', 'finally', 'for', 'from', 'global', 'if', 'import',
    'in', 'is', 'lambda', 'None', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'True',
    'try', 'while', 'with', 'yield',
  ]);

  const SQL = new Set([
    'select', 'from', 'where', 'insert', 'into', 'values', 'update', 'set', 'delete', 'join',
    'left', 'right', 'inner', 'outer', 'on', 'group', 'by', 'order', 'having', 'limit',
    'offset', 'create', 'table', 'index', 'drop', 'alter', 'and', 'or', 'not', 'null', 'as',
    'distinct', 'union', 'all', 'case', 'when', 'then', 'else', 'end', 'primary', 'key',
  ]);

  const SHELL = new Set([
    'if', 'then', 'else', 'elif', 'fi', 'for', 'do', 'done', 'while', 'case', 'esac', 'in',
    'function', 'return', 'export', 'local', 'source', 'alias', 'true', 'false',
  ]);

  const DOCKER = new Set(['from', 'run', 'cmd', 'entrypoint', 'env', 'arg', 'expose', 'volume', 'user', 'workdir', 'copy', 'add', 'label', 'shell', 'healthcheck', 'onbuild', 'stopsignal']);

  // Strings on one line with backslash escapes: the common case.
  const PLAIN = { '"': {}, "'": {} };
  const SHELL_STRINGS = { '"': { multiline: true }, "'": { escape: false, multiline: true } };

  // Per-language lexical rules for scanCode. Each option names only what the language
  // really has: a comment or quote form applied to the wrong language recolours
  // everything after it.
  function clang(extraKeywords, rules) {
    return {
      keywords: new Set([...CLANG, ...extraKeywords]),
      line: '//',
      block: true,
      strings: PLAIN,
      ...rules,
    };
  }

  const RULES = {
    javascript: clang(JS, { template: true, regex: true }),
    typescript: clang([
      ...JS, 'type', 'implements', 'keyof', 'readonly', 'declare', 'satisfies', 'number',
      'boolean', 'any', 'unknown', 'never',
    ], { template: true, regex: true }),
    java: clang([
      'implements', 'instanceof', 'throws', 'synchronized', 'volatile', 'transient', 'native',
      'boolean', 'char', 'assert', 'permits',
    ], { triple: { quotes: '"', escape: true } }),
    kotlin: clang([
      'companion', 'internal', 'init', 'by', 'lateinit', 'inline', 'suspend', 'constructor',
      'operator', 'infix', 'open', 'vararg',
    ], { triple: { quotes: '"', escape: false } }),
    csharp: clang([
      'foreach', 'readonly', 'ref', 'out', 'params', 'char', 'decimal', 'sbyte', 'internal',
      'base', 'delegate', 'event', 'lock', 'nameof', 'operator', 'partial', 'sizeof',
    ], { triple: { quotes: '"', escape: false }, verbatim: true }),
    gradle: clang(['def', 'implements', 'instanceof', 'boolean'], {
      triple: { quotes: '"\'', escape: true },
    }),
    go: clang(['type', 'map', 'chan', 'range', 'select', 'go', 'nil', 'fallthrough', 'rune'], {
      strings: { ...PLAIN, '`': { escape: false, multiline: true } },
    }),
    rust: clang([
      'type', 'loop', 'ref', 'self', 'Self', 'crate', 'dyn', 'move', 'unsafe', 'extern',
    ], { strings: { '"': { multiline: true } }, rust: true }),
    python: {
      keywords: PY, line: '#', strings: PLAIN, triple: { quotes: '"\'', escape: true },
    },
    sql: {
      keywords: SQL,
      ignoreCase: true,
      line: '--',
      block: true,
      strings: {
        '"': { escape: false, multiline: true, doubled: true },
        "'": { escape: false, multiline: true, doubled: true },
      },
    },
    shell: {
      keywords: SHELL, line: '#', wordComment: true, bareEscape: true, ansiC: true, strings: SHELL_STRINGS,
    },
    dockerfile: {
      keywords: DOCKER, ignoreCase: true, line: '#', wordComment: true, bareEscape: true, strings: SHELL_STRINGS,
    },
  };
  RULES.bash = RULES.shell;

  const SPAN = {
    comment: 'mfv-sh-comment',
    string: 'mfv-sh-string',
    number: 'mfv-sh-number',
    keyword: 'mfv-sh-keyword',
    name: 'mfv-sh-name',
    meta: 'mfv-sh-meta',
    tag: 'mfv-sh-tag',
    attr: 'mfv-sh-attr',
  };

  function normalize(lang) {
    const l = (lang || '').toLowerCase();
    return ALIASES[l] || l;
  }

  function isSupported(lang) {
    return LANGS.has(normalize(lang));
  }

  function emit(out, text, kind) {
    if (!text) return;
    const cls = kind ? SPAN[kind] : '';
    out.push(cls ? { text, cls } : { text, cls: '' });
  }

  function flushPlain(buf, out) {
    if (buf.text) {
      emit(out, buf.text, buf.kind);
      buf.text = '';
      buf.kind = '';
    }
  }

  function isIdentStart(c) {
    return /[\p{L}_$]/u.test(c);
  }

  function isIdentPart(c) {
    return /[\p{L}\p{N}_$]/u.test(c);
  }

  function scanLineComment(src, i) {
    const start = i;
    while (i < src.length && src[i] !== '\n') i++;
    return { i, text: src.slice(start, i), kind: 'comment' };
  }

  function scanBlockComment(src, i) {
    const end = src.indexOf('*/', i + 2);
    const stop = end === -1 ? src.length : end + 2;
    return { i: stop, text: src.slice(i, stop), kind: 'comment' };
  }

  // escape: backslash escapes the next character.
  // multiline: the string may cross newlines; otherwise an unclosed one ends at the line.
  // doubled: a doubled quote is a literal quote, not the end.
  function scanString(src, i, { escape = true, multiline = false, doubled = false } = {}) {
    const start = i;
    const quote = src[i++];
    while (i < src.length) {
      const c = src[i];
      if (escape && c === '\\') { i += 2; continue; }
      if (c === '\n' && !multiline) break;
      if (c === quote) {
        if (doubled && src[i + 1] === quote) { i += 2; continue; }
        i++;
        break;
      }
      i++;
    }
    i = Math.min(i, src.length);
    return { i, text: src.slice(start, i), kind: 'string' };
  }

  function scanTripleString(src, i, escape) {
    const q = src.slice(i, i + 3);
    const start = i;
    i += 3;
    while (i < src.length && !src.startsWith(q, i)) {
      if (escape && src[i] === '\\') i += 2;
      else i++;
    }
    i = Math.min(i + 3, src.length);
    // Raw strings may end in quotes of their own: """say "hi"""" closes on the last three.
    if (!escape) while (src[i] === q[0]) i++;
    return { i, text: src.slice(start, i), kind: 'string' };
  }

  // JS template literal, including nested templates and strings inside ${...}.
  function scanTemplate(src, i) {
    const start = i++;
    const stack = ['`'];
    while (i < src.length && stack.length) {
      const c = src[i];
      if (c === '\\') { i += 2; continue; }
      if (stack[stack.length - 1] === '`') {
        if (c === '`') stack.pop();
        else if (c === '$' && src[i + 1] === '{') { stack.push('{'); i++; }
      } else if (c === '`' || c === '{') {
        stack.push(c);
      } else if (c === '}') {
        stack.pop();
      } else if (c === '"' || c === "'") {
        i = scanString(src, i).i;
        continue;
      }
      i++;
    }
    i = Math.min(i, src.length);
    return { i, text: src.slice(start, i), kind: 'string' };
  }

  // Bounds the lookahead, so a block full of stray slashes cannot go quadratic.
  const MAX_REGEX_CHARS = 1000;

  // JS regex literal, or null when the slash does not start a closed one on this line.
  function scanRegex(src, i) {
    const start = i++;
    const limit = Math.min(src.length, start + MAX_REGEX_CHARS);
    let inClass = false;
    while (i < limit && src[i] !== '\n') {
      const c = src[i];
      if (c === '\\') { i += 2; continue; }
      if (c === '[') inClass = true;
      else if (c === ']') inClass = false;
      else if (c === '/' && !inClass) {
        i++;
        while (i < src.length && /[a-z]/.test(src[i])) i++;
        return { i, text: src.slice(start, i), kind: 'string' };
      }
      i++;
    }
    return null;
  }

  // Rust r"..." / r#"..."# / br"...", or null.
  function scanRustRaw(src, i) {
    const m = /b?r(#{0,255})"/y;
    m.lastIndex = i;
    const open = m.exec(src);
    if (!open) return null;
    const close = `"${open[1]}`;
    const end = src.indexOf(close, m.lastIndex);
    const stop = end === -1 ? src.length : end + close.length;
    return { i: stop, text: src.slice(i, stop), kind: 'string' };
  }

  // Rust 'a' / '\n' / '\u{1F600}'; null for a lifetime such as 'a or 'static.
  function scanRustChar(src, i) {
    const m = /'(?:\\[^\n][^'\n]{0,10}|[^\\'\n])'/uy;
    m.lastIndex = i;
    const lit = m.exec(src);
    return lit ? { i: m.lastIndex, text: lit[0], kind: 'string' } : null;
  }

  function scanNumber(src, i) {
    const start = i;
    const at = (n) => src[n] || '';
    if (src[i] === '0' && /[xb]/i.test(at(i + 1))) {
      i += 2;
      while (/[\da-f_]/i.test(at(i))) i++;
    } else {
      while (/[\d._]/.test(at(i))) i++;
      if (/[eE]/.test(at(i))) {
        i++;
        if (/[+-]/.test(at(i))) i++;
        while (/[\d_]/.test(at(i))) i++;
      }
    }
    return { i, text: src.slice(start, i), kind: 'number' };
  }

  function startsLineComment(src, i, rules) {
    if (!rules.line || !src.startsWith(rules.line, i)) return false;
    // Shell: `#` is a comment only at the start of a word, not in $#, ${a#b} or a URL.
    return !rules.wordComment || i === 0 || /[\s;&|()]/.test(src[i - 1]);
  }

  // A slash starts a regex where an expression may begin, given the last token.
  // `<` is excluded for JSX closing tags.
  const REGEX_AFTER_WORD = new Set([
    'return', 'typeof', 'case', 'in', 'of', 'delete', 'void', 'throw', 'new', 'else', 'do',
    'instanceof', 'yield', 'await', 'default',
  ]);

  function regexMayStart(prev) {
    if (prev.kind === 'none') return true;
    if (prev.kind === 'word') return REGEX_AFTER_WORD.has(prev.text);
    if (prev.kind === 'punct') return !/(?:[)\]}<]|\+\+|--)$/.test(prev.text);
    return false;
  }

  // The string-like token at i under this language's rules, or null.
  function stringAt(src, i, rules, prev) {
    const c = src[i];
    if (rules.triple && (c === '"' || c === "'") && rules.triple.quotes.includes(c)
      && src.startsWith(c.repeat(3), i)) {
      return scanTripleString(src, i, rules.triple.escape);
    }
    if (rules.rust) {
      if (c === "'") return scanRustChar(src, i);
      if ((c === 'r' || c === 'b') && prev.kind !== 'word') {
        const raw = scanRustRaw(src, i);
        if (raw) return raw;
      }
    }
    // C# verbatim strings: @"C:\dir\" has no escapes; the prefix stays part of the string.
    if (rules.verbatim && (c === '@' || c === '$')) {
      const m = /^(?:@\$?|\$@)"/.exec(src.slice(i, i + 3));
      if (m) {
        const st = scanString(src, i + m[0].length - 1, { escape: false, multiline: true, doubled: true });
        return { i: st.i, text: src.slice(i, st.i), kind: 'string' };
      }
    }
    // Shell $'it\'s' is the one single-quoted form with escapes.
    if (rules.ansiC && c === '$' && src[i + 1] === "'") {
      const st = scanString(src, i + 1, { multiline: true });
      return { i: st.i, text: src.slice(i, st.i), kind: 'string' };
    }
    if (rules.template && c === '`') return scanTemplate(src, i);
    if (rules.regex && c === '/' && regexMayStart(prev)) return scanRegex(src, i);
    return Object.hasOwn(rules.strings, c) ? scanString(src, i, rules.strings[c]) : null;
  }

  function scanCode(src, rules) {
    const out = [];
    const buf = { text: '', kind: '' };
    let prev = { kind: 'none', text: '' };
    let i = 0;

    const push = (tok) => {
      flushPlain(buf, out);
      emit(out, tok.text, tok.kind);
      i = tok.i;
    };

    while (i < src.length) {
      const c = src[i];
      if (startsLineComment(src, i, rules)) {
        push(scanLineComment(src, i));
        continue;
      }
      if (rules.block && c === '/' && src[i + 1] === '*') {
        push(scanBlockComment(src, i));
        continue;
      }
      // An escaped character outside quotes (don\'t) never opens a string.
      if (rules.bareEscape && c === '\\') {
        buf.text += src.slice(i, i + 2);
        i += 2;
        continue;
      }
      const st = stringAt(src, i, rules, prev);
      if (st) {
        push(st);
        prev = { kind: 'value', text: '' };
        continue;
      }
      if (/\d/.test(c) || (c === '.' && /\d/.test(src[i + 1] || ''))) {
        push(scanNumber(src, i));
        prev = { kind: 'value', text: '' };
        continue;
      }
      if (isIdentStart(c)) {
        let end = i + 1;
        while (end < src.length && isIdentPart(src[end])) end++;
        const word = src.slice(i, end);
        const known = rules.keywords.has(rules.ignoreCase ? word.toLowerCase() : word);
        push({ i: end, text: word, kind: known ? 'keyword' : '' });
        prev = { kind: 'word', text: word };
        continue;
      }
      if (!/\s/.test(c)) {
        // Keep two characters, enough to tell ++ and -- from + and -.
        const joined = prev.kind === 'punct' && src[i - 1] === prev.text.slice(-1);
        prev = { kind: 'punct', text: joined ? prev.text.slice(-1) + c : c };
      }
      buf.text += c;
      i++;
    }
    flushPlain(buf, out);
    return out;
  }

  function scanJson(src) {
    const out = [];
    let i = 0;
    const buf = { text: '', kind: '' };
    const lit = new Set(['true', 'false', 'null']);

    while (i < src.length) {
      if (src[i] === '"') {
        flushPlain(buf, out);
        const st = scanString(src, i);
        emit(out, st.text, 'string');
        i = st.i;
        continue;
      }
      const digits = src[i] === '-' ? i + 1 : i;
      if (/\d/.test(src[digits] || '')) {
        flushPlain(buf, out);
        const num = scanNumber(src, digits);
        emit(out, src.slice(i, num.i), 'number');
        i = num.i;
        continue;
      }
      if (isIdentStart(src[i])) {
        flushPlain(buf, out);
        const start = i;
        i++;
        while (i < src.length && isIdentPart(src[i])) i++;
        const word = src.slice(start, i);
        emit(out, word, lit.has(word) ? 'keyword' : '');
        continue;
      }
      buf.text += src[i++];
    }
    flushPlain(buf, out);
    return out;
  }

  // html: <style> holds raw text. In plain XML it is an ordinary element (Android resources).
  function scanXml(src, html) {
    const out = [];
    let i = 0;
    const buf = { text: '', kind: '' };
    const isName = (c) => c !== undefined && /[\p{L}\p{N}_:.-]/u.test(c);

    while (i < src.length) {
      if (src.startsWith('<!--', i)) {
        flushPlain(buf, out);
        const end = src.indexOf('-->', i + 4);
        const stop = end === -1 ? src.length : end + 3;
        emit(out, src.slice(i, stop), 'comment');
        i = stop;
        continue;
      }
      if (src.startsWith('<![CDATA[', i)) {
        const end = src.indexOf(']]>', i);
        const stop = end === -1 ? src.length : end + 3;
        buf.text += src.slice(i, stop);
        i = stop;
        continue;
      }
      // A bare `<` in text (a < b) is not a tag.
      if (src[i] === '<' && /^<(?:[!?]|\/?[\p{L}_:])/u.test(src.slice(i, i + 3))) {
        flushPlain(buf, out);
        const open = i;
        i++;
        const closing = src[i] === '/';
        if (closing) i++;
        const nameStart = i;
        while (isName(src[i])) i++;
        const name = src.slice(nameStart, i).toLowerCase();
        emit(out, src.slice(open, nameStart), '');
        emit(out, src.slice(nameStart, i), 'tag');
        // Scan to '>'; highlight quoted attrs without getting stuck on bad input.
        while (i < src.length && src[i] !== '>') {
          if (src[i] === '"' || src[i] === "'") {
            const st = scanString(src, i, { escape: false, multiline: true });
            emit(out, st.text, 'string');
            i = st.i;
            continue;
          }
          if (isName(src[i])) {
            const start = i;
            while (isName(src[i])) i++;
            emit(out, src.slice(start, i), 'attr');
            continue;
          }
          emit(out, src[i], '');
          i++;
        }
        if (i < src.length) {
          const selfClosed = src[i - 1] === '/';
          emit(out, '>', '');
          i++;
          if (!closing && !selfClosed && (name === 'script' || (html && name === 'style'))) {
            const close = new RegExp(`</${name}(?![\\w:.-])`, 'gi');
            close.lastIndex = i;
            const m = close.exec(src);
            const stop = m ? m.index : src.length;
            emit(out, src.slice(i, stop), '');
            i = stop;
          }
        }
        continue;
      }
      buf.text += src[i++];
    }
    flushPlain(buf, out);
    return out;
  }

  function scanCss(src) {
    const out = [];
    let i = 0;
    const buf = { text: '', kind: '' };

    while (i < src.length) {
      if (src[i] === '/' && src[i + 1] === '*') {
        flushPlain(buf, out);
        const cm = scanBlockComment(src, i);
        emit(out, cm.text, cm.kind);
        i = cm.i;
        continue;
      }
      if (src[i] === '"' || src[i] === "'") {
        flushPlain(buf, out);
        const st = scanString(src, i);
        emit(out, st.text, st.kind);
        i = st.i;
        continue;
      }
      if (src[i] === '#') {
        flushPlain(buf, out);
        const start = i;
        i++;
        while (i < src.length && /[\w-]/.test(src[i])) i++;
        emit(out, src.slice(start, i), 'name');
        continue;
      }
      if (isIdentStart(src[i])) {
        flushPlain(buf, out);
        const start = i;
        i++;
        while (i < src.length && /[\w-]/.test(src[i])) i++;
        const word = src.slice(start, i);
        emit(out, word, '');
        continue;
      }
      buf.text += src[i++];
    }
    flushPlain(buf, out);
    return out;
  }

  // YAML and INI. Quotes are ordinary characters inside a plain value (it's), so a
  // string opens only where a key or value starts.
  function scanYamlLike(src, ini) {
    const out = [];
    let i = 0;
    const buf = { text: '', kind: '' };
    let valueStart = true;
    let section = false; // INI [remote "origin"] header
    let flow = 0; // YAML [ ] and { } nesting
    let afterString = false;
    const blank = (c) => c === undefined || /\s/.test(c);

    while (i < src.length) {
      const c = src[i];
      if ((c === '#' || (ini && c === ';')) && (i === 0 || blank(src[i - 1]))) {
        flushPlain(buf, out);
        const cm = scanLineComment(src, i);
        emit(out, cm.text, cm.kind);
        i = cm.i;
        continue;
      }
      if ((c === '"' || c === "'") && (valueStart || section)) {
        flushPlain(buf, out);
        const st = scanString(src, i, ini ? {} : { escape: c === '"', multiline: true, doubled: c === "'" });
        emit(out, st.text, st.kind);
        i = st.i;
        valueStart = false;
        afterString = true;
        continue;
      }
      if (/\d/.test(c)) {
        flushPlain(buf, out);
        const num = scanNumber(src, i);
        emit(out, num.text, num.kind);
        i = num.i;
        valueStart = afterString = false;
        continue;
      }
      if (isIdentStart(c)) {
        flushPlain(buf, out);
        const start = i;
        i++;
        while (i < src.length && isIdentPart(src[i])) i++;
        const word = src.slice(start, i);
        emit(out, word, /^(true|false|null|yes|no)$/i.test(word) ? 'keyword' : '');
        valueStart = afterString = false;
        continue;
      }
      // A YAML tag or anchor (!!str, &id) precedes the value.
      if (!ini && valueStart && (c === '!' || c === '&')) {
        while (!blank(src[i])) buf.text += src[i++];
        continue;
      }
      if (c === '\n') {
        valueStart = true;
        section = false;
      } else if (ini) {
        if (c === '[' && valueStart) section = true;
        if (c === '=' || c === ':') valueStart = true;
        else if (!blank(c)) valueStart = false;
      } else if (c === ':') {
        valueStart = afterString || blank(src[i + 1]);
      } else if ((c === '-' || c === '?') && valueStart) {
        valueStart = blank(src[i + 1]);
      } else if ((c === '[' || c === '{') && valueStart) {
        flow++;
      } else if (c === ',' && flow) {
        valueStart = true;
      } else if (!blank(c)) {
        if ((c === ']' || c === '}') && flow) flow--;
        valueStart = false;
      }
      if (!blank(c)) afterString = false;
      buf.text += c;
      i++;
    }
    flushPlain(buf, out);
    return out;
  }

  function scanMarkdown(src) {
    const out = [];
    const lines = src.split('\n');
    for (let li = 0; li < lines.length; li++) {
      let line = lines[li];
      if (li) emit(out, '\n', '');
      const hm = /^(#{1,6}\s+)/.exec(line);
      if (hm) {
        emit(out, hm[1], 'meta');
        line = line.slice(hm[1].length);
      }
      let i = 0;
      while (i < line.length) {
        if (line.startsWith('`', i)) {
          const end = line.indexOf('`', i + 1);
          if (end !== -1) {
            emit(out, line.slice(i, end + 1), 'string');
            i = end + 1;
            continue;
          }
        }
        emit(out, line[i], '');
        i++;
      }
    }
    return out;
  }

  function tokenize(text, lang, html) {
    switch (lang) {
      case 'json': return scanJson(text);
      case 'xml': return scanXml(text, html);
      case 'css': return scanCss(text);
      case 'yaml': return scanYamlLike(text, false);
      case 'ini': return scanYamlLike(text, true);
      case 'markdown': return scanMarkdown(text);
      default: return scanCode(text, RULES[lang]);
    }
  }

  function toHtml(parts) {
    return parts.map((p) => {
      const body = esc(p.text);
      return p.cls ? `<span class="${p.cls}">${body}</span>` : body;
    }).join('');
  }

  // Huge blocks dominate the main thread; skip coloring past this size.
  const MAX_HIGHLIGHT_CHARS = 200_000;

  function highlight(text, lang) {
    const norm = normalize(lang);
    if (!LANGS.has(norm)) return null;
    if (text.length > MAX_HIGHLIGHT_CHARS) return esc(text);
    return toHtml(tokenize(text, norm, (lang || '').toLowerCase() === 'html'));
  }

  return { highlight, isSupported, normalize };
})();
