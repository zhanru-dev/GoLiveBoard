# report — redesigned UI specification

**Layout and change:** Event header, distinct registration/confirmed/attended/peak, average and expected target, time series with numeric data view, interactions/poll/incident. Real report availability and CSV.

**Reference:** `screenshots/desktop/report.png`, `screenshots/mobile/report.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

**v1.1 correction:** Keep the report eligibility guard, disabled explanation and original data semantics. See `REVISION-v1.1.md`.

## Original source audit (verbatim)

# 单场报告

路由 `/events/[eventId]/report` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28app%29/events/%5BeventId%5D/report/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

活动结束后核对报名、真实出席、互动和故障。

**主要操作。** 读注册/确认/出席、峰值和均值、观众时间线和事件统计；展开数据表、下载 CSV。

**适用身份与场景。** 工作区成员包括 Analyst 都能读和导出。

**字段和业务含义。** Registered 是报名人数；Confirmed 是已确认地址；Attended 依实际心跳；Peak 是分钟最高并发，Average 含窗口内无人分钟；预计到场是另一分母。

**成功、失败与去向。** 未有最终报告时展示对应缺省态；完整报告含图表的等价数值和 CSV；返回事件导航。

**状态与限制。** 注册不等于实际出席，百分比取决于报名或预期目标；未结束的活动没有最终结算。按活动与当前工作区授权访问。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 有历史数据的报告 | Manager（演示） | /events/[eventId]/report | [desktop · 有历史数据的报告](../screenshots/desktop/report-main-Manager-desktop.png) · [mobile · 有历史数据的报告](../screenshots/mobile/report-main-Manager-mobile.png) |
| 尚未结束 | Manager（演示） | /events/[eventId]/report | [desktop · 尚未结束](../screenshots/desktop/report-early-Manager-desktop.png) · [mobile · 尚未结束](../screenshots/mobile/report-early-Manager-mobile.png) |
| 现场走完后的最终报告 | Manager（演示） | /events/[eventId]/report | [desktop · 现场走完后的最终报告](../screenshots/desktop/report-final-Manager-desktop.png) · [mobile · 现场走完后的最终报告](../screenshots/mobile/report-final-Manager-mobile.png) |
| 完整纵向页面，用于审核首屏以外的分区 | Manager（演示） | /events/[eventId]/report | [desktop · 完整纵向页面，用于审核首屏以外的分区](../screenshots/desktop/report-full-Manager-desktop.png) · [mobile · 完整纵向页面，用于审核首屏以外的分区](../screenshots/mobile/report-full-Manager-mobile.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 有历史数据的报告 | Report: Customer conference · Registration · Audience · Interaction · Incidents · Polls · Which session was most useful? | Launch Control Prepare and check · Operations room Run it live · Report After it ends · Public page (opens in a new tab) What attendees see · Audit trail Every change · Download CSV · Show the figures · Launch Control · Operations room · Report · Public page (opens in a new tab) · Audit trail |
| 尚未结束 | 同前 | ← Launch Control |
| 现场走完后的最终报告 | Report: Autumn product launch · Which session is most useful? | 见前列状态 |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### report-page

区域：Report、{notYet ? "No report yet" : "The report could not be loaded"}、Report: {event.title}、Registration、Audience、Interaction、Incidents、Polls、{poll.question}。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| ← Launch Control | href={`/events/${eventId}`} | [report-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/report-page.tsx#L56) |
| Download CSV | onClick={onDownload} · disabled={downloading} | [report-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/report-page.tsx#L125) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| 读取或按配置调用 | `/events/${eventId}/report` | [report-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/report-page.tsx#L34) |
| download.mutate | report.data.event.slug | [report-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/report-page.tsx#L82) |

### event-tabs

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| {content} | href={href} | [event-tabs.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-tabs.tsx#L114) |

### minute-chart

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Show the figures | 查看所属组件的受控值或嵌套触发器 | [minute-chart.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/charts/minute-chart.tsx#L144) |

### stream-after-end


| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| 读取或按配置调用 | `/events/${eventId}/stream/after-end` | [stream-after-end.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/stream-after-end.tsx#L31) |

### stop-stream

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Stop the {backup ? "backup stream" : "stream"} at {provider.name} (opens in a new tab) | href={provider.stopUrl} | [stop-stream.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/stop-stream.tsx#L55) |

## 服务端与测试证据

[reports.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/reports/reports.controller.ts) · [workspace-reports.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/reports/workspace-reports.controller.ts) · [events.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/events/events.controller.ts)

| 对应源码测试（本轮未执行完整套件） | 定位 |
|---|---|
| lists the closed polls with their answers | [report-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/report-page.test.tsx#L84) |
| shows the funnel, the audience, the interaction and the incidents | [report-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/report-page.test.tsx#L100) |
| says when attendees watched the backup stream, beside the incidents, in order (FR-ST-5) | [report-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/report-page.test.tsx#L131) |
| lists a time on the backup stream without any incident | [report-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/reports/report-page.test.tsx#L164) |
| names each page plainly and describes what it is for | [event-tabs.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-tabs.test.tsx#L10) |
| links the report only once the event has ended, and says so before | [event-tabs.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-tabs.test.tsx#L30) |
| keeps to the titles on a phone, but still says why the report waits | [event-tabs.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-tabs.test.tsx#L50) |
| marks the current stage | [event-tabs.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-tabs.test.tsx#L62) |
| is one image, named and summarised for assistive technology | [minute-chart.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/charts/minute-chart.test.tsx#L15) |
| says one viewer, not one viewers | [minute-chart.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/charts/minute-chart.test.tsx#L32) |
| offers the same figures as a table | [minute-chart.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/charts/minute-chart.test.tsx#L52) |
| says so when there is nothing yet | [minute-chart.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/charts/minute-chart.test.tsx#L71) |
| knows no other host, and no lookalike | [stream-provider.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/stream-provider.test.ts#L32) |

## 弹窗、菜单与展开区的源码定位

同一模板可被多个业务触发器复用；此表补充不一定有独立截图的分支。

|类型|标题或动态标签|源码|
|---|---|---|
|summary|Show the figures|[minute-chart.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516/apps/web/src/features/charts/minute-chart.tsx#L144)|

