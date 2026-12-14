# signin — redesigned UI specification

**Layout and change:** Auth shell, one focused form, optional MFA challenge/recovery code, forgot/sign-up/demo links. Actual next, authentication and errors stay intact.

**Reference:** `screenshots/desktop/signin.png`, `screenshots/mobile/signin.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

## Original source audit (verbatim)

# 员工登录

路由 `/sign-in` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28auth%29/sign-in/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

已注册的工作区成员恢复工作。观众使用其活动邮件入口。

**主要操作。** 邮箱、密码；账号启用二步验证时输入认证器或恢复码。还有忘记密码、注册、试用入口。

**适用身份与场景。** 未验证员工；开启 MFA 的账号多出二次凭据。

**字段和业务含义。** 邮箱定位身份，密码为第一因素，认证器或一次性恢复码是第二因素；next 是登录后目的地。

**成功、失败与去向。** 凭据/验证码错误留在表单并定位错误；成功恢复员工侧登录；访客演示绕过注册进入共享租户。

**状态与限制。** 成功建立员工会话，返回安全的站内 next 或事件列表；凭据错误、限流、二步验证要求要分别处理。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 员工登录 | 访客 | /sign-in | [mobile · 员工登录](../screenshots/mobile/signin-main-Guest-mobile.png) · [desktop · 员工登录](../screenshots/desktop/signin-main-Guest-desktop.png) |
| 二步认证挑战；密码框遮盖 | 访客 | /sign-in | [desktop · 二步认证挑战；密码框遮盖](../screenshots/interactions/signin-second-factor-Guest-desktop.png) · [mobile · 二步认证挑战；密码框遮盖](../screenshots/interactions/signin-second-factor-Guest-mobile.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 员工登录 | Sign in · Just looking? | GoLiveBoard · Try the demo · Email address · Password · Show Show password · Forgotten your password? · Create an account |
| 二步认证挑战；密码框遮盖 | 同前 | Code from your authenticator app |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### demo-sign-in

区域：Just looking?。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Try the demo | onClick={() =&gt; void signIn()} · type=button · disabled={pending} | [demo-sign-in.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/demo-sign-in.tsx#L56) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| POST | "/auth/demo" | [demo-sign-in.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/demo-sign-in.tsx#L24) |
| router.replace | "/events" | [demo-sign-in.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/demo-sign-in.tsx#L25) |

### sign-in-form

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| {askCode ? ( &lt;FormField label="Code from your authenticator app" autoComplete="one-ti… {isSubmitting ? "Signin… | onSubmit={(event) =&gt; void onSubmit(event)} | [sign-in-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-in-form.tsx#L62) |
| Email address | type=email | [sign-in-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-in-form.tsx#L69) |
| Password | 查看所属组件的受控值或嵌套触发器 | [sign-in-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-in-form.tsx#L76) |
| Code from your authenticator app | 查看所属组件的受控值或嵌套触发器 | [sign-in-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-in-form.tsx#L83) |
| {isSubmitting ? "Signing in…" : "Sign in"} | type=submit · disabled={isSubmitting} | [sign-in-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-in-form.tsx#L92) |
| Forgotten your password? | href=/forgot-password | [sign-in-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-in-form.tsx#L96) |
| Create an account | href=/sign-up | [sign-in-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-in-form.tsx#L99) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| POST | "/auth/sign-in" | [sign-in-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-in-form.tsx#L36) |
| router.replace | safeNext(searchParams.get("next")) | [sign-in-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-in-form.tsx#L40) |

## 服务端与测试证据

[auth.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/auth/auth.controller.ts)

| 对应源码测试（本轮未执行完整套件） | 定位 |
|---|---|
| signs in to the demo with one click and opens the events | [demo-sign-in.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/demo-sign-in.test.tsx#L13) |
| explains a refusal and lets the visitor try again | [demo-sign-in.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/demo-sign-in.test.tsx#L31) |
| signs in and opens the app | [sign-in-form.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-in-form.test.tsx#L22) |
| shows the API's message when the credentials are wrong | [sign-in-form.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-in-form.test.tsx#L41) |
| checks the email address before sending anything | [sign-in-form.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-in-form.test.tsx#L69) |
| asks for the app's code once the password is right, then sends it | [sign-in-form.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-in-form.test.tsx#L103) |
