/* P0 安全自查 v2：补真实业务操作（建/删科目、建/删知识点），确保没有回归 */
const { spawn } = require('node:child_process');
const http = require('node:http');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = 'D:\\dshwork\\课件知识点助手';
const NODE = 'C:\\Users\\huang\\.dsh\\dsh-runtimes\\dsh-primary-runtime\\dependencies\\node\\bin\\node.exe';
const PORT = 18821;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-p0b-'));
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
const json = (p, obj, method) => request({
  path: p, method: method || 'POST',
  headers: Object.assign({ 'Content-Type': 'application/json' }, obj ? { 'Content-Length': Buffer.byteLength(JSON.stringify(obj)) } : {}),
}, obj ? JSON.stringify(obj) : undefined);

(async () => {
  const srv = spawn(NODE, ['server.js'], {
    cwd: ROOT + '\\server',
    env: { ...process.env, PORT: String(PORT), APP_DATA_DIR: DATA },
    stdio: 'ignore',
  });
  await sleep(4000);

  const results = [];
  const ok = (name, cond, detail) => results.push({ name, pass: cond, detail });

  // ---------- 安全项 ----------
  let r = await request({ path: '/api/state', method: 'GET' });
  ok('同源 GET 正常', r.status === 200, 'HTTP ' + r.status);

  const need = ['content-security-policy', 'x-content-type-options', 'x-frame-options', 'referrer-policy'];
  const missing = need.filter((h) => !r.headers[h]);
  ok('安全响应头齐全', missing.length === 0, missing.length ? '缺 ' + missing.join(',') : '4 项都在');

  r = await request({ path: '/api/state', method: 'GET', headers: { Host: 'evil.example' } });
  ok('伪造 Host 拒绝', r.status === 403, 'HTTP ' + r.status);

  r = await json('/api/settings', { uiScale: 1.2 }, 'POST');
  r = await request({ path: '/api/settings', method: 'POST', headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength('{"uiScale":1.2}') } }, '{"uiScale":1.2}');
  ok('跨站 Origin 拒绝', r.status === 403, 'HTTP ' + r.status);

  r = await request({ path: '/api/settings', method: 'POST', headers: { 'Content-Type': 'text/plain', 'Content-Length': Buffer.byteLength('{"uiScale":1.2}') } }, '{"uiScale":1.2}');
  ok('text/plain 拒绝', r.status === 415, 'HTTP ' + r.status);

  r = await json('/api/settings', { uiScale: 1 }, 'POST');
  ok('正常 JSON 放行', r.status === 200, 'HTTP ' + r.status);

  // ---------- 业务回归：删除必须能点 ----------
  r = await json('/api/subjects', { name: 'P0 删除测试' });
  const subId = r.status === 200 ? JSON.parse(r.body).subject.id : null;
  ok('新建科目', r.status === 200 && !!subId, 'HTTP ' + r.status);

  if (subId) {
    r = await json('/api/items', { subjectId: subId, kind: 'point', name: '临时知识点', content: '测试' });
    const itemId = r.status === 200 ? JSON.parse(r.body).item.id : (r.body.match(/it_[a-z0-9]+/) || [])[0];
    ok('新建知识点', r.status === 200, 'HTTP ' + r.status);

    // 无 body 的 DELETE（前端真实调用形态）
    if (itemId) {
      r = await request({ path: '/api/items/' + itemId, method: 'DELETE' });
      ok('删除知识点（无 body DELETE）', r.status === 200, 'HTTP ' + r.status);
    }
    r = await request({ path: '/api/subjects/' + subId, method: 'DELETE' });
    ok('删除科目（无 body DELETE）', r.status === 200, 'HTTP ' + r.status);
  }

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

  console.log('\n=== P0 安全 + 回归自查 ===');
  let pass = 0;
  for (const x of results) {
    console.log((x.pass ? 'PASS' : 'FAIL') + '  ' + x.name + '  (' + x.detail + ')');
    if (x.pass) pass++;
  }
  console.log(`\n合计 ${pass}/${results.length} 通过`);
  process.exit(pass === results.length ? 0 : 1);
})();
