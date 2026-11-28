/* 公式渲染全量自测 v2：前端 renderMath + 导出页 autoMath（按真实导出流程先包裸 LaTeX） */
const fs = require('node:fs');
const vm = require('node:vm');

const ROOT = 'D:\\dshwork\\课件知识点助手';

const katexSrc = fs.readFileSync(ROOT + '\\public\\vendor\\katex\\katex.min.js', 'utf8');
const sb = { module: { exports: {} }, exports: {}, console };
sb.window = sb; sb.global = sb;
vm.createContext(sb);
vm.runInContext(katexSrc, sb);
const katex = sb.katex || sb.module.exports;

const app = fs.readFileSync(ROOT + '\\public\\app.js', 'utf8');
const a1 = app.indexOf('/** 裸 LaTeX 补 $');
const a2 = app.indexOf('const ICONS = {');
const stub = `
const MATH_PATTERN = /\\$\\$[\\s\\S]+?\\$\\$|\\\\\\[[\\s\\S]+?\\\\\\]|\\\\\\([\\s\\S]+?\\\\\\)|\\$[^$\\n]{1,300}\\$/g;
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function nl2br(s){return String(s).replace(/\\n/g,'<br>');}
`;
const fe = new Function('katex', 'window', stub + app.slice(a1, a2) + '\nreturn { renderMath, wrapBareMath, slashToFrac, looksLikeMath };')(katex, { katex });

/* 服务端导出时用的 fracifyMath（等价实现，与 server.js 一致） */
function fracifyMath(text) {
  const s = String(text == null ? '' : text);
  if (!s || s.indexOf('/') < 0) return s;
  const skip = (x) => x.includes('&') || x.includes('\\\\') || /\\begin\{|\\end\{/.test(x);
  return s.replace(/\$\$([\s\S]+?)\$\$|\$([^$\n]{1,400})\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)/g,
    (m, d, i, dd, ii) => {
      if (d !== undefined) return '$$' + (skip(d) ? d : fe.slashToFrac(d)) + '$$';
      if (i !== undefined) return '$' + (skip(i) ? i : fe.slashToFrac(i)) + '$';
      if (dd !== undefined) return '\\[' + (skip(dd) ? dd : fe.slashToFrac(dd)) + '\\]';
      return '\\(' + (skip(ii) ? ii : fe.slashToFrac(ii)) + '\\)';
    });
}

const cases = [
  ['行内公式', '已知 $x_0$ 是初始值', 1, false],
  ['分式', '商为 $a/b$', 1, false],
  ['阶乘分式', '系数 $f^{(k)}(x_0)/k!$ 确定', 1, false],
  ['显示 $$', '如下 $$\\frac{a}{b}$$ 结束', 1, false],
  ['显示 \\[ \\]', '如下 \\[y^2\\] 结束', 1, false],
  ['裸上下标', '令 x_0 与 a_n 相等', 2, false],
  ['裸指数 ∞', '1^∞ 与 u^v 型', 2, false],
  ['裸 lim', 'lim_{x→π/2} 与 ∞^0', 2, false],
  ['裸命令', '\\frac{a}{b} 与 \\alpha', 2, false],
  ['矩阵', '设 $\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}$', 1, false],
  ['含中文公式', '中文 $\\text{面积}=S$ 结束', 1, false],
  ['极简公式', '$CA^{-1}$ 与 $(A,b)$', 2, false],
  ['多字母下标', '参数 T_{CE} 与 V_{in}^{2}', 2, false],
  ['积分', '$$\\int_0^1 x\\,dx$$', 1, false],
  ['两个行内', '$x$ 与 $y$', 2, false],
  ['金额保留', '价格 $5 与 $8 不变', 0, true],
  ['行内代码', '代码 `$x$` 保持', 0, true],
  ['中文去符号', '中文 $面积$ 不乱', 0, false],
  ['普通句子', '这是一句普通的话', 0, false],
];

const srv = fs.readFileSync(ROOT + '\\server\\server.js', 'utf8');
const s1 = srv.indexOf('    const auto = [');
const s2 = srv.indexOf('    KATEX_CACHE = { css, js, auto };', s1);
const autoBlock = srv.slice(s1, s2);

class TextNode { constructor(v) { this.nodeValue = v; this.parentNode = null; } }
class El {
  constructor(tag) { this.tagName = tag; this.children = []; this.textContent = ''; this.innerHTML = ''; this.parentNode = null; this.className = ''; }
  closest(sel) { const list = sel.split(','); let n = this; while (n) { if (n.tagName && list.includes(n.tagName)) return n; n = n.parentNode; } return null; }
  appendChild(c) { this.children.push(c); c.parentNode = this; }
  replaceChild() { this.replaced = true; }
}

function runExport(text, parentTag) {
  const nodes = [];
  const p = new El(parentTag || 'div');
  const t = new TextNode(text);
  t.parentNode = p;
  nodes.push(t);
  let count = 0, err = false;
  const k = {
    renderToString: (expr, opt) => {
      try {
        const html = katex.renderToString(expr, { displayMode: !!opt.displayMode, throwOnError: true, strict: false });
        count++;
        return html;
      } catch (e) { err = true; return '<span class="katex-error"></span>'; }
    },
  };
  const document = {
    readyState: 'complete', body: new El('body'),
    createTreeWalker: () => { let i = -1; const o = { currentNode: null, nextNode() { i++; if (i < nodes.length) { o.currentNode = nodes[i]; return true; } return false; } }; return o; },
    createDocumentFragment: () => new El('frag'), createElement: (x) => new El(x),
    createTextNode: (v) => new TextNode(v), addEventListener() { },
  };
  const auto = new Function('katex', 'document', 'NodeFilter', autoBlock + '\nreturn auto;')(k, document, { SHOW_TEXT: 4 });
  new Function('katex', 'document', 'NodeFilter', auto)(k, document, { SHOW_TEXT: 4 });
  return { rendered: count, err };
}

let pass = 0, fail = 0;
const bad = [];
function check(section, name, ok, detail) {
  ok ? pass++ : (fail++, bad.push(section + ' / ' + name + (detail ? ' — ' + detail : '')));
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(12)}${detail ? '  ' + detail : ''}`);
}

console.log('=== A. 前端 renderMath（卡片 / 详情 / 练习题 / 手写笔记预览） ===');
for (const [name, text, want, wantDollar] of cases) {
  const html = fe.renderMath(text);
  const rendered = (html.match(/class="katex"/g) || []).length;
  const err = html.includes('katex-error');
  const dollar = html.includes('$');
  check('A', name, rendered === want && !err && dollar === wantDollar,
    `渲染 ${rendered}/${want}${err ? ' katex-error' : ''}${dollar !== wantDollar ? ' 残留$' : ''}`);
}

console.log('\n=== B. 导出页 autoMath（学习笔记 HTML / 公式合集），输入为服务端已包装的文本 ===');
for (const [name, text, want, wantDollar] of cases) {
  const prepared = fracifyMath(fe.wrapBareMath(text));
  const isCode = name === '行内代码';
  const r = runExport(prepared, isCode ? 'code' : 'div');
  check('B', name, r.rendered === want && !r.err, `渲染 ${r.rendered}/${want}${r.err ? ' 报错' : ''}`);
}

console.log('\n=== C. 服务端包装函数自身（不加 $ 的纯文本） ===');
const bareCases = [
  ['裸 x_0', '令 x_0 成立', 1],
  ['裸 1^∞', '1^∞ 型', 1],
  ['裸 lim', 'lim_{x→0^+} 时', 1],
  ['裸 \\frac', '写成 \\frac{a}{b} 即可', 1],
];
for (const [name, text, want] of bareCases) {
  const wrapped = fracifyMath(fe.wrapBareMath(text));
  const got = (wrapped.match(/\$[^$]+\$/g) || []).length;
  check('C', name, got === want, `包成 ${got}/${want} 段`);
}

console.log(`\n合计：通过 ${pass}，失败 ${fail}`);
if (fail) { console.log('\n失败项：'); bad.forEach((b) => console.log(' - ' + b)); }
process.exit(fail ? 1 : 0);
