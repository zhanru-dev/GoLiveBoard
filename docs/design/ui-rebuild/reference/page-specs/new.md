# new — redesigned UI specification

**Layout and change:** Workspace form + next steps context, date/time and zone together, expected attendance, local DST issue and recovery. Draft creation only; existing server validation authoritative.

**Reference:** `screenshots/desktop/new.png`, `screenshots/mobile/new.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

## Original source audit (verbatim)

# 创建活动

路由 `/events/new` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28app%29/events/new/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

组织者安排活动和对外展示的信息。

**主要操作。** 输入标题、说明、起止、时区、预期人数等表单项并保存；处理夏令时重复或不存在的本地时刻。

**适用身份与场景。** Owner/Manager 拥有创建能力；成功后由原角色继续准备。

**字段和业务含义。** Starts/Ends 是选定时区的墙钟时间；时区用于显示及处理夏令时；Expected attendance 用作后续比较分母。

**成功、失败与去向。** 无效跨度、歧义时间须处理；创建成功获得 id、公开 slug 和 Draft，随后配置报名。

**状态与限制。** 起止顺序、字段长度和可写角色均受约束；成功创建 Draft 并进入 Launch Control。Analyst 无创建权限。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 创建表单 | Manager（演示） | /events/new | [desktop · 创建表单](../screenshots/desktop/new-main-Manager-desktop.png) · [mobile · 创建表单](../screenshots/mobile/new-main-Manager-mobile.png) |
| 秋季时钟回拨，重复时刻的排期表单 | Manager（演示） | /events/new | [desktop · 秋季时钟回拨，重复时刻的排期表单](../screenshots/interactions/new-dst-Manager-desktop.png) · [mobile · 秋季时钟回拨，重复时刻的排期表单](../screenshots/interactions/new-dst-Manager-mobile.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 创建表单 | New event | Title · Description · Starts · Ends · Time zone · Expected attendance · Create event |
| 秋季时钟回拨，重复时刻的排期表单 | Starts: 01:30 happens twice in Europe/London | The first 01:30 (UTC+01:00) · The second 01:30 (UTC+00:00) |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### new-event-page

区域：New event。


| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| POST | "/events" | [new-event-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/new-event-page.tsx#L33) |
| create.mutateAsync | toEventFields(values) | [new-event-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/new-event-page.tsx#L59) |
| router.push | `/events/${event.id}` | [new-event-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/new-event-page.tsx#L63) |

### event-form

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| {zones.map((zone) =&gt; ( &lt;option key={zone} value={zone}&gt; {zone} &lt;/option&gt; ))} {owners === undefined ? null : ( … | onSubmit={(event) =&gt; void submit(event)} | [event-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-form.tsx#L80) |
| Title | 查看所属组件的受控值或嵌套触发器 | [event-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-form.tsx#L88) |
| Description | 查看所属组件的受控值或嵌套触发器 | [event-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-form.tsx#L93) |
| Starts | type=datetime-local | [event-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-form.tsx#L104) |
| Ends | type=datetime-local | [event-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-form.tsx#L110) |
| Time zone | 查看所属组件的受控值或嵌套触发器 | [event-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-form.tsx#L130) |
| Expected attendance | onChange={(change) =&gt; { // Only digits get in: "1,500" or "1 500" pasted is 1500. change.target.value = digitsOnly(change.ta… | [event-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-form.tsx#L141) |
| Owner | 查看所属组件的受控值或嵌套触发器 | [event-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-form.tsx#L162) |
| {submitLabel} | type=submit · disabled={isSubmitting} | [event-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-form.tsx#L175) |

### occurrence-choice

区域：{label} : {time} happens twice in {timeZone}。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| input | value=earlier · type=radio | [occurrence-choice.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/occurrence-choice.tsx#L31) |
| input | value=later · type=radio | [occurrence-choice.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/occurrence-choice.tsx#L35) |

## 服务端与测试证据

[events.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/events/events.controller.ts)

| 对应源码测试（本轮未执行完整套件） | 定位 |
|---|---|
| sends the times as UTC instants of the chosen zone, with an idempotency key | [new-event-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/new-event-page.test.tsx#L29) |
| retries with the same key after a failure, so nothing is created twice | [new-event-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/new-event-page.test.tsx#L58) |
| checks that the end is after the start before sending | [new-event-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/new-event-page.test.tsx#L81) |
| refuses a time the clocks skip | [new-event-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/new-event-page.test.tsx#L98) |
