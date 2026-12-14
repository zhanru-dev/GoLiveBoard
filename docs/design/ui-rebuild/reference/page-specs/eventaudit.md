# eventaudit — redesigned UI specification

**Layout and change:** Same audit component with event context and eventId filter; no cross-tenant substitution.

**Reference:** `screenshots/desktop/eventaudit.png`, `screenshots/mobile/eventaudit.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

**v1.1 correction:** Retain event navigation descriptions, current stage and disabled reasons. See `REVISION-v1.1.md`.

## Original source audit (verbatim)

# 单场审计

路由 `/events/[eventId]/audit` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28app%29/events/%5BeventId%5D/audit/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

追踪一场活动的操作，例如切换状态、变更检查和审核。

**主要操作。** 阅读限定该 eventId 的审计记录和事件导航；返回准备、运营或报告。

**适用身份与场景。** 员工仅能看本租户中的该场活动。

**字段和业务含义。** 活动标识限定查询；Who/Action/时间段在该范围再筛选。

**成功、失败与去向。** 由事件导航进入；无法读取活动时不能把其他工作区记录代入。

**状态与限制。** 同一审计组件带 eventId 过滤；不代表工作区所有操作。越工作区不可读。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 单场审计 | Manager（演示） | /events/[eventId]/audit | [desktop · 单场审计](../screenshots/desktop/eventaudit-main-Manager-desktop.png) · [mobile · 单场审计](../screenshots/mobile/eventaudit-main-Manager-mobile.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 单场审计 | Audit trail: Autumn product launch | Launch Control Prepare and check · Operations room Run it live · Public page (opens in a new tab) What attendees see · Audit trail Every change · Who · Action · From · Before · Search · Launch Control · Operations room · Public page (opens in a new tab) · Audit trail |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### event-audit-page

区域：{event.data === undefined ? "Audit trail" : `Audit trail: ${event.data.title}`}。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| ← Launch Control | href={`/events/${eventId}`} | [event-audit-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/audit/event-audit-page.tsx#L29) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| 读取或按配置调用 | `/events/${eventId}` | [event-audit-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/audit/event-audit-page.tsx#L24) |

### event-tabs

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| {content} | href={href} | [event-tabs.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-tabs.tsx#L114) |

### audit-page

区域：Audit trail。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Filters | onSubmit={(event) =&gt; { event.preventDefault(); setFilters(draft); }} | [audit-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/audit/audit-page.tsx#L89) |
| Anyone {(members.data ?? []).map((member) =&gt; ( &lt;option key={member.userId} value={member.use… | onChange={(event) =&gt; { setDraft({ ...draft, actorId: event.target.value }); }} · value={draft.actorId} · id=audit-actor | [audit-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/audit/audit-page.tsx#L99) |
| event.transitioned | onChange={(event) =&gt; { setDraft({ ...draft, action: event.target.value.trim() }); }} · value={draft.action} · id=audit-action | [audit-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/audit/audit-page.tsx#L117) |
| Input | onChange={(event) =&gt; { setDraft({ ...draft, from: event.target.value }); }} · value={draft.from} · id=audit-from · type=datetime-local | [audit-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/audit/audit-page.tsx#L128) |
| Input | onChange={(event) =&gt; { setDraft({ ...draft, to: event.target.value }); }} · value={draft.to} · id=audit-to · type=datetime-local | [audit-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/audit/audit-page.tsx#L139) |
| Search | type=submit | [audit-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/audit/audit-page.tsx#L148) |
| Load more | onClick={() =&gt; void entries.fetchNextPage()} · disabled={entries.isFetchingNextPage} | [audit-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/audit/audit-page.tsx#L190) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| 读取或按配置调用 | "/workspace/members" | [audit-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/audit/audit-page.tsx#L66) |
| 读取或按配置调用 | `/audit-entries?${search(filters, eventId, pageParam)}` | [audit-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/audit/audit-page.tsx#L76) |

## 服务端与测试证据

[audit.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/audit/audit.controller.ts) · [events.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/events/events.controller.ts)

| 对应源码测试（本轮未执行完整套件） | 定位 |
|---|---|
| shows one event's trail as a page of the event, under its tabs and title (the owner's newcomer test) | [event-audit-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/audit/event-audit-page.test.tsx#L14) |
| names each page plainly and describes what it is for | [event-tabs.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-tabs.test.tsx#L10) |
| links the report only once the event has ended, and says so before | [event-tabs.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-tabs.test.tsx#L30) |
| keeps to the titles on a phone, but still says why the report waits | [event-tabs.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-tabs.test.tsx#L50) |
| marks the current stage | [event-tabs.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-tabs.test.tsx#L62) |
| lists who did what, with the change, and pages by cursor | [audit-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/audit/audit-page.test.tsx#L42) |
| searches by who, action and time | [audit-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/audit/audit-page.test.tsx#L81) |
| shows the API's refusal of a search | [audit-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/audit/audit-page.test.tsx#L113) |
