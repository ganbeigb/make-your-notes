# Make Your Notes

[![最新版本](https://img.shields.io/github/v/release/ganbeigb/make-your-notes?label=%E6%9C%80%E6%96%B0%E7%89%88%E6%9C%AC&color=2ea44f)](https://github.com/ganbeigb/make-your-notes/releases/latest)
[![下载 APK](https://img.shields.io/badge/%E4%B8%8B%E8%BD%BD-APK-2ea44f?logo=android&logoColor=white)](https://github.com/ganbeigb/make-your-notes/releases/latest)
[![更新记录](https://img.shields.io/badge/%E6%9B%B4%E6%96%B0%E8%AE%B0%E5%BD%95-CHANGELOG-15a1b0)](https://github.com/ganbeigb/make-your-notes/blob/main/CHANGELOG.md)

> **⬇️ [点这里下载最新版 APK](https://github.com/ganbeigb/make-your-notes/releases/latest)**（Android 8.0+ / arm64）
> 电脑版：克隆仓库后双击 `启动.bat`（需 Node.js 18+）

把课件截图变成可复习的结构化知识点——上课来不及记的内容，课后让 AI 帮你补回来。

- 手机优先：装个 APK 就能用，离线可看笔记（调用模型时才需要网络）
- 电脑配套：批量导入一学期的照片、整理目录、导出文档
- 数据都在本机：没有账号、没有云端数据库

## 现在能做什么

| 能力 | 说明 |
|---|---|
| 课件识别 | 一页截图 → 逐字转录 + 1~4 条知识点（标题 / 正文 / 公式 / 重要度 / 标签） |
| 公式排版 | 自动转 LaTeX 并用 KaTeX 渲染，裸公式 `x_0`、`a/b` 也能补全 |
| 自动整理 | 按你写的分类标准归成 2~3 层目录，可反复整理 |
| 分类视图 | 列表 / 思维导图两种看法，导图可导出 SVG |
| AI 改笔记 | 写一句话让 AI 重写这一条，带原文对照，可撤销 |
| AI 排版 | 「一键排版 / 整齐排版」把碎片笔记写成完整句子，先看预览再应用 |
| 练习题 | 按已整理的知识点标题出选择题/计算题，每题带解析 |
| 画图板 | 手绘、图形、文字、导入截图当底图，插进笔记一起保存 |
| 导出 | Markdown、图文 HTML、公式合集、思维导图 SVG、JSON、完整备份 |

## 两种形态

| 形态 | 怎么用 | 说明 |
|---|---|---|
| 手机 APK | 安装后桌面临图标 | Android 8.0+、arm64；内置 Node 运行时，离线可用 |
| 电脑网页版 | 双击 `启动.bat`，浏览器开 `127.0.0.1:8713` | 需要 Node.js 18+；无需数据库与构建步骤 |

手机想临时看电脑上的笔记：电脑端点「手机访问」，手机扫二维码（同一 WiFi）。

## 快速开始

1. 填 API Key：设置 → 供应商选 DeepSeek（或其他兼容接口）→ 粘贴 Key → 点「测试」
2. 建一门课：左上角「+」，顺手写一句分类标准（例如「按章节」）
3. 传课件：拖入截图 / 粘贴 / 拍照，自动识别
4. 看知识点：卡片点开是详情，可跳回原页核对
5. 想复习：点「出题」；笔记太碎就点「一键排版」

没有 Key 也能走一遍流程：设置里打开「演示模式」。

## 安全与隐私

- 默认只监听 `127.0.0.1`；要手机访问时才在设置里打开「允许手机访问」，并自动生成访问凭证
- 写请求校验 `Origin` / `Sec-Fetch-Site` / `Content-Type`；危险操作（如清库）需要显式确认
- 附 CSP、`X-Content-Type-Options`、`X-Frame-Options` 等安全响应头
- 笔记、图片、设置都存在本机；只有课件截图与文字会发送给模型服务

自查脚本：`node docs/security_selfcheck.cjs`（17 项：安全 + 增删回归）。

## 目录结构

```
public/            前端（原生 JS，无构建步骤）
  app.js           界面与业务逻辑
  draw.js          画图板
  styles.css       样式
  vendor/          KaTeX、二维码等第三方库
server/            后端（Node 原生 HTTP，无框架）
  server.js        路由与接口
  deepseek.js      模型调用与提示词
  store.js         JSON 存储
  zip.js           备份打包/解包
android/           WebView 壳与打包脚本
docs/              文档生成脚本、用户手册源文件、测试用例
提交材料/           参赛材料（项目文档、PPT、视频脚本、APK）
```

## 测试

```bash
node docs/test_math.cjs          # 公式渲染 42 项
node docs/test_math_corpus.cjs   # 真实写法 96 项
node docs/security_selfcheck.cjs # 安全 + 增删回归 17 项
```

## 版本与更新

- 版本号规则：新增页面 → 主版本；新增能力类型 → 次版本；其余 → 修订号
- 每个版本都有同名 Git tag，完整记录见 [CHANGELOG.md](CHANGELOG.md)
- 当前版本见 `CHANGELOG.md` 顶部，或 App 设置页「页面版本 / 外壳版本」

## 已知限制

- 手机版仅 arm64，且只支持 Android（完整版暂不支持 iOS）
- AI 输出有波动，重要内容请对照原文核对
- 数据是单文件 JSON，条目很多时接口会变慢（后续做分页与增量）
- 画图板里的元件 / 连线 / 芯片仍在完善，使用时会提示

## 第三方与许可

`public/vendor/` 内含 KaTeX（MIT）、qrcode.js（MIT）等开源库，版权归原作者所有。
本项目自身尚未声明开源许可证。
