/* 安全 + 业务回归自查（可移植：node docs/security_selfcheck.cjs） */
const { spawn } = require('node:child_process');
const http = require('node:http');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.CHECK_PORT) || 18831;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-selfcheck-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function request(opts, body) {
  return new Promise((resolve) => {
    const req = http.request({ host: '127.0.0.1', port: PORT, ...opts }, (res) => {
      const cs = [];
      res.on('data', (c) => cs.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(cs).toString() }));
    });
    req.on('error', (e) => resolve({ status: 0, headers: {}, body: String(e.message) }));
    if (body) req.write(body);
    req.end();
  });
}

function postJson(p, obj, extraHeaders) {
  const payload = JSON.stringify(obj);
  return request({
    path: p,
    method: 'POST',
    headers: Object.assign({
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payload),
    }, extraHeaders || {}),
  }, payload);
}

(async () => {
  const srv = spawn(process.execPath, ['server.js'], {
    cwd: path.join(ROOT, 'server'),
    env: { ...process.env, PORT: String(PORT), APP_DATA_DIR: DATA },
    stdio: 'ignore',
  });
  await sleep(4000);

  const results = [];
  const ok = (name, cond, detail) => results.push({ name, pass: !!cond, detail });

  // ---------- 基础安全 ----------
  let r = await request({ path: '/api/state', method: 'GET' });
  ok('同源 GET 正常', r.status === 200, 'HTTP ' + r.status);

  let st = {};
  try { st = JSON.parse(r.body); } catch {}
  ok('状态接口带 Key 保护信息', typeof st.settings === 'object' && 'keyError' in st.settings, 'keyError=' + JSON.stringify(st.settings && st.settings.keyError));

  const need = ['content-security-policy', 'x-content-type-options', 'x-frame-options', 'referrer-policy'];
  const missing = need.filter((h) => !r.headers[h]);
  ok('安全响应头齐全', missing.length === 0, missing.length ? '缺 ' + missing.join(',') : '4 项都在');

  // 跨站导航（微信里点开链接）必须放行：GET 不改数据
  r = await request({ path: '/', method: 'GET', headers: { 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Mode': 'navigate' } });
  ok('跨站 GET 导航放行', r.status === 200, 'HTTP ' + r.status);

  // 同主机不同端口的 Origin（同机其它本地服务）必须拒绝
  r = await postJson('/api/settings', { uiScale: 1.1 }, { Origin: 'http://127.0.0.1:9999' });
  ok('Origin 端口不匹配拒绝', r.status === 403, 'HTTP ' + r.status);

  r = await request({ path: '/api/state', method: 'GET', headers: { Host: 'evil.example' } });
  ok('伪造 Host 拒绝', r.status === 403, 'HTTP ' + r.status);

  r = await postJson('/api/settings', { uiScale: 1.2 }, { Origin: 'https://evil.example' });
  ok('跨站 Origin 拒绝', r.status === 403, 'HTTP ' + r.status);

  r = await postJson('/api/settings', { uiScale: 1.2 }, { 'Sec-Fetch-Site': 'cross-site' });
  ok('Sec-Fetch-Site: cross-site 拒绝', r.status === 403, 'HTTP ' + r.status);

  r = await postJson('/api/settings', { uiScale: 1.2 }, { Origin: 'null' });
  ok('Origin: null 拒绝', r.status === 403, 'HTTP ' + r.status);

  r = await request({ path: '/api/reset', method: 'POST', headers: { Origin: 'null' } });
  ok('Origin: null + 空 body 清库 拒绝', r.status === 403, 'HTTP ' + r.status);

  // ---------- 危险操作确认 ----------
  r = await postJson('/api/reset', {});
  ok('/api/reset 缺少 confirm 拒绝', r.status === 400, 'HTTP ' + r.status);

  // ---------- 正常写请求 ----------
  const payload = JSON.stringify({ uiScale: 1 });
  r = await request({ path: '/api/settings', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } }, payload);
  ok('正常 JSON 放行', r.status === 200, 'HTTP ' + r.status);

  // ---------- 业务回归：增删 ----------
  r = await postJson('/api/subjects', { name: '自查删除测试' });
  const subId = r.status === 200 ? JSON.parse(r.body).subject.id : null;
  ok('新建科目', r.status === 200 && !!subId, 'HTTP ' + r.status);

  if (subId) {
    r = await postJson('/api/items', { subjectId: subId, kind: 'point', name: '临时知识点', content: '测试' });
    const itemId = r.status === 200 ? JSON.parse(r.body).item.id : null;
    ok('新建知识点', r.status === 200 && !!itemId, 'HTTP ' + r.status);

    if (itemId) {
      r = await request({ path: '/api/items/' + itemId, method: 'DELETE' });
      ok('删除知识点（无 body DELETE）', r.status === 200, 'HTTP ' + r.status);
    }
    r = await request({ path: '/api/subjects/' + subId, method: 'DELETE' });
    ok('删除科目（无 body DELETE）', r.status === 200, 'HTTP ' + r.status);
  }

  // ---------- 绑定地址 ----------
  const lan = Object.values(os.networkInterfaces()).flat().find((n) => n && n.family === 'IPv4' && !n.internal);
  if (lan) {
    const reach = await new Promise((resolve) => {
      const req = http.request({ host: lan.address, port: PORT, path: '/healthz', timeout: 1500 }, (res) => resolve(res.statusCode));
      req.on('error', () => resolve('ECONNREFUSED'));
      req.on('timeout', () => { req.destroy(); resolve('TIMEOUT'); });
      req.end();
    });
    ok('默认只绑定 127.0.0.1', reach === 'ECONNREFUSED' || reach === 'TIMEOUT', lan.address + ' → ' + reach);
  }

  srv.kill();
  await sleep(300);
  fs.rmSync(DATA, { recursive: true, force: true });

  console.log('\n=== 安全 + 回归自查 ===');
  let pass = 0;
  for (const x of results) {
    console.log((x.pass ? 'PASS' : 'FAIL') + '  ' + x.name + '  (' + x.detail + ')');
    if (x.pass) pass++;
  }
  console.log(`\n合计 ${pass}/${results.length} 通过`);
  process.exit(pass === results.length ? 0 : 1);
})();
