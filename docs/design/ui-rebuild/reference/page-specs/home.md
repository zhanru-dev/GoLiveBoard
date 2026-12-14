# home — redesigned UI specification

**Layout and change:** Editorial product hero + live readiness example, three operational phases, actual demo/create/sign-in/engineering links. Use real product text and CTA gating. No customer metrics.

**Reference:** `screenshots/desktop/home.png`, `screenshots/mobile/home.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

## Original source audit (verbatim)

# 产品首页

路由 `/` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

访客判断工具能否帮助团队在开播前判断风险，或带着平台邀请码进入。

**主要操作。** 先选择试用共享工作区或注册；也可登录、阅读实现说明。

**适用身份与场景。** 员工/组织者试用入口；邀请准入是另一条初始路径。

**字段和业务含义。** 示例分数是解释用数字，进入工作区后以实际活动评分为准。

**成功、失败与去向。** 试用失败可重试；持码者前往创建工作区，已有成员前往登录。

**状态与限制。** 示例评分、功能说明与 CTA 是产品说明；真实活动状态在登录后的工作区读取。演示登录成功进入 Events，失败保留原页面。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 首页，试用和邀请码入口 | 访客 | / | [mobile · 首页，试用和邀请码入口](../screenshots/mobile/home-main-Guest-mobile.png) · [desktop · 首页，试用和邀请码入口](../screenshots/desktop/home-main-Guest-desktop.png) |
| 未匹配的全站路径，框架 404 | 访客 | 未匹配路径（框架 404） | [desktop · 未匹配的全站路径，框架 404](../screenshots/interactions/home-global404-Guest-desktop.png) · [mobile · 未匹配的全站路径，框架 404](../screenshots/interactions/home-global404-Guest-mobile.png) |
| 完整纵向页面，用于审核首屏以外的分区 | 访客 | / | [mobile · 完整纵向页面，用于审核首屏以外的分区](../screenshots/mobile/home-full-Guest-mobile.png) · [desktop · 完整纵向页面，用于审核首屏以外的分区](../screenshots/desktop/home-full-Guest-desktop.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 首页，试用和邀请码入口 | Know your event is ready before you go live. · ONE EVENT, START TO FINISH · Everything a live event needs, in one board · A score with reasons · Outages caught in seconds · The room, live · Who gets in · Questions, sorted · Reports, an audit trail and signed webhooks · See it run a launch. | Try the demo · Create your workspace · Critical checks · Confirm captions provider open · blocking 0/25 · Mark as ready（禁用） |
| 未匹配的全站路径，框架 404 | 404 · This page could not be found. | 见前列状态 |
| 完整纵向页面，用于审核首屏以外的分区 | 同前 | I have an invite code |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### page

区域：Know your event is ready before you go live.、See it run a launch.。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| GoLiveBoard | href=/ | [page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/page.tsx#L37) |
| Product | href=#features | [page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/page.tsx#L45) |
| How it works | href=#how | [page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/page.tsx#L48) |
| Docs | href={DOCS} | [page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/page.tsx#L51) |
| How it&apos;s built | href=/how-its-built | [page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/page.tsx#L54) |
| Sign in | href=/sign-in | [page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/page.tsx#L59) |
| Create your workspace | href=/sign-up | [page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/page.tsx#L98) |
| {secondLabel} | href={secondHref} | [page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/page.tsx#L105) |
| Create your workspace | href=/sign-up | [page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/page.tsx#L137) |
| {label} | href={href} | [page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/page.tsx#L195) |

### launch-preview

区域：ONE EVENT, START TO FINISH。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| input | onChange={(event) =&gt; { setCriticalDone(event.target.checked); setReady(false); }} · type=checkbox | [launch-preview.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/landing/launch-preview.tsx#L120) |
| {ready ? "Ready" : "Mark as ready"} | onClick={() =&gt; { setReady(true); }} · type=button · disabled={blockers &gt; 0 ／／ ready} | [launch-preview.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/landing/launch-preview.tsx#L181) |

### try-demo-button

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| {pending ? "Opening the demo…" : "Try the demo"} {arrow ? &lt;ArrowRight aria-hidden="true" className="size-4" /&gt;… | onClick={() =&gt; void signIn()} · type=button · disabled={pending} | [try-demo-button.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/landing/try-demo-button.tsx#L19) |

### demo-sign-in

区域：Just looking?。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Try the demo | onClick={() =&gt; void signIn()} · type=button · disabled={pending} | [demo-sign-in.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/demo-sign-in.tsx#L56) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| POST | "/auth/demo" | [demo-sign-in.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/demo-sign-in.tsx#L24) |
| router.replace | "/events" | [demo-sign-in.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/demo-sign-in.tsx#L25) |

## 服务端与测试证据

[demo.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/demo/demo.controller.ts) · [auth.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/auth/auth.controller.ts)

| 对应源码测试（本轮未执行完整套件） | 定位 |
|---|---|
| introduces the product with one main heading | [page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/page.test.tsx#L11) |
| offers sign-up and sign-in outside the demo, and no demo | [page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/page.test.tsx#L23) |
| puts the demo first in demo mode, and sign-up by invitation beside it | [page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/page.test.tsx#L33) |
| starts at 72 with one hard blocker, so the event cannot be marked ready | [launch-preview.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/landing/launch-preview.test.tsx#L14) |
| clears the blocker when the critical task is ticked, then moves to Ready | [launch-preview.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/landing/launch-preview.test.tsx#L25) |
| goes back to Configuring when the task is unticked | [launch-preview.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/landing/launch-preview.test.tsx#L38) |
| adds up to 100 points, as rule version 1 does | [readiness-preview.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/landing/readiness-preview.test.ts#L6) |
| scores 72 with the critical task open, which blocks Ready | [readiness-preview.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/landing/readiness-preview.test.ts#L12) |
| scores 98, not 100, once it is done: 10 of 12 tasks give 8 of 10 points | [readiness-preview.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/landing/readiness-preview.test.ts#L16) |
| signs in to the demo with one click and opens the events | [demo-sign-in.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/demo-sign-in.test.tsx#L13) |
| explains a refusal and lets the visitor try again | [demo-sign-in.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/demo-sign-in.test.tsx#L31) |
