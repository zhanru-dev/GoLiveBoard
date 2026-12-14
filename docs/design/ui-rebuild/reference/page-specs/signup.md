# signup — redesigned UI specification

**Layout and change:** Auth shell, identity fields, platform code shown only when gated; preserve open deployment, limits and invitation request.

**Reference:** `screenshots/desktop/signup.png`, `screenshots/mobile/signup.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

## Original source audit (verbatim)

# 创建工作区

路由 `/sign-up` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28auth%29/sign-up/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

新组织创建首个员工账号及工作区。

**主要操作。** 填写姓名、邮箱、密码；部署开启门槛时还需有效平台邀请码。

**适用身份与场景。** 公网访客，新组织首位成员成为 Owner。

**字段和业务含义。** 姓名面向同事；邮箱用于身份和密码找回；密码受服务端规则约束；平台码只用于准入。

**成功、失败与去向。** 开放部署无邀请码栏；受限部署有码必填；已有邮箱、配额或过期码可导致失败。

**状态与限制。** 成功建立用户、工作区和 Owner 身份；受团队邀请加入现有组织时应走另一条邀请流程。无可用码可请求邀请。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 开放注册 | 访客 | /sign-up | [desktop · 开放注册](../screenshots/desktop/signup-main-Guest-desktop.png) · [mobile · 开放注册](../screenshots/mobile/signup-main-Guest-mobile.png) |
| 要求邀请码的注册表单 | 访客 | /sign-up | [desktop · 要求邀请码的注册表单](../screenshots/desktop/signup-gated-Guest-desktop.png) · [mobile · 要求邀请码的注册表单](../screenshots/mobile/signup-gated-Guest-mobile.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 开放注册 | Create your workspace | Your name · Email address · Password · Show Show password · Create account · Sign in · GoLiveBoard |
| 要求邀请码的注册表单 | 同前 | Invite code · Ask for one |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### sign-up-form

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| sign in | href=/sign-in | [sign-up-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-up-form.tsx#L83) |
| {codeRequired ? ( &lt;FormField label="Invite code" autoComplete="off" spellCheck={false… {codeRequired ? ( &lt;p cl… | onSubmit={(event) =&gt; void onSubmit(event)} | [sign-up-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-up-form.tsx#L93) |
| Invite code | 查看所属组件的受控值或嵌套触发器 | [sign-up-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-up-form.tsx#L101) |
| Ask for one | href=/request-invite | [sign-up-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-up-form.tsx#L113) |
| Your name | 查看所属组件的受控值或嵌套触发器 | [sign-up-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-up-form.tsx#L121) |
| Email address | type=email | [sign-up-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-up-form.tsx#L127) |
| Password | 查看所属组件的受控值或嵌套触发器 | [sign-up-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-up-form.tsx#L134) |
| {isSubmitting ? "Creating your workspace…" : "Create account"} | type=submit · disabled={isSubmitting} | [sign-up-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-up-form.tsx#L141) |
| Sign in | href=/sign-in | [sign-up-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-up-form.tsx#L146) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| POST | "/auth/sign-up" | [sign-up-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-up-form.tsx#L37) |
| POST | "/auth/sign-in" | [sign-up-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-up-form.tsx#L60) |
| router.replace | APP_HOME | [sign-up-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-up-form.tsx#L64) |

## 服务端与测试证据

[auth.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/auth/auth.controller.ts) · [admin.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/admin/admin.controller.ts) · [workspace.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/workspaces/workspace.controller.ts)

| 对应源码测试（本轮未执行完整套件） | 定位 |
|---|---|
| asks for no invite code when none is required | [sign-up-form.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-up-form.test.tsx#L41) |
| sends the invite code when one is required | [sign-up-form.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-up-form.test.tsx#L59) |
| asks for the code before sending anything | [sign-up-form.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-up-form.test.tsx#L76) |
| shows a refused code on the code field | [sign-up-form.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/sign-up-form.test.tsx#L92) |
