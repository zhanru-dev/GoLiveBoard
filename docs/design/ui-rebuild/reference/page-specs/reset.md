# reset — redesigned UI specification

**Layout and change:** Auth shell, new password + confirmation; invalid/missing/used links give recoverable notice; actual token stays in fragment and secure reset mechanism.

**Reference:** `screenshots/desktop/reset.png`, `screenshots/mobile/reset.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

## Original source audit (verbatim)

# 设置新密码

路由 `/reset-password` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28auth%29/reset-password/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

持短期邮件链接的员工替换密码。

**主要操作。** 填写新密码并确认提交；成功后回登录。

**适用身份与场景。** 员工持有找回链接；无须现有登录会话。

**字段和业务含义。** 新密码用于之后的登录；片段里的令牌不回显。

**成功、失败与去向。** 无令牌不能提交；成功后去 sign-in；旧会话需重新认证。

**状态与限制。** 链接片段只在客户端使用；无链接、过期和已使用是不同于输入校验的故障。重置后既有员工会话被吊销。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 无重置链接 | 访客 | /reset-password | [desktop · 无重置链接](../screenshots/desktop/reset-main-Guest-desktop.png) · [mobile · 无重置链接](../screenshots/mobile/reset-main-Guest-mobile.png) |
| 收到有效邮件链接，可设新密码 | 访客 | /reset-password | [desktop · 收到有效邮件链接，可设新密码](../screenshots/desktop/reset-valid-Guest-desktop.png) · [mobile · 收到有效邮件链接，可设新密码](../screenshots/mobile/reset-valid-Guest-mobile.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 无重置链接 | Choose a new password | New password · Show Show password · Set new password（禁用） · GoLiveBoard |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### reset-password-form

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Sign in | href=/sign-in | [reset-password-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/reset-password-form.tsx#L52) |
| Set new password | onSubmit={(event) =&gt; void onSubmit(event)} | [reset-password-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/reset-password-form.tsx#L61) |
| New password | 查看所属组件的受控值或嵌套触发器 | [reset-password-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/reset-password-form.tsx#L68) |
| Set new password | type=submit · disabled={isSubmitting ／／ token === ""} | [reset-password-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/reset-password-form.tsx#L75) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| POST | "/auth/password-reset/confirm" | [reset-password-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/reset-password-form.tsx#L36) |

## 服务端与测试证据

[auth.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/auth/auth.controller.ts)

按模块检查服务端用例：[auth.int.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/auth/auth.int.test.ts) · [password-change.int.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/auth/password-change.int.test.ts)。
