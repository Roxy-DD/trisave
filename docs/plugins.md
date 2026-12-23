# 模型、视图与 AI 建议

## 1. 模型注册与版本

模型入口为 [js/workbench/engines/index.js](../js/workbench/engines/index.js)。通过 `registerEngine(engine)` 注册唯一的 `id`、`version`、`label` 和 `recommend(context)`。历史周期保存实际使用的模型版本，不应覆盖已有版本；需要升级算法时注册新版本，以便回测和复现。

当前内置模型共享自适应净流量算法，仅时间权重不同：

| 模型 id | 版本 | 名称 | 特点 |
| --- | --- | --- | --- |
| `adaptive-1` | 1.0.0 | 自适应净流量模型 | 较长的近期衰减窗口（权重基 0.85），默认模型 |
| `recent-1` | 1.0.0 | 近期加权模型 | 更偏近期表现（权重基 0.65） |

`recommend(context)` 的上下文包含 `state`、`income`、`start`、`end`，金额使用整数分，区间结束日不包含在周期内。返回 `{ plan, forecast, evidence }`：

- `plan` 必须包含非负整数 `c1`、`c2`、`c3`，`c1 >= 1`，三者之和等于收入。
- `forecast` 包含 `center`、`low80`、`high80`、`low95`、`high95`、`samples`，须满足整数与非递减边界。
- `evidence` 保存分配依据供页面解释。

新增模型应仅使用目标周期开始前的数据做历史回测，先通过现有测试、覆盖率与误差比较验证再启用。不能把未来余额泄漏到训练数据。

### 自动与手动模式

- `state.engineMode` 为 `'auto'` 或 `'manual'`，当前默认 `auto`。
- 自动模式在生成新计划时使用 `chooseEngine` 比较所有已注册模型的完整回测：至少 5 期、当前平均绝对误差大于 0 且最佳模型误差低于当前模型的 95% 时才切换；否则保持当前模型。
- 手动模式可在模型分析中指定模型；点击「恢复自动选择」或发送 `engine` 动作 `{ "id": "auto" }` 恢复自动。
- `report.comparison` 每次重新计算各模型在同一批完整周期上的预测误差、80% 区间命中与样本数；`state.engine` 和旧周期中保存的引擎版本不会被覆盖。
- 模型可靠性（尚待验证/参考性有限/参考性中等/参考性较好）由真实回测实时计算，阈值见 [预测、趋势与模型可靠性](forecast-design.md)。

## 2. 声明式展示视图

MCP 的 `publish_widget` 或「模型分析 → 添加视图」发布声明式配置，保存在 `state.widgets`。支持的类型和数据源：

| `type` | 展示 |
| --- | --- |
| `table` | 最近 20 条表格，最新记录在前 |
| `line` | 折线图，支持与其他图一样的通用缩放/平移 |
| `bar` | 柱状图，支持通用缩放/平移 |
| `metric` | 最新一条记录的单个指标 |

| `source` | 可用字段 |
| --- | --- |
| `observations` | `date、c1、c2、c3、total、netChange` |
| `cycles` | `start、income、c1、c2、c3、net` |
| `scores` | `start、actual、center、hit80、hit95` |

示例：

```json
{
  "title": "储蓄卡余额",
  "type": "line",
  "source": "observations",
  "fields": ["date", "c3"]
}
```

校验规则（`service.js validateWidget`）：

- `title` 必填，去除首尾空白后不超过 80 字符。
- `type` 必须是上述四种之一；`source` 必须是上述三种之一。
- `fields` 为 1–6 个服务端允许字段（保存时去重）；类型/来源不匹配会被拒绝。
- `id` 可省略自动生成，传入已有 id 会更新对应视图；只保存配置数据，不执行用户或 AI 生成的代码。
- 图表最多取该来源最近 40 条记录绘制，表格取最近 20 条；折线/柱状图建议把 `date` 或 `start` 放在 `fields` 中作为横轴标签。
- 配置校验通过后由前端内置渲染器绘制，金额字段（服务端保存为分）在图上换算为元。当前界面没有任意脚本/自定义 JSX 插件机制。

MCP 工具：

- `get_view_catalog`：读取类型、数据源、允许字段和单位 `CNY-cent`。
- `list_views`：列出 `state.widgets`。
- `publish_widget`：发布或按 id 更新视图。
- `remove_view`：按 id 移除视图，不删除余额或周期记录。

界面中的添加/设置/移除视图与这些 MCP 工具操作同一个工作区。新增数据源或渲染类型时，需要同时扩展 `validateWidget`、MCP catalog、前端类型与 `PluginWidget` 渲染器。

## 3. 总览「模型观察」

总览右侧模型观察与「本期分配」等高，展示内容包括：

1. **程序实时模型信号**（`report.signals`）：由 [service.js](../js/workbench/service.js) 的 `report()` 根据最新余额、周期计划、预测摘要、回测和储蓄变化计算。信号数据包含 `kind`、`title`、`text`、`action`、`confidence`，事实和建议中的数值随工作区变化，不是写死文案。
2. **外部 AI 顾问建议**（`report.advice` / `state.advice`）：只有通过 MCP `publish_advice` 或 HTTP `advice` 动作发布的建议才出现，并带 AI 顾问标识、来源与时间。

轮播行为、暂停、键盘/读屏与减少动态效果见 [图表、轮播与缩放](charts.md)。

模型信号是规则/模板对模型数值与事实的组织；内置程序**不调用任何大模型**。AI 建议内容是外部 AI 基于其读取数据生成的文本，不代表本工作台模型或收益保证。

## 4. AI 建议 `publish_advice`

外部 AI 客户端可在 MCP 中调用 `publish_advice`，每次提交 1–5 条：

```json
{
  "items": [
    {
      "title": "预留下周大额支出",
      "category": "预算",
      "text": "下周计划支出较多，可以提前从备用卡中留出相应额度。",
      "source": "我的 AI 助手"
    }
  ]
}
```

实时提交校验（`newAdvice`）：

| 字段 | 规则 | 省略时 |
| --- | --- | --- |
| `title` | 字符串，去除空白后 1–40 字符 | `分析建议` |
| `text` | 必填字符串，去除空白后 1–160 字符 | 拒绝 |
| `category` | `消费、预算、储蓄、风险、综合` 之一 | `综合` |
| `source` | 字符串，去除空白后 1–30 字符 | `AI` |

- 新建议插入在最前，工作区最多保留最新 **4** 条，较早的自动淘汰；每条生成 `advice-` 前缀 id 与 ISO `createdAt`。
- 恢复备份时允许已保存建议更长（标题至多 60、正文至多 600、来源至多 40 字符），最多 4 条且 id 不重复。
- 建议只是外部 AI 的分析，不保证准确或收益，也不能替代用户判断；不要提交敏感凭据、银行密码或与账本无关的个人数据。
- 总览轮播中可单条移除：HTTP `POST /api/actions` 使用 `removeAdvice`（payload `{"id":"..."}`）或 `clearAdvice` 清空；MCP 目前仅提供发布，移除通过界面或 HTTP 完成。
- MCP 提示词 `leave_advice` 提供生成并发布近期消费、预算或储蓄建议的参考流程。

## 5. 隐私与后续导入

财务数据保存在本地工作区，但已连接的 MCP 客户端可读取工具返回的账本、分析、余额和预测数据；AI 建议正文及来源会保存在工作区并进入备份。请只授权可信客户端。

当前导入恢复仅支持 `schemaVersion = 2` 的新版 JSON 工作区。银行 PDF、通用 CSV、微信/支付宝账单仍需独立解析、去重、转账匹配后再映射到规范数据；缺失与歧义应显式保留，不能用推测填成确定事实。
