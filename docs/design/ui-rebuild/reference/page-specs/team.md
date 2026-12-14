# team — redesigned UI specification

**Layout and change:** Owner management vs staff read-only: member list and separate pending invites; dialogs for invite/change/remote logout/revoke/remove; enforce final Owner rule using existing backend.

**Reference:** `screenshots/desktop/team.png`, `screenshots/mobile/team.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

## Original source audit (verbatim)

# 团队成员与邀请

路由 `/settings/team` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28app%29/settings/team/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

员工确认同事与角色；Owner 管理成员和邀请。

**主要操作。** Owner 发邀请、变更角色、移除或全设备登出，查看及撤销未接受邀请；其他员工查看成员。

**适用身份与场景。** Owner 可写；Manager/Analyst 可看成员，不得到 Owner 的邀请表单。

**字段和业务含义。** 角色决定 API 能力；邀请的邮箱、角色和有效状态属于尚未入职的成员，不等同已生效成员行。

**成功、失败与去向。** 撤回邀请后链接失效；最后一个 Owner 不可降级或移除；错误不应显示为成功。

**状态与限制。** 同一工作区必须保留 Owner；邀请绑定邮箱、工作区和角色，有效期/撤销限制。权限变化会反映到后续请求与连接。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 成员与待接受邀请 | Owner | /settings/team | [desktop · 成员与待接受邀请](../screenshots/desktop/team-main-Owner-desktop.png) · [mobile · 成员与待接受邀请](../screenshots/mobile/team-main-Owner-mobile.png) |
| 查看团队，无成员管理 | Analyst | /settings/team | [desktop · 查看团队，无成员管理](../screenshots/desktop/team-reader-Analyst-desktop.png) · [mobile · 查看团队，无成员管理](../screenshots/mobile/team-reader-Analyst-mobile.png) |
| 成员移除前的确认 | Owner | /settings/team | [desktop · 成员移除前的确认](../screenshots/interactions/team-remove-Owner-desktop.png) |
| 受邀成员已加入，可变更角色 | Owner | /settings/team | [mobile · 受邀成员已加入，可变更角色](../screenshots/mobile/team-members-Owner-mobile.png) · [desktop · 受邀成员已加入，可变更角色](../screenshots/desktop/team-members-Owner-desktop.png) |
| 移除成员前确认 | Owner | /settings/team | [desktop · 移除成员前确认](../screenshots/interactions/team-member-remove-Owner-desktop.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 成员与待接受邀请 | Team · Invite someone · Pending invitations | Role of Studio Organiser · Remove · Email address · Role · Owner Manager Analyst · Send invitation · Revoke |
| 成员移除前的确认 | Remove Studio Organiser? | 见前列状态 |
| 受邀成员已加入，可变更角色 | 同前 | Role of Studio Presenter |
| 移除成员前确认 | Remove Studio Presenter? | 见前列状态 |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### invitations

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Role Send invitation | onSubmit={(event) =&gt; void onSubmit(event)} | [invitations.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/team/invitations.tsx#L82) |
| Email address | type=email | [invitations.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/team/invitations.tsx#L91) |
| Send invitation | type=submit · disabled={isSubmitting} | [invitations.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/team/invitations.tsx#L123) |
| Revoke | onClick={() =&gt; { revoke.mutate(invitation.id); }} | [invitations.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/team/invitations.tsx#L184) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| POST | "/workspace/invitations" | [invitations.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/team/invitations.tsx#L59) |
| send.mutateAsync | values | [invitations.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/team/invitations.tsx#L70) |
| 读取或按配置调用 | "/workspace/invitations" | [invitations.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/team/invitations.tsx#L140) |
| DELETE | `/workspace/invitations/${id}` | [invitations.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/team/invitations.tsx#L148) |
| revoke.mutate | invitation.id | [invitations.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/team/invitations.tsx#L187) |

### members-table

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Remove | 查看所属组件的受控值或嵌套触发器 | [members-table.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/team/members-table.tsx#L147) |
| Remove | 查看所属组件的受控值或嵌套触发器 | [members-table.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/team/members-table.tsx#L148) |
| Cancel | 查看所属组件的受控值或嵌套触发器 | [members-table.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/team/members-table.tsx#L159) |
| Remove | onClick={() =&gt; { remove.mutate(member.membershipId); }} | [members-table.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/team/members-table.tsx#L160) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| 读取或按配置调用 | "/workspace/members" | [members-table.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/team/members-table.tsx#L53) |
| PATCH | `/workspace/members/${membershipId}` | [members-table.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/team/members-table.tsx#L70) |
| DELETE | `/workspace/members/${membershipId}` | [members-table.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/team/members-table.tsx#L81) |
| changeRole.mutate | { membershipId: member.membershipId, role: role as Role, } | [members-table.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/team/members-table.tsx#L120) |
| remove.mutate | member.membershipId | [members-table.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/team/members-table.tsx#L162) |

## 服务端与测试证据

[workspace.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/workspaces/workspace.controller.ts) · [auth.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/auth/auth.controller.ts)

| 对应源码测试（本轮未执行完整套件） | 定位 |
|---|---|
| lists the members with their roles | [team-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/team/team-page.test.tsx#L42) |
| lets an Owner invite someone | [team-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/team/team-page.test.tsx#L54) |
| reloads for the new workspace when it was switched in another tab | [team-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/team/team-page.test.tsx#L84) |
| shows an empty state when nobody is invited | [team-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/team/team-page.test.tsx#L115) |

## 弹窗、菜单与展开区的源码定位

同一模板可被多个业务触发器复用；此表补充不一定有独立截图的分支。

|类型|标题或动态标签|源码|
|---|---|---|
|AlertDialogTitle|Remove {member.name}?|[members-table.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516/apps/web/src/features/team/members-table.tsx#L152)|

