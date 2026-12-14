# unsubscribe — redesigned UI specification

**Layout and change:** Focused event-specific reminder confirmation with failure/invalid/success variants; does not cancel registration.

**Reference:** `screenshots/desktop/unsubscribe.png`, `screenshots/mobile/unsubscribe.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

## Original source audit (verbatim)

# 邮件提醒退订

路由 `/reminders/unsubscribe` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28public%29/reminders/unsubscribe/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

收件人从提醒邮件取消该活动的后续提醒。

**主要操作。** 持链接确认退订并阅读结果。

**适用身份与场景。** 持本活动邮件链接的收件人。

**字段和业务含义。** 退订凭据标识要停止提醒的对象，不代表员工登录凭据。

**成功、失败与去向。** 必须确认提交；重复或无效链接由服务端判断；报名和观看资格独立。

**状态与限制。** 这只改变提醒偏好，不等同取消报名或删除账号；缺少令牌时按钮不可用，失效时显示错误。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 无退订链接 | 访客 | /reminders/unsubscribe | [desktop · 无退订链接](../screenshots/desktop/unsubscribe-main-Guest-desktop.png) · [mobile · 无退订链接](../screenshots/mobile/unsubscribe-main-Guest-mobile.png) |
| 无效退订链接的反馈 | 访客 | /reminders/unsubscribe | [desktop · 无效退订链接的反馈](../screenshots/interactions/unsubscribe-invalid-Guest-desktop.png) · [mobile · 无效退订链接的反馈](../screenshots/interactions/unsubscribe-invalid-Guest-mobile.png) |
| 真实测试提醒邮件，可确认退订 | 访客 | /reminders/unsubscribe | [desktop · 真实测试提醒邮件，可确认退订](../screenshots/desktop/unsubscribe-valid-Guest-desktop.png) · [mobile · 真实测试提醒邮件，可确认退订](../screenshots/mobile/unsubscribe-valid-Guest-mobile.png) |
| 提醒偏好已更新 | 访客 | /reminders/unsubscribe | [desktop · 提醒偏好已更新](../screenshots/interactions/unsubscribe-success-Guest-desktop.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 无退订链接 | Stop reminders | 见前列状态 |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### unsubscribe-form

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Stop reminders | onClick={() =&gt; void stop()} · disabled={token === "" ／／ state === "busy"} | [unsubscribe-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/unsubscribe-form.tsx#L40) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| POST | "/public/reminders/unsubscribe" | [unsubscribe-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/unsubscribe-form.tsx#L22) |

## 服务端与测试证据

[audience.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/attendees/audience.controller.ts) · [public.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/attendees/public.controller.ts) · [email-events.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/mail/email-events.controller.ts)

| 对应源码测试（本轮未执行完整套件） | 定位 |
|---|---|
| stops reminders on a click, not on opening the link | [unsubscribe-form.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/unsubscribe-form.test.tsx#L16) |
