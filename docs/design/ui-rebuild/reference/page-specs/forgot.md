# forgot — redesigned UI specification

**Layout and change:** Auth shell, email and unified receipt; no account enumeration. Link back to sign-in.

**Reference:** `screenshots/desktop/forgot.png`, `screenshots/mobile/forgot.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

## Original source audit (verbatim)

# 请求密码重置

路由 `/forgot-password` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28auth%29/forgot-password/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

忘记员工密码时申请一次性邮件链接。

**主要操作。** 提交邮箱，再去邮箱查收；可返回登录。

**适用身份与场景。** 未登录或忘记员工密码的人。

**字段和业务含义。** 邮箱是投递地址，回执不说明账号存在性。

**成功、失败与去向。** 提交完成后查看收件箱或垃圾邮件，实际链接进入 reset-password。

**状态与限制。** 提交成功使用统一反馈，用户不能由此判断某地址是否注册；无邮件时检查垃圾邮件。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 请求重置邮件 | 访客 | /forgot-password | [mobile · 请求重置邮件](../screenshots/mobile/forgot-main-Guest-mobile.png) · [desktop · 请求重置邮件](../screenshots/desktop/forgot-main-Guest-desktop.png) |
| 统一发送回执 | 访客 | /forgot-password | [mobile · 统一发送回执](../screenshots/interactions/forgot-sent-Guest-mobile.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 请求重置邮件 | Reset your password | GoLiveBoard · Email address · Email me a reset link |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### forgot-password-form

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Email me a reset link | onSubmit={(event) =&gt; void onSubmit(event)} | [forgot-password-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/forgot-password-form.tsx#L53) |
| Email address | type=email | [forgot-password-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/forgot-password-form.tsx#L60) |
| Email me a reset link | type=submit · disabled={isSubmitting} | [forgot-password-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/forgot-password-form.tsx#L67) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| POST | "/auth/password-reset/request" | [forgot-password-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/forgot-password-form.tsx#L30) |

## 服务端与测试证据

[auth.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/auth/auth.controller.ts) · [email-events.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/mail/email-events.controller.ts)

按模块检查服务端用例：[auth.int.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/auth/auth.int.test.ts) · [password-change.int.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/auth/password-change.int.test.ts) · [email-events.int.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/mail/email-events.int.test.ts)。
