# public — redesigned UI specification

**Layout and change:** Editorial event info and registration, privacy + reminders; open/domain/invite-only, unified submitted response, confirmed account, closed/cancelled/archived. Keep exact event eligibility and privacy.

**Reference:** `screenshots/desktop/public.png`, `screenshots/mobile/public.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

## Original source audit (verbatim)

# 公开活动与报名

路由 `/e/[slug]` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28public%29/e/%5Bslug%5D/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

访客先确认时间、主办内容和注册资格；已确认观众从这里去观看。

**主要操作。** 阅读时间/时区、说明和隐私条款，提交姓名、邮箱、提醒偏好；邮件确认后可进入观看页及管理个人登记。

**适用身份与场景。** 访客看报名；已验证且属于本场的观众看身份面板。

**字段和业务含义。** slug 是公开定位，内部 eventId 是员工定位；姓名/邮箱、隐私同意版本、是否接收提醒分别影响报名和邮件。

**成功、失败与去向。** 开放、域名、邀请制表单提示不同；同意后收到统一回执；演示邮件在本浏览器的 inbox 中。

**状态与限制。** Draft/Archived 不公开；配置、Ready、Live 开放报名；Ended/Cancelled 关闭。按 PUBLIC、精确域名或受邀邮箱控制，提交回执不泄露资格。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 开放域名报名 | 访客 | /e/[slug] | [mobile · 开放域名报名](../screenshots/mobile/public-main-Guest-mobile.png) · [desktop · 开放域名报名](../screenshots/desktop/public-main-Guest-desktop.png) |
| 结束后报名关闭 | 访客 | /e/[slug] | [desktop · 结束后报名关闭](../screenshots/desktop/public-ended-Guest-desktop.png) · [mobile · 结束后报名关闭](../screenshots/mobile/public-ended-Guest-mobile.png) |
| 归档活动不可公开访问 | 访客 | /e/[slug] | [mobile · 归档活动不可公开访问](../screenshots/mobile/public-not-found-Guest-mobile.png) · [desktop · 归档活动不可公开访问](../screenshots/desktop/public-not-found-Guest-desktop.png) |
| 报名已提交，查演示邮箱 | 本场已验证观众／处于验证流程 | /e/[slug] | [desktop · 报名已提交，查演示邮箱](../screenshots/interactions/public-submitted-Attendee-desktop.png) |
| 已确认观众，观看与自助管理 | 本场已验证观众／处于验证流程 | /e/[slug] | [desktop · 已确认观众，观看与自助管理](../screenshots/desktop/public-verified-Attendee-desktop.png) · [mobile · 已确认观众，观看与自助管理](../screenshots/mobile/public-verified-Attendee-mobile.png) |
| 已取消，不能登记 | 访客 | /e/[slug] | [desktop · 已取消，不能登记](../screenshots/desktop/public-cancelled-Guest-desktop.png) · [mobile · 已取消，不能登记](../screenshots/mobile/public-cancelled-Guest-mobile.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 开放域名报名 | Autumn product launch · Register | Privacy notice (version 2026-11) · Name · Email address · I have read the privacy notice and agree to it. · Remind me a day and an hour before it starts. |
| 结束后报名关闭 | Customer conference | 见前列状态 |
| 归档活动不可公开访问 | 404 · This page could not be found. | 见前列状态 |
| 报名已提交，查演示邮箱 | 同前 | Open the demo inbox |
| 已确认观众，观看与自助管理 | 同前 | Go to the event: stream, chat and questions · Sign out of this event |
| 已取消，不能登记 | Winter workshop | 见前列状态 |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### page

区域：{event.title}、Register。


| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| loadEvent | slug | [page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28public%29/e/%5Bslug%5D/page.tsx#L23) |
| loadEvent | slug | [page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28public%29/e/%5Bslug%5D/page.tsx#L55) |
| getAttendeeMe | slug | [page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28public%29/e/%5Bslug%5D/page.tsx#L59) |

### attendee-panel

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Go to the event: stream, chat and questions | href={`/e/${slug}/watch`} | [attendee-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/attendee-panel.tsx#L35) |

### public-ui

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| button | 查看所属组件的受控值或嵌套触发器 | [public-ui.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/public-ui.tsx#L23) |
| input | id={id} | [public-ui.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/public-ui.tsx#L51) |

### privacy-notice

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Privacy notice (version {version} ) | 查看所属组件的受控值或嵌套触发器 | [privacy-notice.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/privacy-notice.tsx#L11) |

### registration-form

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Open the demo inbox | href=/demo-inbox | [registration-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/registration-form.tsx#L109) |
| Register | onSubmit={(event) =&gt; void submit(event)} | [registration-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/registration-form.tsx#L120) |
| consent | type=checkbox | [registration-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/registration-form.tsx#L147) |
| remindersOptIn | type=checkbox | [registration-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/registration-form.tsx#L165) |

## 服务端与测试证据

[audience.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/attendees/audience.controller.ts) · [public.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/attendees/public.controller.ts) · [email-events.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/mail/email-events.controller.ts) · [events.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/events/events.controller.ts)

| 对应源码测试（本轮未执行完整套件） | 定位 |
|---|---|
| hydrates without a mismatch when the browser names the zone differently from the server | [event-time.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/event-time.test.tsx#L44) |
| registers with the notice version and consent, and says the same whatever the outcome | [registration-form.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/registration-form.test.tsx#L38) |
| asks for consent before sending anything | [registration-form.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/registration-form.test.tsx#L71) |
| points a demo visitor to the demo inbox | [registration-form.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/registration-form.test.tsx#L89) |
| shows the API's field errors next to their fields | [registration-form.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/registration-form.test.tsx#L104) |

## 弹窗、菜单与展开区的源码定位

同一模板可被多个业务触发器复用；此表补充不一定有独立截图的分支。

|类型|标题或动态标签|源码|
|---|---|---|
|summary|Privacy notice (version {version})|[privacy-notice.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516/apps/web/src/features/public/privacy-notice.tsx#L11)|

