# accept — redesigned UI specification

**Layout and change:** Auth shell, invited workspace, target identity and role. New account vs existing match/invalid link; preserve identity binding and real branching.

**Reference:** `screenshots/desktop/accept.png`, `screenshots/mobile/accept.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

## Original source audit (verbatim)

# 接受团队邀请

路由 `/invitations/accept` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28auth%29/invitations/accept/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

受邀员工加入特定工作区。

**主要操作。** 先预览工作区、角色和目标邮箱；已有账号使用匹配身份，首次加入者设置姓名和密码。

**适用身份与场景。** 接受团队成员身份，不是观众报名。

**字段和业务含义。** 预览给出工作区、预期邮箱和授予角色；新用户提供姓名与密码。

**成功、失败与去向。** 目标员工已存在和未注册看到不同表单；失败可以请 Owner 重新发邀请。

**状态与限制。** 链接缺失、过期、撤销或身份不匹配无法加入；成功进入或切换到受邀工作区。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 无邀请链接 | 访客 | /invitations/accept | [desktop · 无邀请链接](../screenshots/desktop/accept-main-Guest-desktop.png) · [mobile · 无邀请链接](../screenshots/mobile/accept-main-Guest-mobile.png) |
| 受邀新成员可创建账号并加入 | 访客 | /invitations/accept | [desktop · 受邀新成员可创建账号并加入](../screenshots/desktop/accept-valid-Guest-desktop.png) · [mobile · 受邀新成员可创建账号并加入](../screenshots/mobile/accept-valid-Guest-mobile.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 无邀请链接 | Join a workspace | GoLiveBoard |
| 受邀新成员可创建账号并加入 | 同前 | Your name · Choose a password · Show Show password · Create account and join |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### accept-invitation

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Sign in | href=/sign-in | [accept-invitation.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/accept-invitation.tsx#L71) |
| Join workspace | onClick={() =&gt; { accept.mutate(); }} · disabled={accept.isPending} | [accept-invitation.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/accept-invitation.tsx#L119) |
| Create account and join | onSubmit={(event) =&gt; void onSubmit(event)} | [accept-invitation.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/accept-invitation.tsx#L154) |
| Your name | 查看所属组件的受控值或嵌套触发器 | [accept-invitation.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/accept-invitation.tsx#L161) |
| Choose a password | 查看所属组件的受控值或嵌套触发器 | [accept-invitation.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/accept-invitation.tsx#L167) |
| Create account and join | type=submit · disabled={isSubmitting} | [accept-invitation.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/accept-invitation.tsx#L174) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| POST | "/team-invitations/preview" | [accept-invitation.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/accept-invitation.tsx#L41) |
| POST | "/team-invitations/accept" | [accept-invitation.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/accept-invitation.tsx#L113) |
| POST | "/team-invitations/accept" | [accept-invitation.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/auth/accept-invitation.tsx#L143) |

## 服务端与测试证据

[workspace.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/workspaces/workspace.controller.ts) · [auth.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/auth/auth.controller.ts)

按模块检查服务端用例：[team.int.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/workspaces/team.int.test.ts) · [auth.int.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/auth/auth.int.test.ts) · [password-change.int.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/auth/password-change.int.test.ts)。
