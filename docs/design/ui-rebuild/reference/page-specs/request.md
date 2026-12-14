# request — redesigned UI specification

**Layout and change:** Auth shell; open signup CTA vs request form and submitted receipt. Not team invite and not approval.

**Reference:** `screenshots/desktop/request.png`, `screenshots/mobile/request.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

## Original source audit (verbatim)

# 申请平台邀请码

路由 `/request-invite` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28auth%29/request-invite/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

注册受限时，尚无工作区的人联系平台管理员申请准入。

**主要操作。** 填写申请表；管理员在平台页处理；开放注册部署直接提供注册入口。

**适用身份与场景。** 无平台邀请码的潜在组织者；已获准者走注册。

**字段和业务含义。** 申请人姓名、邮箱和可选用途说明给平台人员做决定。

**成功、失败与去向。** 开放注册显示直接创建入口；受限部署提交后等待人工处理，不能在此自行批准。

**状态与限制。** 提交不等于获准或登录；收件人应等待邮件。与工作区团队邀请、活动报名邀请是三套机制。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 开放注册时无需邀请码 | 访客 | /request-invite | [desktop · 开放注册时无需邀请码](../screenshots/desktop/request-main-Guest-desktop.png) · [mobile · 开放注册时无需邀请码](../screenshots/mobile/request-main-Guest-mobile.png) |
| 受限部署，申请平台邀请码 | 访客 | /request-invite | [desktop · 受限部署，申请平台邀请码](../screenshots/desktop/request-gated-Guest-desktop.png) · [mobile · 受限部署，申请平台邀请码](../screenshots/mobile/request-gated-Guest-mobile.png) |
| 申请提交回执 | 访客 | /request-invite | [desktop · 申请提交回执](../screenshots/interactions/request-submitted-Guest-desktop.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 开放注册时无需邀请码 | Ask for an invite code | Create your workspace · GoLiveBoard |
| 受限部署，申请平台邀请码 | 同前 | Your name · Email address · What will you use GoLiveBoard for? (optional) · Website · Ask for a code |
| 申请提交回执 | 同前 | Back to the start |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### page

区域：Ask for an invite code。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Create your workspace | href=/sign-up | [page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28auth%29/request-invite/page.tsx#L21) |

### request-invite-form

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Back to the start | href=/ | [request-invite-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/request-invite-form.tsx#L53) |
| Creating a workspace here is by invitation. Tell us who you are, and the code comes by email once your request… | onSubmit={(event) =&gt; void onSubmit(event)} | [request-invite-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/request-invite-form.tsx#L62) |
| Your name | 查看所属组件的受控值或嵌套触发器 | [request-invite-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/request-invite-form.tsx#L74) |
| Email address | type=email | [request-invite-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/request-invite-form.tsx#L80) |
| What will you use GoLiveBoard for? (optional) | 查看所属组件的受控值或嵌套触发器 | [request-invite-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/request-invite-form.tsx#L88) |
| input | type=text | [request-invite-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/request-invite-form.tsx#L100) |
| Ask for a code | type=submit · disabled={isSubmitting} | [request-invite-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/request-invite-form.tsx#L112) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| POST | "/auth/invite-requests" | [request-invite-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/request-invite-form.tsx#L40) |

## 服务端与测试证据

[admin.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/admin/admin.controller.ts) · [email-events.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/mail/email-events.controller.ts)

| 对应源码测试（本轮未执行完整套件） | 定位 |
|---|---|
| asks for a code, and says where it will come | [request-invite-form.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/request-invite-form.test.tsx#L23) |
| keeps the robots' field out of sight and out of the tab order | [request-invite-form.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/request-invite-form.test.tsx#L60) |
| checks the name and address before sending | [request-invite-form.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/request-invite-form.test.tsx#L71) |
