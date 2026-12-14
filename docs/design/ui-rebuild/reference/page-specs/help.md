# help — redesigned UI specification

**Layout and change:** Searchable help sections grouped by task; retain all actual guidance and existing destinations.

**Reference:** `screenshots/desktop/help.png`, `screenshots/mobile/help.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

## Original source audit (verbatim)

# 工作区帮助

路由 `/help` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28app%29/help/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

新成员了解术语、角色与活动操作顺序。

**主要操作。** 浏览帮助条目和站内入口，返回相应实际功能页操作。

**适用身份与场景。** 所有工作区成员；说明某能力不意味着该成员有写权限。

**字段和业务含义。** 按准备、直播、复盘等分区解释术语、适用条件和页面。

**成功、失败与去向。** 通过实际功能入口完成业务，本页没有服务端状态切换。

**状态与限制。** 参考信息不授予额外权限；最终状态由活动和服务端规则决定。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 工作区帮助与功能 | Manager（演示） | /help | [mobile · 工作区帮助与功能](../screenshots/mobile/help-main-Manager-mobile.png) · [desktop · 工作区帮助与功能](../screenshots/desktop/help-main-Manager-desktop.png) |
| 完整纵向页面，用于审核首屏以外的分区 | Manager（演示） | /help | [desktop · 完整纵向页面，用于审核首屏以外的分区](../screenshots/desktop/help-full-Manager-desktop.png) · [mobile · 完整纵向页面，用于审核首屏以外的分区](../screenshots/mobile/help-full-Manager-mobile.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 工作区帮助与功能 | Everything GoLiveBoard does · 1 Before: get it ready · Readiness score · Checklist · Who can register · Stream checks · Backup stream · Sample streams for testing · Holding slate · Invitations to an event · Recurring events · 2 During: run it live · Operations room · Incidents · Chat and Q&A · AI triage · Live polls · 3 After: learn from it · Report · Reports across events · Audit trail · 4 Your workspace · Team and roles · Webhooks · Attendee privacy | Search the features |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### help-page

区域：Everything GoLiveBoard does、{index + 1} {group.title}、{feature.name}。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| e.g. webhook, invite, report | onChange={(event) =&gt; { setQuery(event.target.value); }} · value={query} · id={searchId} · type=search | [help-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/help/help-page.tsx#L33) |

## 服务端与测试证据

[events.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/events/events.controller.ts)

| 对应源码测试（本轮未执行完整套件） | 定位 |
|---|---|
| lists everything without a query | [help-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/help/help-page.test.tsx#L9) |
| finds features by their keywords and words, all of them | [help-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/help/help-page.test.tsx#L13) |
| gives the sample streams for testing, with their links (the owner's newcomer test) | [help-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/help/help-page.test.tsx#L27) |
| narrows the map as the visitor types, and says how many it found | [help-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/help/help-page.test.tsx#L40) |
