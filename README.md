# Trisave · 三卡储蓄工作台

一个完全本地运行的三卡资金规划、每日余额记录、预测与储蓄分析工作台。前端使用 React 19、Recharts SVG 图表和 shadcn/ui Neutral 语义配色，后端使用 Node.js 内置 SQLite 保存工作区；支持浅色、深色和跟随系统主题。

工作台只做记录、计算和展示，**不会连接银行、不会执行转账，也不提供收益承诺**。

## 界面预览

![三卡储蓄工作台当前版本总览界面：本期分配、模型观察、储蓄表现与通用缩放控件](docs/assets/overview.png)

*当前版本真实界面截图（使用代码生成的合成演示工作区，不含真实用户数据）。画面包括：三卡摘要导航、储蓄表现与区间缩放控件、本期分配、实时模型观察轮播。*

## 快速开始

需要 **Node.js 24 或更新版本**；从源码构建还需要 pnpm。

```powershell
corepack enable
pnpm install
pnpm build
node server.js --mode=production
```

也可以直接双击根目录的启动脚本，启动窗口需要保持打开：


| 脚本               | 作用                                           | 默认数据目录                                         |
| ------------------ | ---------------------------------------------- | ---------------------------------------------------- |
| `启动正式版.cmd`   | 正式模式，空工作区开始                         | `data/production/workbench.sqlite`                   |
| `启动开发版.cmd`   | 开发模式，首次启动自动载入示例数据             | `data/development/workbench.sqlite`                  |
| `启动场景测试.cmd` | 开发模式 + `stress` 场景，独立的多场景测试数据 | `data/development/scenarios/stress/workbench.sqlite` |

- 默认首选地址为 `http://127.0.0.1:8765`。未显式指定 `PORT` 且端口被占用时，会依次尝试后续最多 9 个端口；实际地址以启动日志为准。
- 固定端口示例：`$env:PORT='8767'; node server.js --mode=production --open`。显式指定 `PORT` 后不会自动换端口。
- 内置浏览器或本地代理无法访问时，请将 `127.0.0.1`、`localhost` 加入代理绕过列表。
- 可用 `TRISAVE_DATA_DIR` 指定数据根目录。

### 个人自用选哪个模式？

- **日常自用请选正式版**：在源码目录双击「启动正式版.cmd」，或使用下文打包出的独立发布目录中的同名脚本。正式版从空账本开始，写入 `data/production/workbench.sqlite`，不会载入演示记录。
- **开发版和场景测试只用于试用/开发**：开发版会载入示例数据，场景测试另有独立目录。不要把真实余额或真实卡号资料录入开发/测试工作区。
- 两个模式是**不同的数据目录**，不是同一个账本的开关；把整个源码文件夹复制一份或重新打包，不会自动带走原来的账本。发布包默认是干净空工作区。
- **已经在开发版记录了想保留的数据**：退出写入后，在开发版设置页导出完整 JSON 备份；启动正式版，在「设置 → 导入与导出」选择该备份，确认数量后恢复。场景测试工作区仅用于测试，不建议迁移成真实账本。
- **从旧正式版搬到新发布目录**：先停止旧服务，在旧正式版导出 JSON 备份，再在新发布目录恢复；或在服务完全关闭时连同 `data/production` 一起复制。日常使用期间只需保留固定目录并定期导出备份，不必每次重新复制。

## 开发、热更新与测试

```powershell
pnpm build        # 全新 clone 的 dist 被 gitignore，先构建一次静态入口
pnpm dev:server   # 后端 --watch，开发模式
pnpm dev:web      # Vite 开发服务器
```

`server.js` 启动时会检查 `apps/web/dist/index.html`，所以全新 clone 即使用 Vite 热更新也需先执行一次 `pnpm build`；之后修改前端无需重复构建。打开 Vite 输出的 `http://127.0.0.1:5173`。修改 React/TSX/CSS 会通过 HMR 即时更新，不刷新整页、不重建生产包。Vite 的 `/api` 代理与 HMR WebSocket 均指向 Vite 自身端口，因此经本地反向代理/内置侧栏访问时也能收到更新。

- 前后端使用同一 `PORT` 时才能正确代理；例如两个终端都设置 `$env:PORT='8770'`。
- 当前开发脚本默认使用普通开发工作区；需要 `stress` 场景热更新时，后端改用 `node --watch server.js --mode=development --scenario=stress`，Vite 仍代理到同一 `PORT`。
- 直接打开后端端口（如 `8770`）看到的是 `apps/web/dist` 的静态构建，不会热更新。后端 JS 修改由 `--watch` 重启加载；纯前端构建不会自动重新打包到静态预览。
- `pnpm build` 执行 TypeScript 检查与生产构建；`pnpm --filter @trisave/web lint` 执行 oxlint。

测试命令：

```powershell
pnpm test
node --test tests/workbench.test.js tests/savings-series.test.mjs
```

后者同时运行主工作区测试与储蓄序列测试，是完整回归命令。

## 现代文档站

文档由 **Astro Starlight**（静态文档框架）与 **Scalar API Reference**（OpenAPI 3.1 交互式 API 文档）生成：

- 全文搜索（Pagefind）、浅色/深色主题、移动端适配、侧边栏导航、自动目录与代码高亮。
- 从同一份 [docs/openapi.json](docs/openapi.json) 生成可搜索、可展开 Schema 的交互式 API 参考。
- 构建结果是纯静态 HTML/JS，可随工作台发布包直接打开，也可部署到 GitHub Pages、Cloudflare Pages、Netlify 或任意静态主机。

```powershell
pnpm docs:dev       # 文档开发：默认 http://127.0.0.1:4321/docs/
pnpm docs:build     # 输出静态站点到 apps/docs/dist
pnpm docs:preview   # 预览生产构建的文档站
```

- 工作台后端直接托管已构建的文档站：运行工作台后打开 `http://127.0.0.1:8765/docs/`（若改用 `PORT`，替换为实际端口）。在该地址下 Scalar 可以直接对本机 API 发起试调用。
- 文档站独立开发时默认代理 `/api` 到 `http://127.0.0.1:8765`；后端端口不同时设置 `PORT`（或 `DOCS_API_TARGET`）。
- 仓库根目录 `docs/*.md` 仍是唯一内容来源，[apps/docs/scripts/sync-docs.mjs](apps/docs/scripts/sync-docs.mjs) 在开发/构建前把它们同步为 Starlight 内容并更新 OpenAPI 与离线 Scalar 资源；不要直接编辑生成文件。
- [文档部署工作流](.github/workflows/docs.yml) 已配置：推送到 `main` 且改动文档时自动构建并部署到 GitHub Pages，自动处理项目页的 `/<仓库名>/` 路径。需要在仓库 Settings → Pages 将 Source 设为 **GitHub Actions**。

## 页面与功能


| 页面         | 主要功能                                                                                 |
| ------------ | ---------------------------------------------------------------------------------------- |
| 总览         | 本期分配、模型观察轮播、三卡摘要、余额走势、储蓄表现、现金流预测、开销预测走势与扩展视图 |
| 每日余额     | 按年份/月份/日期联动筛选，真实分页，每页 10/20/50 条，记录、编辑与删除余额               |
| 分配规划     | 输入本期总资金，查看、生成和回测三卡分配与预测区间                                       |
| 长期储蓄分析 | 跟随系统主题方向的储蓄曲线、增长/回撤、月度积累、区间比较与历史业绩                      |
| 模型分析     | 预测覆盖与误差、预测与实际、模型版本比较、卡3资金动向及自定义视图                        |
| 历史台账     | 三卡余额走势、按月份筛选周期记录                                                         |
| 设置         | 三卡资料与卡面、雾化强度、主题、周期收入日、备份导入导出、AI/MCP 状态与模型管理          |
| 帮助中心     | 使用说明、计算口径与接口文档入口                                                         |

界面细节见 [使用与计算口径](docs/guide.md)。

### 本轮重点更新

- **卡面磨砂玻璃**：所有预置/上传卡面统一通过上层 `backdrop-filter` 雾化，不再缩放或裁切图片；强度可在 0–32 px 调整并持久化，默认 16 px。
- **通用图表缩放**：滚轮以指针为中心缩放、按钮放大/缩小/复位、放大后拖动平移、双击复位、移动端按钮可用；覆盖全部带坐标轴的数据图。
- **预测走势不闪烁**：切换日/周/月/年时保留上一张图，固定图表高度，新数据原位替换。
- **模型观察实时信号**：不再堆叠所有文字，改为约 6 秒轮换的单条信号轮播；展示具体事实、行动建议、把握程度以及模型回测可靠性。
- **AI 顾问建议**：外部 AI 通过 MCP `publish_advice` 留下简短建议，与模型信号一起轮播，可单条移除，最多保留最新 4 条。
- **MCP 真实连接状态**：设置页实时显示 MCP 客户端是否连接、客户端信息与心跳；未连接/已连接/异常分别变色提示。
- **交互与布局修复**：下拉和日期弹层使用固定定位 Portal，不再撑高整页；卡片操作统一到标题栏右侧；每日台账分页与年月日筛选；左右总览卡片严格等高。

更完整记录见 [更新记录](docs/changelog.md)。

![三卡资料设置：原创中性占位卡面与虚构示例资料](docs/assets/settings-cards.png)

*设置页的卡面磨砂（16 px）与三张原创中性占位卡面。晨光卡 / 云杉卡 / 远山卡及示例银行、尾号均为虚构演示资料。*

## 数据、备份与隐私

- 每日余额、周期、预测、模型设置、AI 建议、自定义视图都保存在当前模式对应的 SQLite 工作区。
- 开发与正式工作区互相独立，`stress` 场景又位于开发目录下的独立子目录；新建开发工作区同样使用多场景示例数据。
- 旧版 `data/workbench.sqlite` 仍由开发模式沿用；旧版 `data/sancard.db` 与 JSON 文件不会自动导入。
- 设置页可导出完整 JSON 备份并在校验后恢复；恢复会替换当前工作区，操作前请先导出备份。
- 可导出每日余额/周期/回测 CSV、包含财务金额与日期的 AI 数据包，以及可打印 HTML 报告。
- 所有 HTTP 服务只监听 `127.0.0.1`；MCP 客户端连接后可读取工具返回的本地账本数据。请只接入可信的 AI 客户端。

结构和字段见 [HTTP 与 MCP 接口](docs/api.md) 与 [OpenAPI](docs/openapi.json)。

## 模型、观察与 AI

- 内置模型为本地统计模型：自适应净流量模型（`adaptive-1`）与近期加权模型（`recent-1`），使用历史消费卡净回撤、冷启动先验和预测误差比较生成分配与区间。模型输出不保证收益或最优。
- 只凭余额只能观察净变化，无法区分真实收入、支出与卡间转账；缺记和未结束日期会限制样本。
- 「模型观察」内容由 [service.js](js/workbench/service.js) 在每次请求报告时根据当前数据实时计算：预测、回测、消费额度、储蓄变化及风险信号都会随新记录、新周期和新的回测结果改变；没有数据时不生成，不存在预先写死的数值。
- 每条模型信号包含事实、具体建议与把握程度；可靠性来自真实完整周期回测，可能为「参考性较好 / 参考性中等 / 参考性有限 / 尚待验证」。
- 模型信号是程序规则/模板对模型数值和账本事实的组织，**不是大模型自由生成**。只有外部 AI 客户端通过 MCP `publish_advice` 发布的才显示为 AI 顾问建议。

详细口径见 [预测与模型可靠性](docs/forecast-design.md) 与 [模型、视图与 AI 建议](docs/plugins.md)。

## 图表与交互

- 图表基于 Recharts SVG 图层绘制，不是位图；走势方向通过 SVG 渐变着色。
- 所有带坐标轴的数据图共用 [chart-zoom-core.ts](apps/web/src/workbench/chart-zoom-core.ts) 与 [chart-zoom.tsx](apps/web/src/workbench/chart-zoom.tsx) 的窗口缩放能力：开销预测走势、三卡余额走势、储蓄表现、积累与回撤、月度积累、预测与实际，以及自定义折线/柱状视图。
- 缩放是当前已获取数据点的客户端窗口视图：最少保留 5 个点，不生成更细粒度或虚假数据；切换数据周期/区间/配置会复位，同一数据切换账户系列时保留窗口。
- 「开销预测走势」切换周期时用 `keepPreviousData` 保留旧图并显示更新提示，图表高度固定 330px，避免卸载重挂造成闪烁；其他图表也保持固定尺寸。
- 总览「模型观察」与左侧分配卡片等高；每次仅显示一条可访问的轮播内容，悬停/聚焦暂停，约 6 秒自动前进，也支持按钮、圆点和键盘切换；减少动态效果偏好下停用动画与自动轮播。

完整说明见 [图表、轮播与缩放](docs/charts.md)。

![开销预测走势：周期切换、今日已记录点与预测区间带](docs/assets/forecast-chart.png)

*开销预测走势（日视图）：历史实际、今日已记录黑点、预测虚线与 25%/50%/75%/95% 模拟范围。*

## AI 与 MCP 接入

MCP 服务通过标准输入输出运行：

```powershell
node mcp-server.js --mode=development --scenario=stress
```

- 未指定 `--mode` 时默认正式模式；`--scenario=stress` 仅可用于开发模式。MCP 与网页必须使用相同的模式和场景才能共享同一工作区。
- 设置页「AI 与 MCP」会自动显示当前握手状态：未连接（琥珀色）、已连接（绿色脉冲点，显示活动会话数、客户端名称/版本、协议版本与最近心跳）、检查中或异常。
- 页面中的 MCP 配置不是固定字符串：`command` 取当前运行服务的 `process.execPath`，脚本路径取当前发布目录的 `mcp-server.js`，参数取本次启动的模式与场景；复制发布包到新位置后会随运行环境变化。
- MCP 服务每 3 秒写入心跳，网页每 3 秒轮询；超过 15 秒未更新的会话过期。客户端退出或关闭 stdin 时立即清理。
- 既有工具、资源与提示词清单及参数见 [HTTP 与 MCP 接口](docs/api.md)；除了读取分析，还支持发布声明式视图和 AI 建议。

## 发布

```powershell
pnpm build
pnpm docs:build
pnpm release
```

发布包生成在 `release/trisave-<时间戳>-<进程号>/`，只包含服务端运行文件、`dist`、文档/截图、`LICENSE` 与 `启动正式版.cmd`，不包含开发数据、场景测试数据或本地账本；发布包只支持正式模式。

发布包是独立可搬移目录：把 `release/trisave-…` 整个文件夹放到你喜欢的位置，双击其中的「启动正式版.cmd」，账本会保存在该文件夹的 `data/production`。发布包不会带入源码目录中已编辑的正式版数据；需要延续旧正式版时按上面的 JSON 备份恢复流程迁移。

## GitHub Actions 自动验证与发版

| 工作流 | 触发 | 自动完成 |
| --- | --- | --- |
| [CI](.github/workflows/ci.yml) | 推送到 `main`、Pull Request、手动触发 | 冻结锁文件安装依赖、完整 23 项测试、Web 构建、文档校验与构建、lint、试打包并检查包结构与敏感数据隔离 |
| [Release Trisave](.github/workflows/release.yml) | 推送 `v*` 标签，或手动触发 | 校验标签与 `package.json` 版本一致 → 测试、构建、lint → 打包独立正式版 → 重命名为 `trisave-<版本>` → 生成 ZIP 与 `SHA256SUMS` → 解压后真实启动做生产模式冒烟测试 → 上传 Actions artifact；标签触发时自动创建/更新 GitHub Release 并附 ZIP 与校验文件 |
| [Deploy documentation](.github/workflows/docs.yml) | 推送到 `main` 且文档相关路径变更，或手动触发 | 构建 Astro Starlight 文档站并部署 GitHub Pages |

自动发布步骤：

1. 确认 [package.json](package.json) 的 `version` 与准备发布的版本一致，例如 `2.1.0`。
2. 修改代码并运行 `pnpm install` 更新锁文件（如依赖有变更），提交并推送到 `main`。
3. 创建版本标签并推送：

```powershell
git tag v2.1.0
git push origin v2.1.0
```

4. 工作流成功后，在 GitHub 仓库 **Releases** 页面会看到 `Trisave v2.1.0`，附件包含 `trisave-2.1.0.zip` 和 `SHA256SUMS`；Actions 页面也可下载同名 artifact。
5. 仅想检查发布包而不创建 Release 时，在 Actions 中手动运行 **Release Trisave**，它只生成 ZIP 和 artifact。

Release 工作流使用仓库内置 `GITHUB_TOKEN` 发布，无需额外 Secrets；若组织策略限制，请确认 Actions 的 Workflow permissions 允许 `contents: write`。标签格式必须为 `v<package.json version>`，版本不匹配会直接失败，避免发错包。

## 许可证

本项目采用 **GNU Affero General Public License v3.0（AGPL-3.0-only）**，完整条文见 [LICENSE](LICENSE)。发布包同步包含 `LICENSE`。如果你修改本项目并通过网络向用户提供服务，请遵守 AGPL 第 13 条关于向远程用户提供对应源代码的规定；AGPL 是强著佐权许可证，不是 MIT 类的宽松许可证。

## 文档索引

- [更新记录](docs/changelog.md)
- [使用与计算口径](docs/guide.md)
- [预测、趋势与模型可靠性](docs/forecast-design.md)
- [图表、轮播与缩放](docs/charts.md)
- [模型、视图与 AI 建议](docs/plugins.md)
- [HTTP 与 MCP 接口](docs/api.md)
- [OpenAPI 3.1 规范](docs/openapi.json)

以上 Markdown 是供 GitHub 浏览、离线阅读、MCP 资源与静态文档站共用的源文件；推荐从图形化文档站开始阅读，或在本地打开 `/docs/`。

## 已知边界

- 银行 PDF、通用 CSV、微信/支付宝账单解析与自动匹配尚未实现；导入恢复目前只支持新版 JSON 工作区备份。
- 不提供内置 LLM 对话；AI 通过外部 MCP 客户端连接，AI 建议需由外部客户端主动发布。
- 预测为统计估计与探索性区间，不保证命中或收益；展示范围可能很宽，应结合事实、假设和回测可靠性理解。
- 图表缩放只显示当前数据范围内已有数据点，不是实时行情或高频逐笔图。

完整测试与构建结果以当前源码为准；本轮更新说明见 [更新记录](docs/changelog.md)。
