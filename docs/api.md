# HTTP 与 MCP 接口

HTTP 服务只监听本机回环地址，默认 `127.0.0.1:8765`。接口输入金额使用**元**（每日余额可到分，分配资金须为整数元），工作区、报告、导出与 MCP 返回的数据金额使用**整数分**（`CNY-cent`）。

- 机器可读规范：[openapi.json](openapi.json)；运行时同一份文档位于 `GET /api/openapi`，也作为 MCP 资源 `trisave://api` 提供。
- 图形化交互参考：工作台运行后打开 `/docs/api-reference/`（Starlight + Scalar），可搜索端点、展开 Schema、切换代码示例并直接对本机接口发起请求；同站文字指南位于 `/docs/guides/api/`。文档站的运行、构建与 GitHub Pages 部署说明见项目根 `README.md` 的「现代文档站」。
- 所有 API 响应带 `Cache-Control: no-store`。
- 参数/业务校验失败、JSON 解析失败或请求体超过 16,000,000 字符返回 HTTP 400 `{ "error": "..." }`。
- 未知 API 路径返回 404 `{ "error": "接口不存在" }`；非 GET 的静态/未知路径返回 405 `{ "error": "不支持的请求" }`。
- 页面静态资源由 `apps/web/dist` 提供；未先构建时返回 404 提示。

## 1. HTTP 路由总览

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| GET | `/api/workbench` | 当前模式/场景及完整工作区状态与实时报告 |
| POST | `/api/actions` | 执行工作区动作并返回更新后的工作区 |
| POST | `/api/preview` | 预览指定日期周期的三卡分配，不写入 |
| POST | `/api/import/preview` | 校验新版 JSON 备份并返回数量 |
| GET | `/api/forecast/trend?scale=&range=` | 读取开销预测走势（历史、当前期间、预测） |
| GET | `/api/integrations` | MCP 客户端启动配置、工具清单与真实连接状态 |
| GET | `/api/exports?kind=` | 备份、CSV、AI 数据包或可打印 HTML 报告 |
| GET | `/api/openapi` | OpenAPI 3.1 规范 JSON |

### 工作区响应包络

`GET /api/workbench` 与 `POST /api/actions` 的 200 响应结构：

```json
{
  "mode": "development",
  "scenario": "workspace",
  "state": { "schemaVersion": 2, "revision": 1, "settings": {}, "cycles": [], "observations": [], "widgets": [], "advice": [] },
  "report": { "current": null, "signals": [], "advice": [], "modelReliability": {}, "forecastBrief": {}, "savingsPerformance": {}, "observations": [], "cycles": [], "scores": [], "comparison": [], "engines": [] }
}
```

- `mode`: `development | production`；`scenario`: `workspace | stress`（`stress` 仅开发模式）。
- `state.revision` 随成功写入递增；`state` 是备份中保存的可变数据，`report` 每次读取时由当前状态实时计算，不存入数据库。
- `report.advice` 与 `state.advice` 同源；`report.signals` 是程序实时模型信号，不是存储的固定文案。
- 金额字段均为分；百分比如 `coverage80` 为 0–1 小数。

### POST /api/preview

请求体：

```json
{ "date": "2026-12-23", "income": 5000 }
```

- `date` 为有效日期，用于定位所属周期；`income` 为大于 0 的安全整数量，单位元。
- 返回 `previewPlan` 结果：包含该周期 `start/end`、`income`（转为分）、选中的 `engine`，以及 `recommend` 返回的 `plan`、`forecast`、`evidence`。
- 预览不写入数据库，不改变 `revision`；真正执行 `plan` 保存时还会另行校验周期重叠与已有余额记录限制。

### POST /api/actions

统一请求为 `{ "type": "...", "payload": { ... } }`。`payload` 键的具体校验见下表或 [service.js](../js/workbench/service.js)。

| `type` | `payload` | 行为 |
| --- | --- | --- |
| `record` | `date, c1, c2, c3, replace?` | 记录三卡余额（元，可为小数到分）；同日期已有不同余额时必须 `replace: true` 才覆盖，完全相同余额直接成功 |
| `deleteRecord` | `date` | 删除该日期余额行 |
| `plan` | `date, income` | 为 `date` 所属周期生成/保存分配、预测、依据和引擎版本；`income` 须大于 0 的整数元；已有余额记录的周期不能重新生成，周期不可重叠 |
| `settings` | `accountProfiles?, cardTypes?, cycleDay?, theme?, cardFrost?` | 更新卡资料、三卡类别（`I`/`II`）、周期收入日 1–31、主题 `light/dark/system`、卡面雾化整数 `0–32`（默认 16） |
| `engine` | `id` | `auto` 恢复自动选择；否则必须为已注册引擎 id 并切到手动模式 |
| `widget` | `id?, title, type, source, fields` | 新增/按 id 更新声明式视图，规则见 [模型、视图与 AI 建议](plugins.md) |
| `removeWidget` | `id` | 移除自定义视图 |
| `advice` | `items` | 发布 1–5 条 AI 建议，保留最新 4 条，规则见 [模型、视图与 AI 建议](plugins.md) |
| `removeAdvice` | `id` | 移除一条 AI 建议 |
| `clearAdvice` | 无要求 | 清空 AI 建议 |
| `restore` | 备份对象 | 校验并完整替换当前工作区；校验失败不写入；建议先导出备份 |

仅接受上述类型；旧文档中的 `demo`、`clearDemo` 等演示动作已不属于当前服务端 API。

成功响应为 200 工作区包络。动作由网页或 MCP 发起时都会更新同一模式/场景工作区。

### POST /api/import/preview

请求体为完整新版备份 JSON（`schemaVersion: 2`）。服务端使用与 `restore` 相同的校验但**不写入**，返回：

```json
{ "cycles": 12, "observations": 305, "widgets": 2 }
```

### GET /api/forecast/trend

查询参数（省略时 `scale=day`、`range=1m`）：

- `scale`: `day | week | month | year | overview`
- `range`: `1w | 1m | 3m | 6m | 1y | 3y | 5y | 10y | all`

无效尺度或范围返回 400。响应：

```json
{
  "scale": "day",
  "points": [
    {
      "date": "2026-12-23",
      "end": "2026-12-24",
      "actual": null,
      "observed": 6419,
      "todayObserved": 6419,
      "currentObserved": 6419,
      "observedDays": 1,
      "days": 1,
      "current": true,
      "forecast": {
        "center": 5900,
        "band25": [4200, 7600],
        "band50": [3000, 9000],
        "band75": [1800, 11000],
        "band95": [500, 16000]
      }
    }
  ],
  "samples": 180,
  "asOf": "2026-12-23"
}
```

以上数值仅示意结构；实际响应全部为实时计算。`actual` 只给已完成历史周期的实际合计；`currentObserved/todayObserved` 是当前已记录部分；`forecast` 仅当前及未来周期有值，样本不足时可为 `null`。详见 [预测、趋势与模型可靠性](forecast-design.md)。

### GET /api/exports

| `kind` | Content-Type | 内容 |
| --- | --- | --- |
| `backup` | JSON | `state` 原始备份对象，包含 schemaVersion、设置、周期、余额、视图与 AI 建议 |
| `observations` | `text/csv; charset=utf-8`（带 BOM） | 每日余额、合计与期间净变化 CSV |
| `cycles` | CSV | 周期计划、资金与实际净变化 |
| `scores` | CSV | 完整周期预测与实际、误差、80%/95% 命中 |
| `ai` | JSON | `format: trisave-analysis, version: 3, unit: CNY-cent`，含周期、预测、回测、模型比较、储蓄表现、预测摘要、实时信号、可靠性与近期 AI 建议 |
| `report` | `text/html; charset=utf-8` | 可打印中文分析报告，金额显示为元 |
| 其他/缺省 | 400 JSON | `未知导出格式` |

CSV 与 AI 数据包仅用于导出/分析，当前不支持作为恢复导入；恢复只接受 `backup` 的 schemaVersion 2 JSON。

### GET /api/integrations

响应示例：

```json
{
  "command": "C:\\Program Files\\nodejs\\node.exe",
  "args": ["D:\\apps\\trisave\\mcp-server.js", "--mode=development", "--scenario=workspace"],
  "tools": ["get_workbench", "get_analysis", "get_savings_analysis", "get_model_review", "get_forecast", "get_forecast_trend", "get_view_catalog", "list_views", "remove_view", "preview_allocation", "record_balance", "publish_widget", "publish_advice"],
  "status": {
    "connected": true,
    "activeSessions": 1,
    "ttlMs": 15000,
    "checkedAt": "2026-12-23T07:44:46.671Z",
    "server": { "name": "trisave", "version": "2.1.0", "transport": "stdio" },
    "sessions": [
      {
        "pid": 12345,
        "clientName": "AI 客户端名称",
        "clientVersion": "1.2.3",
        "protocolVersion": "2025-06-18",
        "transport": "stdio",
        "connectedAt": "2026-12-23T07:44:46.665Z",
        "lastSeenAt": "2026-12-23T07:44:49.668Z",
        "lastMethod": "tools/list"
      }
    ]
  }
}
```

示例中的盘符只是说明：`command` 来自运行当前服务的 `process.execPath`，`args[0]` 来自当前发布的 `__dirname`，`--mode/--scenario` 来自本次启动参数；三者都由 `GET /api/integrations` 实时返回，源码没有写死 `D:\work\...` 或某台机器的路径。移动/复制发布包并从新位置启动后，配置会自动指向新目录与新 Node 可执行文件；不同模式/场景显示对应参数。

### MCP 真实连接心跳

- `mcp-server.js` 独立进程完成一次带 id 的 `initialize` 后，在当前模式/场景的数据目录下创建 `.mcp-sessions/<pid>-<随机 id>.json`；`status` 只读取与当前 HTTP 服务相同目录，因此不同工作区/场景状态互不混淆。
- 服务每 **3000 ms** 重写心跳（临时文件 + 重命名），保持 `lastSeenAt` 新鲜；收到后续带 id 的 RPC 时同步更新 `lastSeenAt` 与 `lastMethod`。
- 读取时超过 **15000 ms** 未更新的会话视为过期并删除；损坏/正在替换的文件忽略。客户端 stdin 关闭、进程退出、`SIGINT`/`SIGTERM` 时立即删除会话文件。
- `connected` 仅当至少一个活动会话存在；`activeSessions` 等于活动会话数。服务端或网页都不内置/伪造 AI 连接。
- 设置页每 3 秒轮询此接口；未连接显示琥珀色「MCP 未连接」，已连接显示绿色脉冲点与「MCP 已连接」，异常显示红色状态。也可以不通过页面，直接把 `command + args` 配置到支持 MCP 的客户端。

## 2. MCP 协议

入口为项目根目录 `mcp-server.js`，使用 **stdio 换行分隔 JSON-RPC 2.0**（每行一条消息，非 LSP Content-Length 帧）。

```powershell
node mcp-server.js --mode=development --scenario=stress
node mcp-server.js                       # 默认 production / workspace
```

- CLI 支持 `--mode=development|production`（或 `TRISAVE_MODE`），默认 `production`；`--scenario=workspace|stress`，默认 `workspace`，`stress` 仅开发模式允许。发布包仅允许 production。数据根目录可用 `TRISAVE_DATA_DIR` 指定。
- `initialize` 接受协议版本 `2025-06-18`、`2025-03-26`、`2024-11-05`；请求不在列表时返回最新 `2025-06-18`。响应 `serverInfo = { name: "trisave", version: "2.1.0" }`，声明 `tools/resources/prompts` 能力。
- 支持 `ping`、`tools/list`、`tools/call`、`resources/list`、`resources/read`、`prompts/list`、`prompts/get`。
- 通知（无 `id`）返回空且不输出；缺少/非法 JSON 返回解析错误 `-32700`，未知方法 `-32601`，未知资源/提示词 `-32602`。
- `tools/call` 成功返回 `{ content: [{ type: "text", text: JSON.stringify(result) }] }`；业务校验失败返回 `{ isError: true, content: [{ type: "text", text: errorMessage }] }`。

### 工具清单

`tools/list` 返回所有 13 个工具；输入 schema 为 `additionalProperties: false`，未列出的参数会被校验拒绝。除特别说明外金额以分返回，`preview_allocation` 与 `record_balance` 的输入金额使用元。

| 工具 | 输入 | 返回/用途 |
| --- | --- | --- |
| `get_workbench` | 无 | `{ state, report }`：当前完整账本与实时报告 |
| `get_analysis` | 无 | `aiPackage` 字段 + `comparison`：分析数据、可靠性与各模型表现 |
| `get_savings_analysis` | 无 | `{ performance, observations, account, unit }`：长期储蓄表现、余额与卡3资料 |
| `get_model_review` | 无 | `{ scores, coverage80, coverage95, mae, comparison, unit }` |
| `get_forecast` | 无 | `{ brief, cycles, unit }`：明后天/下月摘要、各周期预测与实际 |
| `get_forecast_trend` | 可选 `scale, range` | 同 `/api/forecast/trend`；缺省 `day/1m` |
| `get_view_catalog` | 无 | `{ types, sources, unit: "CNY-cent" }` |
| `list_views` | 无 | 当前自定义视图数组 |
| `remove_view` | `id`（必填） | 移除后的视图数组 |
| `preview_allocation` | `date, income`（必填） | 指定日期所在周期的分配预览，不写入；`income` 为元 |
| `record_balance` | `date, c1, c2, c3` 必填，可选 `replace` 布尔 | 写入/更新余额（元）并返回更新后的完整 `state`；已有不同余额须 `replace: true` |
| `publish_widget` | `title, type, source, fields` 必填，可选 `id` | 发布/按 id 更新视图，返回全部视图数组 |
| `publish_advice` | `items`（1–5 条，每条必填 `text`，可选 `title/category/source`） | 保存并返回 `{ advice: [...] }`（最新 4 条） |

`publish_widget` 接受的声明式配置及校验见 [模型、视图与 AI 建议](plugins.md)。MCP 工具与网页/HTTP 写同一工作区，写入后 `revision` 递增；工具本身不发起转账。

### 资源与提示词

资源：

| URI | 内容 |
| --- | --- |
| `trisave://guide` | `docs/guide.md` 使用与计算口径（Markdown） |
| `trisave://plugins` | `docs/plugins.md` 模型、视图与 AI 建议（Markdown） |
| `trisave://api` | `docs/openapi.json` OpenAPI 3.1（JSON 字符串） |

提示词（`prompts/get` 返回一条 `role: "user"` 文本消息）：

| 名称 | 用途 | 核心流程 |
| --- | --- | --- |
| `review_forecasts` | 复盘预测准确性和误差 | 使用 `get_model_review` 与 `get_forecast` 对比预测/实际、区间命中和版本比较 |
| `analyze_savings` | 分析长期储蓄变化 | 使用 `get_savings_analysis` 分析余额长期变化、回撤、缺口，并区分转账/收益 |
| `plan_allocation` | 预览三卡分配 | 先询问目标日期与资金，再 `preview_allocation`，说明范围与样本限制 |
| `leave_advice` | 生成并发布近期建议 | 先读 `get_workbench/get_model_review`，给 1–4 条克制建议并调用 `publish_advice` |

连接 AI 后可读取工具返回的本地数据；AI 建议文本由外部 AI 生成并保存在工作区，可能被导出/备份。共享 AI 数据包或报告前请检查接收方。

## 3. 备份与模型版本

- 备份 `schemaVersion` 为 2；`state` 包含 `settings`（`cycleDay/theme/cardTypes/cardFrost/accountProfiles`）、`engine`、`engineMode`、`cycles`、`observations`、`widgets` 与 `advice`。
- 恢复会替换工作区，不保留当前工作区中的旧账本；校验失败不会部分写入。
- 缺少 `cardFrost` 的旧备份按默认 16 px 恢复；缺少 `advice` 按空列表恢复。卡霜须为 0–32 整数，主题仅 light/dark/system，三卡类别仅 I/II。
- 旧版 `data/workbench.sqlite`、`data/sancard.db` 或非新版 JSON 不属于此恢复格式，不会自动导入。
- MCP 与 HTTP 端点版本为 `2.1.0`；浏览器图表缩放/轮播和历史记录属于前端功能，不改变 API 金额单位或预测口径。
