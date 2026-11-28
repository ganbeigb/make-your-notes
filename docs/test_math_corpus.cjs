/* 公式渲染回归测试（大规模用例）：node docs/test_math_corpus.cjs
   覆盖：分式 / 上下标 / 符号 / 公式块 / 不该渲染 / 混排，共 94 条 */
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const katexSrc = fs.readFileSync(path.join(ROOT, 'public', 'vendor', 'katex', 'katex.min.js'), 'utf8');
const sb = { module: { exports: {} }, exports: {}, console };
sb.window = sb; sb.global = sb;
vm.createContext(sb);
vm.runInContext(katexSrc, sb);
const katex = sb.katex || sb.module.exports;

const app = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
const a1 = app.indexOf('/** 裸 LaTeX 补 $');
const a2 = app.indexOf('const ICONS = {');
const stub = `
const MATH_PATTERN = /\\$\\$[\\s\\S]+?\\$\\$|\\\\\\[[\\s\\S]+?\\\\\\]|\\\\\\([\\s\\S]+?\\\\\\)|\\$[^$\\n]{1,300}\\$/g;
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function nl2br(s){return String(s).replace(/\\n/g,'<br>');}
`;
const api = new Function('katex', 'window', stub + app.slice(a1, a2) + '\nreturn { renderMath, wrapBareMath };')(katex, { katex });

/* [说明, 文本, 最少渲染数, 允许残留 $] */
const cases = [
  // 分式
  ['简单分式', '结果为 a/b', 1, false],
  ['数字分式', '得到 1/2 的值', 1, false],
  ['带指数分子', 'u^2/2 + C', 1, false],
  ['dx 分式', 'd(ln x)=dx/x', 1, false],
  ['括号分母', '1/(1+x^2) 的积分', 1, false],
  ['含指数分母', 'e^{2x}/2 求导', 1, false],
  ['x 比分母', 'x/(x+1) 化简', 1, false],
  ['链式分式', 'a/b/c', 1, false],
  ['三分式并列', 'a/b + c/d', 1, false],
  ['带负指数', '1/x^{-n} 收敛', 1, false],
  ['sin/cos', 'tan x = sin x/cos x', 1, false],
  ['π 分式', 'π/2 与 π/3', 1, false],
  ['根号比值', '√x/2 化简', 1, false],
  ['日期不误判', '日期 2024/1/1 提交', 0, false],
  ['路径不误判', '路径 src/main.js 里', 0, false],
  ['URL 不误判', '见 https://a.com/x/y', 0, false],
  ['英文单词不误判', 'and/or 二选一', 0, false],
  ['单位不误判', '速度 km/h', 0, false],
  ['页码比值', '见第 1/2 页', 1, false],
  ['说分式本身', 'a/b 这种写法', 1, false],
  // 上下标
  ['简单上标', 'x^2 加 y^2', 1, false],
  ['复合上标', 'x^{n+1} 展开', 1, false],
  ['下标', '数列 a_n 收敛', 1, false],
  ['多字母下标', '参数 T_{CE} 与 V_{in}', 1, false],
  ['导数记号', "f'_-(x_0) 与 f'_+(x_0)", 1, false],
  ['log 底', 'log_2 n 的复杂度', 1, false],
  ['极限', 'lim_{x→0} f(x) = 0', 1, false],
  ['无穷上标', '1^∞ 与 ∞^0 型', 1, false],
  ['指数套指数', 'e^{x^{2}} 求导', 1, false],
  ['负指数', 'x^{-1} 与 e^{-t}', 1, false],
  ['指数套指数 2', 'e^{-x^2} 的积分', 1, false],
  ['下标并列', 'x_{1}+x_{2}=0', 1, false],
  ['逆矩阵', 'A^{-1} 存在', 1, false],
  ['反函数', 'f^{-1}(x) 的定义域', 1, false],
  ['矩阵元素', 'a_{ij} 表示第 i 行', 1, false],
  ['极限箭头', 'lim_{n\\to\\infty} a_n = 0', 1, false],
  // 符号与命令
  ['命令字母', '\\alpha 与 \\beta', 1, false],
  ['根号开方', '\\sqrt[3]{x} 化简', 1, false],
  ['根号', '√(x+1) 化简', 1, false],
  ['绝对值', '|f(x)-A|<ε 成立', 1, false],
  ['集合', '集合 \\{1,2,3\\} 的元素', 1, false],
  ['积分上下限', '∫_0^1 x dx', 1, false],
  ['求和', '∑_{i=1}^n i', 1, false],
  ['求和上下限', '∑_{i=1}^{n} i^2', 1, false],
  ['无穷级数', '\\sum_{k=1}^{\\infty} a_k', 1, false],
  ['广义积分', '\\int_{0}^{+\\infty} e^{-x} dx', 1, false],
  ['偏导', '∂z/∂x 与 ∂z/∂y', 1, false],
  ['组合数', 'C_n^k 的取值', 1, false],
  ['组合', '\\binom{n}{k} 的值', 1, false],
  ['三角恒等式', 'sin^2 x + cos^2 x = 1', 1, false],
  ['向量', '\\vec{a} · \\vec{b} = 0', 1, false],
  ['线段', '\\overline{AB} 的长度', 1, false],
  ['角度', '∠A=90°，△ABC 为直角', 1, false],
  ['圆方程', 'x^2+y^2=r^2', 1, false],
  ['完全平方', '(a+b)^2 = a^2+2ab+b^2', 1, false],
  ['导数符号', "f'(x)>0 时递增", 1, false],
  ['二阶导', "f''(x)<0 时凸", 1, false],
  ['微分比', 'dy/dx 与 d^2y/dx^2', 1, false],
  ['概率数值', 'P(A)=0.5，E(X)=μ', 1, false],
  ['不等号中文', '当 x≥0 且 a≠0 时', 1, false],
  ['对数', '\\log_{a}x 与 \\ln x', 1, false],
  ['分式命令', '\\dfrac{a}{b} 与 \\frac{1}{2}', 1, false],
  ['left right', '\\left(\\frac{a}{b}\\right)^2', 1, false],
  ['绝对值积分', '∫|x|dx', 1, false],
  // 公式块
  ['行内公式', '已知 $x_0$ 是初值', 1, false],
  ['显示公式', '如下 $$\\frac{a}{b}$$ 结束', 1, false],
  ['反斜杠括号', '如下 \\[y^2\\] 结束', 1, false],
  ['圆括号定界', '行内 \\(z^2\\) 结束', 1, false],
  ['矩阵', '设 $\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}$', 1, false],
  ['矩阵两行', '$$\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}$$', 1, false],
  ['用例环境', '$$\\begin{cases} x>0 \\\\ x<0 \\end{cases}$$', 1, false],
  ['行内 cases', '分段 $\\begin{cases}1&x>0\\\\0&x\\le 0\\end{cases}$', 1, false],
  ['带中文公式', '面积 $\\text{面积}=S$ 成立', 1, false],
  ['长公式块', '$$\\int_0^1\\int_0^1 f(x,y)\\,dx\\,dy = \\frac{\\pi}{4}$$', 1, false],
  // 不该渲染
  ['金额', '价格 $5 与 $8 不变', 0, true],
  ['金额小数', '花了 $12.5 元', 0, true],
  ['金额带公式', '花了 $5+3$ 元', 0, true],
  ['行内代码', '代码 `$x$` 保持', 0, true],
  ['纯中文', '这是一句普通的话', 0, false],
  ['比例', '配比 3:4 不变', 0, false],
  ['百分比', '增长了 50% 左右', 0, false],
  ['温度', '温度 25°C', 0, false],
  // 混排
  ['混排1', '由 r(A)=r(A,b) 可得 b 可由 A 的列线性表示，注意 r(A)≤min(m,n)。', 1, false],
  ['混排2', '凑微分：∫f(ax+b)dx = (1/a)∫f(u)du，其中 u=ax+b。', 1, false],
  ['混排3', 'tan^2(x/2) + C = u^2/2 + C，属 0/0 型，用洛必达得 0。', 1, false],
  ['混排4', '设 A 为 m×n 矩阵，b 为 m 维列向量，r(A)=r(A,b)=r。', 1, false],
  ['混排5', 'sec x - tan x = (1-sin x)/cos x，故极限为 0。', 1, false],
  ['混排6', "x_{n+1} = x_n - f(x_n)/f'(x_n)，迭代收敛到 √2。", 1, false],
  ['混排7', '概率 P(A|B)=P(AB)/P(B)，且 P(A∪B)=P(A)+P(B)-P(AB)。', 1, false],
  ['混排8', '方差 D(X)=E(X^2)-[E(X)]^2，标准差 σ=√D(X)。', 1, false],
  ['混排9', '当 x>0 时取正，否则取负', 1, false],
  ['混排10', '函数（x>0）单调递增', 1, false],
  ['幂指原文', '1^∞ 型常用公式 lim u^v = e^{lim v(u−1)}（当 u→1、v→∞）；0^0、∞^0 型一般取对数化为 0·∞ 型。', 1, false],
  ['落单美元', '1^∞ 型常用公式 $lim u^v = e^{lim v(u-1)} （当 u→1、v→∞）；0^0、∞^0 型', 1, false],
  ['落单美元2', '落单美元 5 $ 而已', 0, false],
  ['幂指公式', 'lim u^v = e^{lim v(u-1)} 成立', 1, false],
];

let pass = 0, fail = 0;
for (const [name, text, need, allowDollar] of cases) {
  const html = api.renderMath(text);
  const rendered = (html.match(/class="katex"/g) || []).length;
  const errs = (html.match(/katex-error/g) || []).length;
  const dollars = (html.match(/\$/g) || []).length;
  const ok = rendered >= need && errs === 0 && (allowDollar ? true : dollars === 0);
  if (ok) pass++;
  else {
    fail++;
    console.log(`FAIL ${name} | 需要≥${need} 实际 ${rendered}${errs ? ' | katex-error' : ''}${dollars ? ' | 残留$' : ''}`);
    console.log('  原文:', JSON.stringify(text));
    console.log('  包装:', JSON.stringify(api.wrapBareMath(text)));
  }
}
console.log(`\n合计：通过 ${pass}，失败 ${fail}（共 ${cases.length} 条）`);
process.exit(fail ? 1 : 0);
