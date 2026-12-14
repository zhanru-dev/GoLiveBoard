# account — redesigned UI specification

**Layout and change:** Narrow settings sections password and MFA; Demo restrictions, setup/verify/one-time recovery/disable states. Use real secure forms and QR from existing service, no secrets in reference.

**Reference:** `screenshots/desktop/account.png`, `screenshots/mobile/account.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

## Original source audit (verbatim)

# 个人账号安全

路由 `/settings/account` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28app%29/settings/account/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

已登录员工管理自己的密码与双重认证。

**主要操作。** 提供当前密码和新密码；启用认证器需扫描二维码或录入密钥，再用验证码确认；保存一次性恢复码，可关闭二步验证。

**适用身份与场景。** 员工只管理本人的安全设置；演示身份有额外限制。

**字段和业务含义。** 当前密码验证本人；新密码、认证器验证码和恢复码含义不同，后两者不进入本包。

**成功、失败与去向。** 启用分设置/验证/一次性恢复码；关闭也需证明本人，错误仍停留原步骤。

**状态与限制。** 演示身份限制修改；二步验证密钥、二维码和恢复码都属机密。更改密码保留本会话并使其他会话失效。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 密码与双重认证 | Owner | /settings/account | [desktop · 密码与双重认证](../screenshots/desktop/account-main-Owner-desktop.png) · [mobile · 密码与双重认证](../screenshots/mobile/account-main-Owner-mobile.png) |
| 已开启二步验证 | Owner | /settings/account | [desktop · 已开启二步验证](../screenshots/desktop/account-enabled-Owner-desktop.png) · [mobile · 已开启二步验证](../screenshots/mobile/account-enabled-Owner-mobile.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 密码与双重认证 | Account · Change password · Two-step verification | Current password · Show Show password · New password · Set up two-step verification |
| 已开启二步验证 | 同前 | Code from your authenticator app · Your password · Turn off two-step verification |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### account-page

区域：Account、Change password、Two-step verification、Two-step verification is on。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Set up two-step verification | onClick={() =&gt; { setFormError(""); start.mutate(); }} · disabled={start.isPending} | [account-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/account/account-page.tsx#L131) |
| {submitLabel} | onSubmit={(event) =&gt; void onSubmit(event)} | [account-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/account/account-page.tsx#L220) |
| Code from your authenticator app | 查看所属组件的受控值或嵌套触发器 | [account-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/account/account-page.tsx#L227) |
| Your password | 查看所属组件的受控值或嵌套触发器 | [account-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/account/account-page.tsx#L234) |
| {submitLabel} | type=submit · disabled={isSubmitting} | [account-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/account/account-page.tsx#L240) |
| Copy the codes | onClick={() =&gt; { void copy(); }} · type=button | [account-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/account/account-page.tsx#L282) |
| I have kept them | onClick={onDone} · type=button | [account-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/account/account-page.tsx#L290) |
| {changed ? ( &lt;Alert role="status"&gt; &lt;AlertDescription&gt; Your password has been changed.… Change password | onSubmit={(event) =&gt; void onSubmit(event)} | [account-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/account/account-page.tsx#L332) |
| Current password | 查看所属组件的受控值或嵌套触发器 | [account-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/account/account-page.tsx#L347) |
| New password | 查看所属组件的受控值或嵌套触发器 | [account-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/account/account-page.tsx#L353) |
| Change password | type=submit · disabled={isSubmitting} | [account-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/account/account-page.tsx#L360) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| POST | "/me/two-step/setup" | [account-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/account/account-page.tsx#L84) |
| POST | "/me/two-step/disable" | [account-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/account/account-page.tsx#L109) |
| POST | "/me/two-step/confirm" | [account-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/account/account-page.tsx#L167) |
| PUT | "/me/password" | [account-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/account/account-page.tsx#L321) |

## 服务端与测试证据

[auth.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/auth/auth.controller.ts)

| 对应源码测试（本轮未执行完整套件） | 定位 |
|---|---|
| shows who is signed in, and changes the password | [account-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/account/account-page.test.tsx#L36) |
| shows a wrong current password beside its field | [account-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/account/account-page.test.tsx#L61) |
| checks the new password's length before sending it | [account-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/account/account-page.test.tsx#L90) |
| says the demo's shared accounts keep their passwords | [account-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/account/account-page.test.tsx#L104) |
