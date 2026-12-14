# audit — redesigned UI specification

**Layout and change:** Workspace immutable audit table, filter Who/Action/From/Before. Preserve cursor pagination and detailed change values; table can scroll locally on mobile.

**Reference:** `screenshots/desktop/audit.png`, `screenshots/mobile/audit.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

## Original source audit (verbatim)

# 工作区审计

路由 `/audit` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28app%29/audit/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

员工追查谁在工作区什么时候执行了何种改变。

**主要操作。** 浏览审计项，使用页面提供的过滤、分页或详情控件；结合对象和时间核对操作。

**适用身份与场景。** 当前工作区成员；事件级审计使用另一路由。

**字段和业务含义。** Who、Action、From、Before 决定查询；时间、发起者、对象、前后值还原一次改变。

**成功、失败与去向。** 查询失败可见错误；更多结果按游标加载，不修改历史。

**状态与限制。** 属于历史记录浏览，不能从此处撤销写入；列表范围源于当前员工会话。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 工作区审计记录 | Manager（演示） | /audit | [mobile · 工作区审计记录](../screenshots/mobile/audit-main-Manager-mobile.png) · [desktop · 工作区审计记录](../screenshots/desktop/audit-main-Manager-desktop.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 工作区审计记录 | Audit trail | Who · Action · From · Before · Search |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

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

[audit.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/audit/audit.controller.ts)

| 对应源码测试（本轮未执行完整套件） | 定位 |
|---|---|
| lists who did what, with the change, and pages by cursor | [audit-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/audit/audit-page.test.tsx#L42) |
| searches by who, action and time | [audit-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/audit/audit-page.test.tsx#L81) |
| shows the API's refusal of a search | [audit-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/audit/audit-page.test.tsx#L113) |
