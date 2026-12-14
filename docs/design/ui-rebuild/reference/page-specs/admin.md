# admin — redesigned UI specification

**Layout and change:** Independent platform admin: requests and codes separate, MFA reminder, approvals/rejections/creation/revocation confirmation; 404 for non-admin.

**Reference:** `screenshots/desktop/admin.png`, `screenshots/mobile/admin.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

## Original source audit (verbatim)

# 平台准入管理

路由 `/admin/invites` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28app%29/admin/invites/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

部署指定的管理员控制新组织的注册准入。

**主要操作。** 发放带用途、有效期、使用次数的码；撤回未到期码；处理申请并通知申请者。

**适用身份与场景。** 当前部署指定的 platformAdmin，即使 Workspace Owner 也不自动获得。

**字段和业务含义。** 申请者与申请理由、用途标签、可使用次数、有效期、已用次数、是否撤销决定准入。

**成功、失败与去向。** 批准会生成准入途径并通知；拒绝/撤回改变后续可用性。明文码相关视图不作公开样本。

**状态与限制。** 平台级身份按后端配置邮箱判断，与工作区 Owner 独立；无权返回不可用/404。明文码仅在生成时展示。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 平台邀请码管理 | 平台管理员 | /admin/invites | [mobile · 平台邀请码管理](../screenshots/mobile/admin-main-Admin-mobile.png) · [desktop · 平台邀请码管理](../screenshots/desktop/admin-main-Admin-desktop.png) |
| 非平台管理员直接访问 | Manager（演示） | /admin/invites | [mobile · 非平台管理员直接访问](../screenshots/mobile/admin-denied-Manager-mobile.png) · [desktop · 非平台管理员直接访问](../screenshots/desktop/admin-denied-Manager-desktop.png) |
| 待处理申请与签发记录 | 平台管理员 | /admin/invites | [desktop · 待处理申请与签发记录](../screenshots/desktop/admin-queue-Admin-desktop.png) · [mobile · 待处理申请与签发记录](../screenshots/mobile/admin-queue-Admin-mobile.png) |
| 撤回邀请码前确认 | 平台管理员 | /admin/invites | [desktop · 撤回邀请码前确认](../screenshots/interactions/admin-withdraw-Admin-desktop.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 平台邀请码管理 | Invite codes · Requests · New invite code · Codes | Turn on two-step verification · Who it is for · Sign-ups it allows · Works for · Make a code |
| 待处理申请与签发记录 | Requests (1) | Approve the request from Studio Producer · Decline the request from Studio Producer · Withdraw the code for studio-training |
| 撤回邀请码前确认 | Withdraw the code for studio-training? | 见前列状态 |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### invites-page

区域：Invite codes、New invite code、Codes、Code for {made.signUpCode.label}、Requests {waiting.length === 0 ? "" : ` (${String(waiting.length)})`}。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Turn on two-step verification | href=/settings/account | [invites-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.tsx#L101) |
| 1 5 20 No limit 7 days 30 days 90 days No end Make a code | onSubmit={(event) =&gt; void onSubmit(event)} | [invites-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.tsx#L175) |
| Who it is for | 查看所属组件的受控值或嵌套触发器 | [invites-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.tsx#L182) |
| Sign-ups it allows | 查看所属组件的受控值或嵌套触发器 | [invites-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.tsx#L191) |
| Works for | 查看所属组件的受控值或嵌套触发器 | [invites-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.tsx#L197) |
| Make a code | type=submit · disabled={isSubmitting} | [invites-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.tsx#L204) |
| Copy code | onClick={() =&gt; { void copy(); }} · type=button | [invites-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.tsx#L240) |
| Done | onClick={onDone} · type=button | [invites-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.tsx#L248) |
| Withdraw | 查看所属组件的受控值或嵌套触发器 | [invites-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.tsx#L351) |
| {`Withdraw the code for ${code.label}`} | disabled={withdraw.isPending} | [invites-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.tsx#L352) |
| Keep it | 查看所属组件的受控值或嵌套触发器 | [invites-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.tsx#L371) |
| Withdraw | onClick={() =&gt; { withdraw.mutate(); }} | [invites-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.tsx#L372) |
| Answered requests | 查看所属组件的受控值或嵌套触发器 | [invites-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.tsx#L419) |
| {`Approve the request from ${request.name}`} | onClick={() =&gt; { answer.mutate("approve"); }} · disabled={answer.isPending} | [invites-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.tsx#L471) |
| {`Decline the request from ${request.name}`} | onClick={() =&gt; { answer.mutate("decline"); }} · disabled={answer.isPending} | [invites-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.tsx#L481) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| 读取或按配置调用 | "/admin/sign-up-codes" | [invites-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.tsx#L79) |
| POST | "/admin/sign-up-codes" | [invites-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.tsx#L158) |
| POST | `/admin/sign-up-codes/${code.id}/withdraw` | [invites-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.tsx#L340) |
| 读取或按配置调用 | "/admin/invite-requests" | [invites-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.tsx#L393) |
| POST | `/admin/invite-requests/${request.id}/${decision}` | [invites-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.tsx#L441) |
| answer.mutate | "approve" | [invites-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.tsx#L476) |
| answer.mutate | "decline" | [invites-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.tsx#L487) |

## 服务端与测试证据

[admin.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/admin/admin.controller.ts) · [auth.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/auth/auth.controller.ts) · [email-events.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/mail/email-events.controller.ts)

| 对应源码测试（本轮未执行完整套件） | 定位 |
|---|---|
| is not there for anyone but the platform admin | [invites-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.test.tsx#L62) |
| lists the codes with who used them, and says whether sign-up needs one | [invites-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.test.tsx#L71) |
| does not ask an admin who has two-step verification on | [invites-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.test.tsx#L120) |
| makes a code and shows it this once | [invites-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/admin/invites-page.test.tsx#L133) |

## 弹窗、菜单与展开区的源码定位

同一模板可被多个业务触发器复用；此表补充不一定有独立截图的分支。

|类型|标题或动态标签|源码|
|---|---|---|
|AlertDialogTitle|Withdraw the code for {code.label}?|[invites-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516/apps/web/src/features/admin/invites-page.tsx#L363)|
|summary|Answered requests|[invites-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516/apps/web/src/features/admin/invites-page.tsx#L419)|

