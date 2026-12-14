# reports — redesigned UI specification

**Layout and change:** Workspace range filter, aggregate summary, monthly chart and numeric table, events links. Preserve actual date window and no-results/error behaviour.

**Reference:** `screenshots/desktop/reports.png`, `screenshots/mobile/reports.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

## Original source audit (verbatim)

# 跨场报告

路由 `/reports` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28app%29/reports/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

工作区员工在一个日期区间比较已结束的活动。

**主要操作。** 设定日期区间、读取摘要和按月数据、打开单场报告。

**适用身份与场景。** 各工作区员工查看本租户汇总。

**字段和业务含义。** 起止日期限定统计窗口；Totals、按月数据、活动条目分别回答规模、趋势和明细。

**成功、失败与去向。** 时间筛选提交才生效；区间错误不能查询；没有结束活动时读空态。

**状态与限制。** 区间无数据、非法日期和请求失败应区分；每个工作区独立。图表和等价表格用于不同阅读场景。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 工作区报告 | Manager（演示） | /reports | [desktop · 工作区报告](../screenshots/desktop/reports-main-Manager-desktop.png) · [mobile · 工作区报告](../screenshots/mobile/reports-main-Manager-mobile.png) |
| 受控 503，统计请求失败 | Manager（演示） | /reports | [desktop · 受控 503，统计请求失败](../screenshots/interactions/reports-error-Manager-desktop.png) · [mobile · 受控 503，统计请求失败](../screenshots/interactions/reports-error-Manager-mobile.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 工作区报告 | Reports · In total · By month · Events | From · To · Show · Download CSV · Show the figures · Customer conference · Spring partner webinar |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### overview-page

区域：Reports、In total、By month、Events。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| From To Show | onSubmit={(submitted) =&gt; { submitted.preventDefault(); if (valid) { setSpan({ from, to }); } }} | [overview-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/overview-page.tsx#L92) |
| Input | onChange={(change) =&gt; { setDraft((current) =&gt; ({ ...current, from: change.target.value, })); }} · value={from} · id={fromId} · type=date | [overview-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/overview-page.tsx#L103) |
| Input | onChange={(change) =&gt; { setDraft((current) =&gt; ({ ...current, to: change.target.value })); }} · value={to} · id={toId} · type=date | [overview-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/overview-page.tsx#L117) |
| Show | type=submit · disabled={!valid} | [overview-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/overview-page.tsx#L126) |
| Download CSV | onClick={onDownload} · disabled={downloading} | [overview-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/overview-page.tsx#L167) |
| see your events | href=/events | [overview-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/overview-page.tsx#L180) |
| {event.title} | href={`/events/${event.id}/report`} | [overview-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/overview-page.tsx#L244) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| 读取或按配置调用 | `/reports/overview${query}` | [overview-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/overview-page.tsx#L59) |
| download.mutate | overview.data | [overview-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/overview-page.tsx#L142) |

### month-bars

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Show the figures | 查看所属组件的受控值或嵌套触发器 | [month-bars.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/month-bars.tsx#L126) |

## 服务端与测试证据

[reports.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/reports/reports.controller.ts) · [workspace-reports.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/reports/workspace-reports.controller.ts)

| 对应源码测试（本轮未执行完整套件） | 定位 |
|---|---|
| shows the totals, the months and each event, linked to its report | [overview-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/overview-page.test.tsx#L77) |
| asks for the span chosen, and shows the span it has meanwhile | [overview-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/overview-page.test.tsx#L98) |
| does not ask for a span that ends before it starts | [overview-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/overview-page.test.tsx#L119) |
| says so when no event completed in the span | [overview-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/overview-page.test.tsx#L132) |
| draws a bar a month, summarised in words and as a table | [month-bars.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/month-bars.test.tsx#L9) |
| says when there is nothing to show | [month-bars.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/month-bars.test.tsx#L31) |
| names a month in English | [month-bars.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/month-bars.test.tsx#L44) |

## 弹窗、菜单与展开区的源码定位

同一模板可被多个业务触发器复用；此表补充不一定有独立截图的分支。

|类型|标题或动态标签|源码|
|---|---|---|
|summary|Show the figures|[month-bars.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516/apps/web/src/features/reports/month-bars.tsx#L126)|

