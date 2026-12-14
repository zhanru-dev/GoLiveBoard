# events — redesigned UI specification

**Layout and change:** Workspace list, no aggregate count cards, optional priority row restricted to loaded records, filter bar, status-controlled navigation, no new Dashboard. Mobile horizontal table, no inaccessible actions. Empty/onboarding and Demo warning distinct.

**Reference:** `screenshots/desktop/events.png`, `screenshots/mobile/events.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

**v1.1 correction:** Remove the three aggregate cards; retain real pagination, no invented totals, exact daily 03:00 UK reset copy. See `REVISION-v1.1.md`.

## Original source audit (verbatim)

# 工作区活动列表

路由 `/events` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28app%29/events/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

员工寻找当前需要准备、主持或复盘的活动。

**主要操作。** 按标题、状态、开始日期过滤；有写权限者新建；点活动打开对应工作页面。

**适用身份与场景。** 所有工作区员工；Analyst 不显示 New event。

**字段和业务含义。** 标题用于找活动，状态决定入口，Starts 使用活动时区，Owner 是活动负责人而非当前用户角色。

**成功、失败与去向。** 新租户有入门清单；共享演示有引导；筛选保留在列表，点击行进入准备、直播或报告。

**状态与限制。** 数据仅限活动工作区；Draft、Live、Completed 等行会根据状态选择目标。没有活动、筛选无结果、首次入门和演示引导是不同状态。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 演示活动列表 | Manager（演示） | /events | [desktop · 演示活动列表](../screenshots/desktop/events-main-Manager-desktop.png) · [mobile · 演示活动列表](../screenshots/mobile/events-main-Manager-mobile.png) |
| 新工作区空状态 | Owner | /events | [mobile · 新工作区空状态](../screenshots/mobile/events-empty-Owner-mobile.png) · [desktop · 新工作区空状态](../screenshots/desktop/events-empty-Owner-desktop.png) |
| 只读列表 | Analyst | /events | [mobile · 只读列表](../screenshots/mobile/events-reader-Analyst-mobile.png) · [desktop · 只读列表](../screenshots/desktop/events-reader-Analyst-desktop.png) |
| 展开检索条件 | Manager（演示） | /events | [mobile · 展开检索条件](../screenshots/interactions/events-filter-Manager-mobile.png) |
| 筛选没有匹配活动 | Manager（演示） | /events | [desktop · 筛选没有匹配活动](../screenshots/interactions/events-no-match-Manager-desktop.png) · [mobile · 筛选没有匹配活动](../screenshots/interactions/events-no-match-Manager-mobile.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 演示活动列表 | Events | New event · Search titles · Status · Starting from · Until · Search · Quarterly all-hands · Autumn product launch · Customer conference · Spring partner webinar · Search and filter |
| 新工作区空状态 | Get started with GoLiveBoard | See every feature · Hide this list · Create your first event · Open Launch Control · Invite · Open it · Open the public page · Add a webhook |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### events-page

区域：Events。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| New event | 查看所属组件的受控值或嵌套触发器 | [events-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/events-page.tsx#L23) |
| New event | href=/events/new | [events-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/events-page.tsx#L24) |

### getting-started

区域：Get started with GoLiveBoard。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| See every feature | href=/help | [getting-started.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/onboarding/getting-started.tsx#L110) |
| Hide this list | onClick={() =&gt; { remember(workspaceId, "dismissed"); }} · type=button | [getting-started.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/onboarding/getting-started.tsx#L116) |
| {step.action} (opens in a new tab) | href={step.href} · onClick={onOpen} | [getting-started.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/onboarding/getting-started.tsx#L191) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| 读取或按配置调用 | "/events?limit=100" | [getting-started.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/onboarding/getting-started.tsx#L36) |
| 读取或按配置调用 | "/workspace/members" | [getting-started.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/onboarding/getting-started.tsx#L42) |
| 读取或按配置调用 | "/webhook-endpoints" | [getting-started.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/onboarding/getting-started.tsx#L52) |

### event-filters

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Search and filter | onClick={() =&gt; { setShown(!shown); }} · type=button | [event-filters.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-filters.tsx#L49) |
| All statuses {STATUSES.map((value) =&gt; ( &lt;option key={value} value={value}&gt; {STATUS_LABELS[value]} … Search | onSubmit={apply} · id={formId} | [event-filters.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-filters.tsx#L65) |
| Search titles | onChange={(event) =&gt; { setQ(event.target.value); }} · value={q} | [event-filters.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-filters.tsx#L77) |
| Status | onChange={(event) =&gt; { setStatus(event.target.value as EventStatus ／ ""); }} · value={status} | [event-filters.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-filters.tsx#L84) |
| Starting from | onChange={(event) =&gt; { setFromDay(event.target.value); }} · value={fromDay} · type=date | [event-filters.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-filters.tsx#L98) |
| Until | onChange={(event) =&gt; { setToDay(event.target.value); }} · value={toDay} · type=date | [event-filters.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-filters.tsx#L106) |
| Search | type=submit | [event-filters.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-filters.tsx#L114) |

### events-table

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| {events.isFetchingNextPage ? "Loading…" : "Load more"} | onClick={() =&gt; void events.fetchNextPage()} · disabled={events.isFetchingNextPage} | [events-table.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/events-table.tsx#L102) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| 读取或按配置调用 | listPath(filters, pageParam) | [events-table.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/events-table.tsx#L42) |

## 服务端与测试证据

[events.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/events/events.controller.ts) · [demo.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/demo/demo.controller.ts)

| 对应源码测试（本轮未执行完整套件） | 定位 |
|---|---|
| lists events with their status and start in the event's time zone | [events-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/events-page.test.tsx#L26) |
| loads the next page with the cursor | [events-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/events-page.test.tsx#L45) |
| keeps search and filters behind one button on a phone (the first-use report, December 2026) | [events-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/events-page.test.tsx#L72) |
| searches and filters by status | [events-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/events-page.test.tsx#L90) |
| walks a new Owner through every step, none done yet | [getting-started.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/onboarding/getting-started.test.tsx#L37) |
| stays hidden once hidden, in this browser | [getting-started.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/onboarding/getting-started.test.tsx#L56) |
| is not shown in the demo workspace, which has its own guide | [getting-started.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/onboarding/getting-started.test.tsx#L75) |
| gives a new Owner every step, none done, starting with a first event | [steps.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/onboarding/steps.test.ts#L17) |
| ticks each step from what has really been done | [steps.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/onboarding/steps.test.ts#L32) |
| counts an event as made ready only once it reached Ready | [steps.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/onboarding/steps.test.ts#L52) |
| points at the first event's pages once there is one | [steps.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/onboarding/steps.test.ts#L63) |
| covers whole days in the browser's zone, the last one included | [event-list-filters.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-list-filters.test.ts#L6) |
| crosses the end of a month and a year | [event-list-filters.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-list-filters.test.ts#L13) |
| leaves out an empty end | [event-list-filters.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-list-filters.test.ts#L19) |
