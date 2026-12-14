# control — redesigned UI specification

**Layout and change:** Workspace event context and nav; readiness score + hard blockers + next task; direct task rail / compact mobile selector; sections Registration, Video, Waiting image, Runbook, Mark ready, Audience, Interaction, Details, Timeline. No dropped original panels or handlers. Confirm actual lifecycle actions.

**Reference:** `screenshots/desktop/control.png`, `screenshots/mobile/control.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

**v1.1 correction:** Keep disabled tab reasons visible and the current-task selector and eligible go-live action reachable in 320×640. No fixed score threshold. See `REVISION-v1.1.md`.

## Original source audit (verbatim)

# Launch Control 活动准备

路由 `/events/[eventId]` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28app%29/events/%5BeventId%5D/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

组织者把草稿准备到可以播出，分析师了解差距。

**主要操作。** 依次设置报名权限、检查视频流、上传等候图、完成关键任务并标记 Ready。All settings 为完整配置，More actions 为次要生命周期操作。

**适用身份与场景。** Owner/Manager 可以编辑；Analyst 阅读并看到角色提示；已归档记录只读。

**字段和业务含义。** 分数 0–100、阻塞数、检查新鲜度、任务负责人/到期/完成者、报名类型/域名、同意版本、素材状态有不同含义。

**成功、失败与去向。** Draft 启动配置；配置期逐个清阻塞；Ready 等待或演示提前开播；终态提供报告/归档；过期视频流会让先前达标的活动重新出现阻塞。

**状态与限制。** 分数与硬阻塞分别决定提示和是否可推进；归档只读。权限、并发版本变化、文件类型/大小、网络、检查过期均会影响操作。另含审核、投票、观众名单和邀请、编辑活动、审计查询跳转。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 配置中，当前任务 | Manager（演示） | /events/[eventId] | [mobile · 配置中，当前任务](../screenshots/mobile/control-main-Manager-mobile.png) · [desktop · 配置中，当前任务](../screenshots/desktop/control-main-Manager-desktop.png) |
| 草稿 | Manager（演示） | /events/[eventId] | [desktop · 草稿](../screenshots/desktop/control-draft-Manager-desktop.png) · [mobile · 草稿](../screenshots/mobile/control-draft-Manager-mobile.png) |
| 归档只读 | Manager（演示） | /events/[eventId] | [desktop · 归档只读](../screenshots/desktop/control-archived-Manager-desktop.png) · [mobile · 归档只读](../screenshots/mobile/control-archived-Manager-mobile.png) |
| 分析师任务说明 | Analyst | /events/[eventId] | [desktop · 分析师任务说明](../screenshots/desktop/control-analyst-Analyst-desktop.png) · [mobile · 分析师任务说明](../screenshots/mobile/control-analyst-Analyst-mobile.png) |
| 上传等候图的当前任务 | Manager（演示） | /events/[eventId] | [desktop · 上传等候图的当前任务](../screenshots/interactions/control-upload-Manager-desktop.png) · [mobile · 上传等候图的当前任务](../screenshots/interactions/control-upload-Manager-mobile.png) |
| 文件格式错误，保留任务 | Manager（演示） | /events/[eventId] | [desktop · 文件格式错误，保留任务](../screenshots/interactions/control-bad-format-Manager-desktop.png) |
| 全部硬阻塞解除，Ready | Manager（演示） | /events/[eventId] | [desktop · 全部硬阻塞解除，Ready](../screenshots/desktop/control-ready-Manager-desktop.png) · [mobile · 全部硬阻塞解除，Ready](../screenshots/mobile/control-ready-Manager-mobile.png) |
| 立即开播确认 | Manager（演示） | /events/[eventId] | [desktop · 立即开播确认](../screenshots/interactions/control-confirm-live-Manager-desktop.png) |
| 展开全部配置的长页 | Manager（演示） | /events/[eventId] | [desktop · 展开全部配置的长页](../screenshots/interactions/control-settings-Manager-desktop.png) · [mobile · 展开全部配置的长页](../screenshots/interactions/control-settings-Manager-mobile.png) |
| 评分与硬阻塞 | Manager（演示） | /events/[eventId] | [mobile · 评分与硬阻塞](../screenshots/interactions/control-section-0-Manager-mobile.png) · [desktop · 评分与硬阻塞](../screenshots/interactions/control-section-0-Manager-desktop.png) |
| 运行手册，关键任务和排序 | Manager（演示） | /events/[eventId] | [mobile · 运行手册，关键任务和排序](../screenshots/interactions/control-section-1-Manager-mobile.png) · [desktop · 运行手册，关键任务和排序](../screenshots/interactions/control-section-1-Manager-desktop.png) |
| 报名名单、邀请和隐私 | Manager（演示） | /events/[eventId] | [mobile · 报名名单、邀请和隐私](../screenshots/interactions/control-section-2-Manager-mobile.png) · [desktop · 报名名单、邀请和隐私](../screenshots/interactions/control-section-2-Manager-desktop.png) |
| 其他活动操作菜单 | Manager（演示） | /events/[eventId] | [mobile · 其他活动操作菜单](../screenshots/interactions/control-more-Manager-mobile.png) · [desktop · 其他活动操作菜单](../screenshots/interactions/control-more-Manager-desktop.png) |
| 已取消，可归档 | Owner | /events/[eventId] | [desktop · 已取消，可归档](../screenshots/desktop/control-cancelled-Owner-desktop.png) · [mobile · 已取消，可归档](../screenshots/mobile/control-cancelled-Owner-mobile.png) |
| 工作区下拉列表 | Manager（演示） | /events/[eventId] | [desktop · 工作区下拉列表](../screenshots/interactions/control-workspace-Manager-desktop.png) |
| 手机全局导航展开 | Manager（演示） | /events/[eventId] | [mobile · 手机全局导航展开](../screenshots/interactions/control-menu-Manager-mobile.png) |
| 审核人查看离线 AI 提示与重复问题 | Owner | /events/[eventId] | [desktop · 审核人查看离线 AI 提示与重复问题](../screenshots/interactions/control-triage-Owner-desktop.png) |
| 审核人确认合并 | Owner | /events/[eventId] | [desktop · 审核人确认合并](../screenshots/interactions/control-merged-Owner-desktop.png) |
| 观众和邮件投递 | Manager（演示） | /events/[eventId] | [mobile · 观众和邮件投递](../screenshots/interactions/control-audience-panel-Manager-mobile.png) · [desktop · 观众和邮件投递](../screenshots/interactions/control-audience-panel-Manager-desktop.png) |
| 排期与负责人 | Manager（演示） | /events/[eventId] | [desktop · 排期与负责人](../screenshots/interactions/control-details-panel-Manager-desktop.png) · [mobile · 排期与负责人](../screenshots/interactions/control-details-panel-Manager-mobile.png) |
| 报名规则编辑 | Owner | /events/[eventId] | [desktop · 报名规则编辑](../screenshots/interactions/control-editor-access-policy-Owner-desktop.png) · [mobile · 报名规则编辑](../screenshots/interactions/control-editor-access-policy-Owner-mobile.png) |
| 视频地址和主备流检查 | Owner | /events/[eventId] | [desktop · 视频地址和主备流检查](../screenshots/interactions/control-editor-stream-Owner-desktop.png) · [mobile · 视频地址和主备流检查](../screenshots/interactions/control-editor-stream-Owner-mobile.png) |
| 上传等待图 | Owner | /events/[eventId] | [desktop · 上传等待图](../screenshots/interactions/control-editor-holding-slate-Owner-desktop.png) · [mobile · 上传等待图](../screenshots/interactions/control-editor-holding-slate-Owner-mobile.png) |
| 运行手册与新建检查 | Owner | /events/[eventId] | [desktop · 运行手册与新建检查](../screenshots/interactions/control-editor-runbook-Owner-desktop.png) · [mobile · 运行手册与新建检查](../screenshots/interactions/control-editor-runbook-Owner-mobile.png) |
| 管理问答、预审与投票 | Owner | /events/[eventId] | [desktop · 管理问答、预审与投票](../screenshots/interactions/control-editor-live-interaction-Owner-desktop.png) · [mobile · 管理问答、预审与投票](../screenshots/interactions/control-editor-live-interaction-Owner-mobile.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 配置中，当前任务 | Autumn product launch · WHAT TO DO NOW · Confirm the video stream · Steps | ← All events · More actions · Change the time · Event pages and timeline · Step 2 of 5: Confirm the video stream · Readiness 32/100 · Check the sample video · All settings · Launch Control Prepare and check · Operations room Run it live · Public page (opens in a new tab) What attendees see · Audit trail Every change · Event timeline · Decide who can attend : done · 2 Confirm the video stream · now : now, shown · 3 Add the image attendees see before the start : to do · 4 Finish the critical checks : to do · Mark the event ready : to do, locked |
| 草稿 | Quarterly all-hands · Start preparing the event · Readiness | 1 Decide who can attend : to do · 2 Confirm the video stream : to do · Start configuring · Readiness 10/100 · What is readiness? · Event info, pages, schedule and timeline · 0 of 5 steps done · Show Scoring details |
| 归档只读 | Spring partner webinar · Nothing to do: the event is archived | Report After it ends · Readiness 5/100 |
| 分析师任务说明 | 同前 | Copy the task to send |
| 上传等候图的当前任务 | Add the image attendees see before the start | Confirm the video stream : done · 3 Add the image attendees see before the start · now : now, shown · Upload an image · Readiness 57/100 · Step 3 of 5: Add the image attendees see before the start |
| 全部硬阻塞解除，Ready | Ready to try going live · Share with attendees | Add the image attendees see before the start : done · Finish the critical checks : done · Readiness 95/100 · Go live now · The attendees' link · Copy link · 5 of 5 steps done |
| 立即开播确认 | Go live now? | 见前列状态 |
| 展开全部配置的长页 | Run the event from the operations room · Checklist · Audience · Invitations · Details | Open the operations room · Registration · Video · Waiting image · Interaction · Event details · What is checklist? · Rehearse the opening done（禁用） · Check the speakers' microphones done（禁用） · Brief the Q&A moderators done（禁用） · Send the reminder email done（禁用） · /e/autumn-product-launch-dju39wdp3c · Show · Revoke · Erase · Invite by email · Invite（禁用） · Title · Description · Starts · Ends · Time zone · Expected attendance · Owner · Save details |
| 其他活动操作菜单 | 同前 | Complete event early |
| 已取消，可归档 | Winter workshop · Nothing to do: the event was cancelled | 见前列状态 |
| 工作区下拉列表 | 同前 | Northwind Events (demo) |
| 审核人查看离线 AI 提示与重复问题 | Producer roundtable · Chat and Q&A · AI suggestions · Choose the groups to merge into their first question; the others leave the public list and their votes move to it. · Polls · Options (2 to 6, each different) · Questions · Chat | Readiness 30/100 · Video playback link · Backup playback link (optional) · Where do I get this link? · Just testing? Use a sample stream · Use a recording as the video link · Use a recording as the backup · Use a live stream as the video link · Use a live stream as the backup · Try a test stream · Save and check link · New check · Critical · Assigned to · Due · Add task · /e/producer-roundtable-h6cjk2wuag · Questions wait for approval before attendees see them · Suggest groups · Is a recording available? Is a recording available? The same words · Merge selected（禁用） · Dismiss · New poll question · Option 1 · Option 2 · Add an option · Save as draft（禁用） · Answer in writing: Is a recording available? · Mark answered: Is a recording available? · Pin: Is a recording available? · Hide: Is a recording available? · Answer in writing: Who introduces the panel? · Mark answered: Who introduces the panel? · Pin: Who introduces the panel? · Hide: Who introduces the panel? · Your message · Send（禁用） |
| 观众和邮件投递 | 同前 | Readiness 90/100 · /e/quarterly-all-hands-72f5gkbzjb |
| 报名规则编辑 | Decide who can attend · Who can register | Decide who can attend : done, shown · 2 Confirm the video stream · now : now · Back to the current step: Confirm the video stream · Anyone can register · Only these email domains · Invitation only · Privacy notice version: 2026-11 · Save registration rules |
| 上传等待图 | 同前 | 3 Add the image attendees see before the start : to do, shown |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### launch-control-page

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Try again | onClick={() =&gt; void readiness.refetch()} | [launch-control-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/launch-control-page.tsx#L274) |
| {label} | href={ // While live, chat and Q&A are in the operations room. live && id === "live-interaction" ? `/events/${event.id}/… · onClick={ // Each click, even with the address already on it. stepFor(steps, id) === undefined ? undefined : (click) =&gt; { c… | [launch-control-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/launch-control-page.tsx#L391) |

### access-policy-section

区域：Who can register。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| {onDirtyChange === undefined ? ( &lt;NativeSelect label="Who can register" value={mode} … {mode === "EMAIL_DOMAIN… | onSubmit={submit} | [access-policy-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/access-policy-section.tsx#L195) |
| Who can register | onChange={(event) =&gt; { setMode(event.target.value as AccessMode); }} · value={mode} | [access-policy-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/access-policy-section.tsx#L198) |
| registration-mode | onChange={() =&gt; { setMode(value); }} · value={value} · type=radio | [access-policy-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/access-policy-section.tsx#L219) |
| Allowed email domains | onChange={(event) =&gt; { setDomains(event.target.value); }} · value={domains} | [access-policy-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/access-policy-section.tsx#L234) |
| Privacy notice version: {notice === "" ? "none" : notice} | 查看所属组件的受控值或嵌套触发器 | [access-policy-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/access-policy-section.tsx#L247) |
| Privacy notice version | onChange={(event) =&gt; { setNotice(event.target.value); }} · value={notice} | [access-policy-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/access-policy-section.tsx#L251) |
| {onDirtyChange ? "Save registration rules" : "Save access policy"} | type=submit · disabled={save.isPending} | [access-policy-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/access-policy-section.tsx#L262) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| 读取或按配置调用 | `/events/${eventId}/access-policy` | [access-policy-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/access-policy-section.tsx#L61) |
| PUT | `/events/${eventId}/access-policy` | [access-policy-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/access-policy-section.tsx#L145) |

### use-launch-control


| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| 读取或按配置调用 | `/events/${eventId}` | [use-launch-control.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/use-launch-control.ts#L30) |

### all-settings

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| All settings | onClick={() =&gt; { onOpenChange(!open); }} | [all-settings.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/all-settings.tsx#L44) |

### audience-section

区域：Invitations。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| /e/ {event.slug} | href={`/e/${event.slug}`} | [audience-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/audience-section.tsx#L82) |
| Show | onChange={(change) =&gt; { setStatus(change.target.value as AttendeeStatus ／ ""); }} · value={status} | [audience-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/audience-section.tsx#L149) |
| Show more | onClick={() =&gt; void attendees.fetchNextPage()} · disabled={attendees.isFetchingNextPage} | [audience-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/audience-section.tsx#L235) |
| Invite | onSubmit={submit} | [audience-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/audience-section.tsx#L311) |
| Invite by email | onChange={(change) =&gt; { setEmail(change.target.value); }} · value={email} · type=email | [audience-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/audience-section.tsx#L317) |
| Invite | type=submit · disabled={invite.isPending ／／ email === ""} | [audience-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/audience-section.tsx#L327) |
| Revoke invitation | onClick={() =&gt; { revoke.mutate(invitation.id); }} | [audience-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/audience-section.tsx#L341) |
| {label} | 查看所属组件的受控值或嵌套触发器 | [audience-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/audience-section.tsx#L373) |
| {label} | disabled={disabled} | [audience-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/audience-section.tsx#L374) |
| Cancel | 查看所属组件的受控值或嵌套触发器 | [audience-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/audience-section.tsx#L384) |
| {label} | onClick={onConfirm} | [audience-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/audience-section.tsx#L385) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| 读取或按配置调用 | `/events/${event.id}/attendees?${query.toString()}` | [audience-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/audience-section.tsx#L115) |
| POST | `/events/${event.id}/attendees/${attendee.id}/${action}` | [audience-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/audience-section.tsx#L135) |
| act.mutate | { attendee, action: "revoke" } | [audience-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/audience-section.tsx#L211) |
| act.mutate | { attendee, action: "erase" } | [audience-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/audience-section.tsx#L221) |
| 读取或按配置调用 | `/events/${event.id}/invitations` | [audience-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/audience-section.tsx#L260) |
| POST | `/events/${event.id}/invitations` | [audience-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/audience-section.tsx#L274) |
| DELETE | `/event-invitations/${id}` | [audience-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/audience-section.tsx#L291) |
| invite.mutate | email | [audience-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/audience-section.tsx#L300) |
| revoke.mutate | invitation.id | [audience-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/audience-section.tsx#L344) |

### details-section

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| input | onChange={(change) =&gt; { setNotify(change.target.checked); }} · id={notifyId} · type=checkbox | [details-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/details-section.tsx#L186) |
| Cancel | 查看所属组件的受控值或嵌套触发器 | [details-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/details-section.tsx#L204) |
| Change the time | onClick={() =&gt; { answer({ notify }); }} | [details-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/details-section.tsx#L205) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| 读取或按配置调用 | "/workspace/members" | [details-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/details-section.tsx#L81) |
| PATCH | `/events/${event.id}` | [details-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/details-section.tsx#L89) |
| save.mutateAsync | changes | [details-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/details-section.tsx#L151) |
| save.mutateAsync | { ...changes, notifyAttendees: given.notify, } | [details-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/details-section.tsx#L160) |

### event-form

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| {zones.map((zone) =&gt; ( &lt;option key={zone} value={zone}&gt; {zone} &lt;/option&gt; ))} {owners === undefined ? null : ( … | onSubmit={(event) =&gt; void submit(event)} | [event-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-form.tsx#L80) |
| Title | 查看所属组件的受控值或嵌套触发器 | [event-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-form.tsx#L88) |
| Description | 查看所属组件的受控值或嵌套触发器 | [event-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-form.tsx#L93) |
| Starts | type=datetime-local | [event-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-form.tsx#L104) |
| Ends | type=datetime-local | [event-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-form.tsx#L110) |
| Time zone | 查看所属组件的受控值或嵌套触发器 | [event-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-form.tsx#L130) |
| Expected attendance | onChange={(change) =&gt; { // Only digits get in: "1,500" or "1 500" pasted is 1500. change.target.value = digitsOnly(change.ta… | [event-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-form.tsx#L141) |
| Owner | 查看所属组件的受控值或嵌套触发器 | [event-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-form.tsx#L162) |
| {submitLabel} | type=submit · disabled={isSubmitting} | [event-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-form.tsx#L175) |

### occurrence-choice

区域：{label} : {time} happens twice in {timeZone}。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| input | value=earlier · type=radio | [occurrence-choice.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/occurrence-choice.tsx#L31) |
| input | value=later · type=radio | [occurrence-choice.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/occurrence-choice.tsx#L35) |

### event-header

区域：{event.title}、{move.refusal.message}。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| { compactInfo ? "Event info, pages, schedule and timeline" : "Event pages and timeline" } | onClick={() =&gt; { setPagesOpen(!pagesOpen); }} · type=button | [event-header.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/event-header.tsx#L116) |
| ← All events | href=/events | [event-header.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/event-header.tsx#L142) |
| Change the time | onClick={onChangeTime} · type=button | [event-header.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/event-header.tsx#L168) |
| Event timeline | 查看所属组件的受控值或嵌套触发器 | [event-header.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/event-header.tsx#L183) |
| More actions | onClick={() =&gt; { setOpen(!open); }} | [event-header.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/event-header.tsx#L222) |
| {label} | onClick={() =&gt; { move.to(to); }} · disabled={move.isPending} | [event-header.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/event-header.tsx#L246) |
| {label} | disabled={move.isPending} | [event-header.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/event-header.tsx#L258) |

### event-tabs

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| {content} | href={href} | [event-tabs.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-tabs.tsx#L114) |

### confirm-transition

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| {label} | 查看所属组件的受控值或嵌套触发器 | [confirm-transition.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/confirm-transition.tsx#L38) |
| {label} | disabled={disabled} | [confirm-transition.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/confirm-transition.tsx#L39) |
| Keep it | 查看所属组件的受控值或嵌套触发器 | [confirm-transition.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/confirm-transition.tsx#L50) |
| {label} | onClick={onConfirm} | [confirm-transition.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/confirm-transition.tsx#L51) |

### use-move


| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| POST | `/events/${eventId}/transitions` | [use-move.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/use-move.ts#L56) |

### holding-slate-section

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Retry upload | onClick={retry} · type=button | [holding-slate-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/holding-slate-section.tsx#L247) |
| input | onChange={choose} · id={inputId} · type=file · disabled={upload.isPending} | [holding-slate-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/holding-slate-section.tsx#L255) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| POST | `/events/${eventId}/assets/holding-slate` | [holding-slate-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/holding-slate-section.tsx#L57) |
| POST | `/assets/${target.assetId}/complete` | [holding-slate-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/holding-slate-section.tsx#L76) |
| 读取或按配置调用 | `/events/${eventId}/assets/holding-slate` | [holding-slate-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/holding-slate-section.tsx#L155) |
| upload.mutate | next | [holding-slate-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/holding-slate-section.tsx#L195) |
| upload.mutate | next | [holding-slate-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/holding-slate-section.tsx#L227) |

### live-section

区域：Questions。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| input | onChange={(input) =&gt; { setChecked(input.target.checked); change.mutate(input.target.checked); }} · type=checkbox · disabled={!control.canEdit ／／ change.isPending} | [live-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/live-section.tsx#L136) |
| {`${question.answer === null ? "Answer in writing" : "Edit answer"}: ${question.body}`} | onClick={() =&gt; { setAnswering(question.id); }} | [live-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/live-section.tsx#L310) |
| {`${action.label}: ${question.body}`} | onClick={() =&gt; { moderate.mutate({ question, change: action.change }); }} · disabled={moderate.isPending} | [live-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/live-section.tsx#L324) |
| Cancel | 查看所属组件的受控值或嵌套触发器 | [live-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/live-section.tsx#L377) |
| Delete | onClick={() =&gt; { if (deleting !== undefined) { remove.mutate(deleting); } }} | [live-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/live-section.tsx#L378) |
| Chat, questions and polls | 查看所属组件的受控值或嵌套触发器 | [live-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/live-section.tsx#L410) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| PATCH | `/events/${event.id}` | [live-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/live-section.tsx#L122) |
| change.mutate | input.target.checked | [live-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/live-section.tsx#L142) |
| 读取或按配置调用 | `/events/${event.id}/chat/messages` | [live-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/live-section.tsx#L168) |
| 读取或按配置调用 | `/events/${event.id}/questions` | [live-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/live-section.tsx#L175) |
| 读取或按配置调用 | `/events/${event.id}/polls` | [live-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/live-section.tsx#L185) |
| PATCH | `/questions/${question.id}` | [live-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/live-section.tsx#L199) |
| DELETE | `/events/${event.id}/chat/messages/${message.id}` | [live-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/live-section.tsx#L217) |
| moderate.mutate | { question, change: { answer } } | [live-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/live-section.tsx#L296) |
| moderate.mutate | { question, change: action.change } | [live-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/live-section.tsx#L331) |
| remove.mutate | deleting | [live-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/live-section.tsx#L381) |

### chat-panel

区域：Chat。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Delete message from {message.author.name} | onClick={() =&gt; { onDelete(message); }} · type=button | [chat-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/chat-panel.tsx#L205) |
| Try again | onClick={() =&gt; { onRetry(message.clientMessageId); }} · type=button | [chat-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/chat-panel.tsx#L226) |
| {unseen === 1 ? "1 new message" : `${String(unseen)} new messages`} {" "} ↓ | onClick={jump} · type=button | [chat-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/chat-panel.tsx#L244) |
| Your message Send | onSubmit={submit} | [chat-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/chat-panel.tsx#L255) |
| input | onChange={(change) =&gt; { setDraft(change.target.value); }} · value={draft} · id=chat-message | [chat-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/chat-panel.tsx#L259) |

### public-ui

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| button | 查看所属组件的受控值或嵌套触发器 | [public-ui.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/public-ui.tsx#L23) |
| input | id={id} | [public-ui.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/public-ui.tsx#L51) |

### realtime-connection


| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| this.socket .timeout(ACK_TIMEOUT_MS) .emitWithAck | name | [realtime-connection.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/realtime-connection.ts#L163) |

### answer-form

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Your answer {question.answer === null ? "Publish answer" : "Save answer"} {question.answer === null ? null : (… | onSubmit={(submitted) =&gt; { submitted.preventDefault(); if (valid) { onSave(draft.trim()); } }} | [answer-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/answer-form.tsx#L31) |
| {question.answer === null ? "Publish answer" : "Save answer"} | type=submit · disabled={pending ／／ !valid} | [answer-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/answer-form.tsx#L54) |
| Remove answer | onClick={() =&gt; { onSave(null); }} · type=button · disabled={pending} | [answer-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/answer-form.tsx#L58) |
| Cancel | onClick={onCancel} · type=button | [answer-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/answer-form.tsx#L70) |

### polls-panel

区域：Polls、Options ( {POLL_OPTIONS_MIN} to {POLL_OPTIONS_MAX} , each different)。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| {`Open: ${poll.question}`} | onClick={() =&gt; { run.mutate({ poll, action: "open" }); }} · disabled={run.isPending ／／ someOpen ／／ !open} | [polls-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/polls-panel.tsx#L108) |
| {`Delete: ${poll.question}`} | onClick={() =&gt; { remove.mutate(poll); }} · disabled={remove.isPending} | [polls-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/polls-panel.tsx#L119) |
| {`Close: ${poll.question}`} | onClick={() =&gt; { run.mutate({ poll, action: "close" }); }} · disabled={run.isPending} | [polls-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/polls-panel.tsx#L132) |
| New poll question Options ( {POLL_OPTIONS_MIN} to {POLL_OPTIONS_MAX} , each different) {options.map((option, i… | onSubmit={(submitted) =&gt; { submitted.preventDefault(); if (valid) create.mutate(); }} | [polls-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/polls-panel.tsx#L191) |
| Input | onChange={(change) =&gt; { setQuestion(change.target.value); }} · value={question} · id={questionId} | [polls-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/polls-panel.tsx#L200) |
| {`Option ${String(index + 1)}`} | onChange={(change) =&gt; { const next = [...options]; next[index] = change.target.value; setOptions(next); }} · value={option} | [polls-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/polls-panel.tsx#L215) |
| {`Remove option ${String(index + 1)}`} | onClick={() =&gt; { setOptions(options.filter((_, at) =&gt; at !== index)); }} · type=button | [polls-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/polls-panel.tsx#L226) |
| Add an option | onClick={() =&gt; { setOptions([...options, ""]); }} · type=button | [polls-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/polls-panel.tsx#L243) |
| Save as draft | type=submit · disabled={!valid ／／ create.isPending} | [polls-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/polls-panel.tsx#L254) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| POST | `/polls/${poll.id}/${action}` | [polls-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/polls-panel.tsx#L52) |
| DELETE | `/polls/${poll.id}` | [polls-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/polls-panel.tsx#L62) |
| run.mutate | { poll, action: "open" } | [polls-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/polls-panel.tsx#L114) |
| remove.mutate | poll | [polls-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/polls-panel.tsx#L125) |
| run.mutate | { poll, action: "close" } | [polls-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/polls-panel.tsx#L138) |
| POST | `/events/${eventId}/polls` | [polls-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/polls-panel.tsx#L175) |

### triage-panel

区域：AI suggestions、Suggestions are unavailable、Choose the groups to merge into their first question; the others leave the public list and their votes move to it.。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Suggest groups | onClick={() =&gt; { start.mutate(); }} · disabled={(busy && !run.isError) ／／ decide.isPending} | [triage-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/triage-panel.tsx#L187) |
| input | onChange={(change) =&gt; { const next = new Set(chosen); if (change.target.checked) { next.add(index); } else { next.delete(ind… · type=checkbox · disabled={ blockedReason(group.representativeId) !== undefined } | [triage-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/triage-panel.tsx#L239) |
| Merge selected | onClick={() =&gt; { decide.mutate([...chosen].sort((a, b) =&gt; a - b)); }} · disabled={chosen.size === 0 ／／ decide.isPending} | [triage-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/triage-panel.tsx#L293) |
| Dismiss | onClick={() =&gt; { decide.mutate([]); }} · disabled={decide.isPending} | [triage-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/triage-panel.tsx#L303) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| POST | `/events/${eventId}/question-triage-runs` | [triage-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/triage-panel.tsx#L53) |
| 读取或按配置调用 | `/events/${eventId}/question-triage-runs/latest` | [triage-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/triage-panel.tsx#L81) |
| 读取或按配置调用 | `/question-triage-runs/${runId ?? ""}` | [triage-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/triage-panel.tsx#L110) |
| POST | `/question-triage-runs/${runId ?? ""}/decision` | [triage-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/triage-panel.tsx#L128) |
| decide.mutate | [...chosen].sort((a, b) =&gt; a - b) | [triage-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/triage-panel.tsx#L297) |
| decide.mutate | [] | [triage-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/triage-panel.tsx#L308) |

### readiness-panel

区域：Readiness。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| {expanded ? "Hide " : "Show "} Scoring details | onClick={() =&gt; { setExpanded(!expanded); }} · type=button | [readiness-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/readiness-panel.tsx#L163) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| 读取或按配置调用 | `/events/${eventId}/readiness` | [readiness-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/readiness-panel.tsx#L43) |

### runbook-section

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| CheckTick | 查看所属组件的受控值或嵌套触发器 | [runbook-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/runbook-section.tsx#L100) |
| TaskEditor | 查看所属组件的受控值或嵌套触发器 | [runbook-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/runbook-section.tsx#L107) |
| {`Edit ${task.title}`} | onClick={() =&gt; { setEditing(task.id); }} | [runbook-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/runbook-section.tsx#L130) |
| {`Move ${task.title} up`} | onClick={() =&gt; { move.mutate({ task, after: upAnchor }); }} · disabled={index === 0} | [runbook-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/runbook-section.tsx#L140) |
| {`Move ${task.title} down`} | onClick={() =&gt; { if (below !== undefined) move.mutate({ task, after: below.id }); }} · disabled={below === undefined} | [runbook-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/runbook-section.tsx#L151) |
| {`Delete ${task.title}`} | onClick={() =&gt; { remove.mutate(task); }} | [runbook-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/runbook-section.tsx#L163) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| POST | `/runbook-tasks/${task.id}/move` | [runbook-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/runbook-section.tsx#L45) |
| DELETE | `/runbook-tasks/${task.id}` | [runbook-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/runbook-section.tsx#L56) |
| move.mutate | { task, after: upAnchor } | [runbook-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/runbook-section.tsx#L146) |
| move.mutate | { task, after: below.id } | [runbook-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/runbook-section.tsx#L158) |
| remove.mutate | task | [runbook-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/runbook-section.tsx#L168) |
| 读取或按配置调用 | `/events/${eventId}/runbook-tasks` | [runbook-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/runbook-section.tsx#L197) |
| PATCH | `/runbook-tasks/${task.id}` | [runbook-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/runbook-section.tsx#L212) |

### add-task-form

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Critical Add task | onSubmit={submit} | [add-task-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/add-task-form.tsx#L64) |
| New check | onChange={(event) =&gt; { setTitle(event.target.value); }} · value={title} | [add-task-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/add-task-form.tsx#L72) |
| input | onChange={(event) =&gt; { setIsCritical(event.target.checked); }} · type=checkbox | [add-task-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/add-task-form.tsx#L80) |
| Add task | type=submit · disabled={add.isPending} | [add-task-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/add-task-form.tsx#L98) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| POST | `/events/${eventId}/runbook-tasks` | [add-task-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/add-task-form.tsx#L30) |
| add.mutate | { title, isCritical, ...fields } | [add-task-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/add-task-form.tsx#L60) |

### task-fields

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Assigned to | onChange={(event) =&gt; { onChange({ ...plan, ownerUserId: event.target.value }); }} · value={plan.ownerUserId} | [task-fields.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/task-fields.tsx#L76) |
| Due | onChange={(event) =&gt; { onChange({ ...plan, dueLocal: event.target.value }); }} · value={plan.dueLocal} · type=datetime-local | [task-fields.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/task-fields.tsx#L90) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| 读取或按配置调用 | "/workspace/members" | [task-fields.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/task-fields.tsx#L68) |

### task-editor

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| {changedElsewhere ? ( &lt;Alert role="alert"&gt; &lt;AlertDescription className="flex flex-wra… Critical Save task Canc… | onSubmit={submit} | [task-editor.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/task-editor.tsx#L113) |
| Start again from their version | onClick={onReload} · type=button | [task-editor.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/task-editor.tsx#L123) |
| Check | onChange={(event) =&gt; { setTitle(event.target.value); }} · value={title} | [task-editor.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/task-editor.tsx#L136) |
| input | onChange={(event) =&gt; { setIsCritical(event.target.checked); }} · type=checkbox | [task-editor.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/task-editor.tsx#L144) |
| Save task | type=submit · disabled={save.isPending} | [task-editor.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/task-editor.tsx#L163) |
| Cancel | onClick={onDone} · type=button | [task-editor.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/task-editor.tsx#L166) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| PATCH | `/runbook-tasks/${task.id}` | [task-editor.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/task-editor.tsx#L72) |
| save.mutate | changes | [task-editor.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/task-editor.tsx#L109) |

### check-tick

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| {`${task.title} done`} | onChange={() =&gt; { if (askFirst) { setAsking(true); } else { toggle.mutate(task); } }} · type=checkbox · disabled={ !control.canEdit ／／ toggle.isPending ／／ checklistLocked(event.status) } | [check-tick.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/check-tick.tsx#L56) |
| Keep it ticked | 查看所属组件的受控值或嵌套触发器 | [check-tick.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/check-tick.tsx#L82) |
| Reopen | onClick={() =&gt; { toggle.mutate(task); }} | [check-tick.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/check-tick.tsx#L83) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| toggle.mutate | task | [check-tick.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/check-tick.tsx#L68) |
| toggle.mutate | task | [check-tick.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/check-tick.tsx#L85) |

### share-with-attendees

区域：Share with attendees。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Audience | href={`/events/${event.id}#audience`} | [share-with-attendees.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/share-with-attendees.tsx#L40) |
| Audience | onClick={onShowAudience} · type=button | [share-with-attendees.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/share-with-attendees.tsx#L44) |
| The attendees' link | value={link} | [share-with-attendees.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/share-with-attendees.tsx#L61) |
| Copy link | onClick={() =&gt; { void navigator.clipboard.writeText(link).then( () =&gt; toast.success("Link copied, ready to send."), () =&gt; t… · type=button | [share-with-attendees.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/share-with-attendees.tsx#L70) |

### step-list

区域：Steps、{step.title}。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| {summary} | onClick={() =&gt; { setUnfolded(!unfolded); }} · type=button | [step-list.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/step-list.tsx#L86) |
| {content} | onClick={() =&gt; { setExplained(!explained); }} · type=button | [step-list.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/step-list.tsx#L193) |
| {need.title} | onClick={() =&gt; { onOpen(isCurrent ? undefined : need.kind); }} · type=button | [step-list.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/step-list.tsx#L219) |
| {content} | onClick={() =&gt; { onOpen(current ? undefined : step.kind); }} · type=button | [step-list.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/step-list.tsx#L238) |
| {back} | onClick={onBack} | [step-list.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/step-list.tsx#L313) |
| {taskIsStep ? "Continue with the current step" : "Back to what to do now"} | onClick={onBack} | [step-list.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/step-list.tsx#L343) |

### stream-section

区域：Recent checks。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| {demoStreamUrl === undefined ? ( &lt;FormField label="Video playback link" type="url" pl… {demoStreamUrl === unde… | onSubmit={submit} | [stream-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/stream-section.tsx#L175) |
| Video playback link | onChange={(changeEvent) =&gt; { setUrl(changeEvent.target.value); }} · value={url} · type=url | [stream-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/stream-section.tsx#L178) |
| Backup playback link (optional) | onChange={(changeEvent) =&gt; { setBackup(changeEvent.target.value); }} · value={backup} · type=url | [stream-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/stream-section.tsx#L190) |
| Try a test stream | onClick={() =&gt; { setError(""); setUrl(testStreamUrl); save.mutate({ url: testStreamUrl }); }} · type=button · disabled={save.isPending} | [stream-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/stream-section.tsx#L227) |
| {demoStreamUrl === undefined ? "Save and check link" : "Check the sample video"} | type=submit · disabled={save.isPending ／／ check.isPending ／／ checking} | [stream-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/stream-section.tsx#L244) |
| {checking ? "Checking…" : "Check now"} | onClick={() =&gt; { check.mutate(); }} · type=button · disabled={save.isPending ／／ check.isPending ／／ checking} | [stream-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/stream-section.tsx#L254) |
| Where do I get this link? | 查看所属组件的受控值或嵌套触发器 | [stream-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/stream-section.tsx#L282) |
| Copy request | onClick={() =&gt; { void copyRequest(); }} · type=button | [stream-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/stream-section.tsx#L292) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| PUT | `/events/${event.id}/stream` | [stream-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/stream-section.tsx#L128) |
| POST | `/events/${event.id}/stream/checks` | [stream-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/stream-section.tsx#L154) |
| save.mutate | demoStreamUrl === undefined ? { url, backupUrl: backup.trim() === "" ? null : backup.trim() } : { url } | [stream-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/stream-section.tsx#L167) |
| save.mutate | { url: testStreamUrl } | [stream-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/stream-section.tsx#L234) |
| 读取或按配置调用 | `/events/${event.id}/stream/checks?limit=${String(RECENT_CHECKS)}` | [stream-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/stream-section.tsx#L317) |
| 读取或按配置调用 | `/events/${event.id}/incidents` | [stream-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/stream-section.tsx#L328) |

### sample-streams

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Just testing? Use a sample stream | 查看所属组件的受控值或嵌套触发器 | [sample-streams.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/sample-streams.tsx#L16) |
| {`Use ${sample.kind.toLowerCase()} as the video link`} | onClick={() =&gt; { onUseMain(sample.url); }} · type=button | [sample-streams.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/sample-streams.tsx#L32) |
| {`Use ${sample.kind.toLowerCase()} as the backup`} | onClick={() =&gt; { onUseBackup(sample.url); }} · type=button | [sample-streams.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/sample-streams.tsx#L43) |

### task-actions

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| CheckTick | 查看所属组件的受控值或嵌套触发器 | [task-actions.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/task-actions.tsx#L128) |
| View the full checklist | onClick={() =&gt; { onShowSetting("runbook"); }} | [task-actions.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/task-actions.tsx#L151) |
| Add the usual checks | onClick={() =&gt; { addUsual.mutate(); }} · disabled={busy} | [task-actions.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/task-actions.tsx#L228) |
| This event needs no critical checks | onClick={() =&gt; { waive.mutate(); }} · disabled={busy} | [task-actions.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/task-actions.tsx#L236) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| POST | `/events/${event.id}/runbook-tasks` | [task-actions.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/task-actions.tsx#L184) |
| POST | `/events/${event.id}/critical-checks-waiver` | [task-actions.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/task-actions.tsx#L198) |

### task-card

区域：{tryNow ? TRY_NOW_TITLE : task.title}、What to do now、Optional, now or later。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Readiness {score} /100 | href=#readiness-heading · onClick={(click) =&gt; { if (onShowSetting !== undefined) { click.preventDefault(); onShowSetting("readiness-heading"); } }} | [task-card.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/task-card.tsx#L234) |
| Go live now | disabled={move.isPending} | [task-card.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/task-card.tsx#L286) |
| MoveButton | 查看所属组件的受控值或嵌套触发器 | [task-card.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/task-card.tsx#L327) |
| {improvement.action} | href={`#${SECTION_IDS[improvement.section]}`} · onClick={(click) =&gt; { if (onShowSetting !== undefined) { click.preventDefault(); onShowSetting(SECTION_IDS[improvement.sect… | [task-card.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/task-card.tsx#L379) |
| Discard it and show the latest | onClick={onShowLatest} | [task-card.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/task-card.tsx#L470) |
| Copy the task to send | onClick={() =&gt; { void navigator.clipboard .writeText( `${event.title}: ${task.title}. ${guidance} ${window.location.href}`,… | [task-card.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/task-card.tsx#L502) |

### move-button

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| {label} | disabled={move.isPending} | [move-button.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/move-button.tsx#L35) |
| {label} | disabled={move.isPending} | [move-button.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/move-button.tsx#L55) |
| {label} | onClick={() =&gt; { move.to(to); }} · disabled={move.isPending} | [move-button.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/move-button.tsx#L67) |

### stop-stream

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Stop the {backup ? "backup stream" : "stream"} at {provider.name} (opens in a new tab) | href={provider.stopUrl} | [stop-stream.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/stop-stream.tsx#L55) |

### use-go-live-now


| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| POST | `/events/${eventId}/stream/checks` | [use-go-live-now.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/use-go-live-now.ts#L37) |

## 服务端与测试证据

[launch-control.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/launch-control/launch-control.controller.ts) · [events.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/events/events.controller.ts) · [assets.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/assets/assets.controller.ts) · [streams.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/streams/streams.controller.ts) · [audience.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/attendees/audience.controller.ts) · [public.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/attendees/public.controller.ts) · [triage.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/triage/triage.controller.ts) · [chat.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/live/chat.controller.ts) · [polls.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/live/polls.controller.ts) · [questions.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/live/questions.controller.ts) · [watch.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/live/watch.controller.ts)

| 对应源码测试（本轮未执行完整套件） | 定位 |
|---|---|
| puts one scored assessment on the draft page before any settings are opened | [launch-control-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/launch-control-page.test.tsx#L159) |
| shows the readiness score and its evidence, but no next actions of its own | [launch-control-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/launch-control-page.test.tsx#L191) |
| links to the operations room, and to the report once completed | [launch-control-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/launch-control-page.test.tsx#L217) |
| offers the demo its test stream instead of an address field | [launch-control-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/launch-control-page.test.tsx#L242) |
| asks when the start or the end moves, for an event people registered for | [details-section.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/details-section.test.ts#L13) |
| does not ask when the time stays, nobody registered, or the event will not run as planned | [details-section.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/details-section.test.ts#L24) |
| offers changing the time until the event goes live | [details-section.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/details-section.test.ts#L45) |
| says who will be emailed only when they will be | [details-section.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/details-section.test.ts#L63) |
| never offers marking ready while blockers are left | [event-header.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/event-header.test.ts#L24) |
| leaves the task's own move to the card | [event-header.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/event-header.test.ts#L38) |
| offers no step forward while the task is still loading | [event-header.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/event-header.test.ts#L49) |
| offers going live early, confirmed, only while the task is to wait | [event-header.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/event-header.test.ts#L60) |
| puts the stages in their order | [lifecycle.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/lifecycle.test.ts#L6) |
| names each page plainly and describes what it is for | [event-tabs.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-tabs.test.tsx#L10) |
| links the report only once the event has ended, and says so before | [event-tabs.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-tabs.test.tsx#L30) |
| keeps to the titles on a phone, but still says why the report waits | [event-tabs.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-tabs.test.tsx#L50) |
| marks the current stage | [event-tabs.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-tabs.test.tsx#L62) |
| offers exactly the moves the API allows | [live-section.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/live-section.test.ts#L23) |
| offers nothing for a question merged into another | [live-section.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/live-section.test.ts#L42) |
| keeps what only this viewer knows when a question changes | [use-live.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/use-live.test.tsx#L87) |
| drops a question the viewer may no longer see | [use-live.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/use-live.test.tsx#L104) |
| keeps everything for a placeholder that names no question | [use-live.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/use-live.test.tsx#L116) |
| puts pinned questions first by slot, then the most voted, then the oldest | [use-live.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/use-live.test.tsx#L129) |
| joins after the snapshot, and rejoins from the last sequence after a reconnect | [realtime-connection.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/realtime-connection.test.ts#L116) |
| applies every chat event of a frame, in order (NFR-4: the server gathers them) | [realtime-connection.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/realtime-connection.test.ts#L150) |
| reloads the snapshot when the server says it is too far behind | [realtime-connection.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/realtime-connection.test.ts#L171) |
| stops when the session is ended, and says so | [realtime-connection.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/realtime-connection.test.ts#L197) |
| applies the replay, then live events held while the join was in flight, once each | [channel-sequence.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/channel-sequence.test.ts#L29) |
| does not mistake events that arrive during a slow join for a gap | [channel-sequence.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/channel-sequence.test.ts#L44) |
| ignores what the snapshot already had | [channel-sequence.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/channel-sequence.test.ts#L57) |
| puts events that arrive out of order back in order | [channel-sequence.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/channel-sequence.test.ts#L68) |
| publishes the trimmed answer, and not an empty one | [answer-form.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/answer-form.test.tsx#L30) |
| edits or removes an existing answer | [answer-form.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/answer-form.test.tsx#L53) |
| allows published and answered questions that were not merged | [answer-form.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/answer-form.test.tsx#L76) |
| saves a draft with its question and options, adding one | [polls-panel.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/polls-panel.test.tsx#L56) |
| does not save two options that are the same | [polls-panel.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/polls-panel.test.tsx#L86) |
| opens a draft, and closes the open poll | [polls-panel.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/polls-panel.test.tsx#L97) |
| offers no second open while a poll is open, and lets Analysts only look | [polls-panel.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/polls-panel.test.tsx#L123) |
| asks for suggestions, waits while the run is under way, and shows the groups and order | [triage-panel.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/triage-panel.test.tsx#L100) |
| merges only the groups the moderator chose | [triage-panel.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/triage-panel.test.tsx#L131) |
| dismisses the suggestions, which changes nothing | [triage-panel.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/triage-panel.test.tsx#L158) |
| comes back to a run waiting for a decision | [triage-panel.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/triage-panel.test.tsx#L229) |
| knows no other host, and no lookalike | [stream-provider.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/stream-provider.test.ts#L32) |

## 弹窗、菜单与展开区的源码定位

同一模板可被多个业务触发器复用；此表补充不一定有独立截图的分支。

|类型|标题或动态标签|源码|
|---|---|---|
|summary|Privacy notice version: {notice === "" ? "none" : notice}|[access-policy-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516/apps/web/src/features/launch-control/access-policy-section.tsx#L247)|
|AlertDialogTitle|{title}|[audience-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516/apps/web/src/features/launch-control/audience-section.tsx#L380)|
|AlertDialogTitle|Change the time?|[details-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516/apps/web/src/features/launch-control/details-section.tsx#L177)|
|summary|Event timeline|[event-header.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516/apps/web/src/features/launch-control/event-header.tsx#L183)|
|AlertDialogTitle|{label}?|[confirm-transition.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516/apps/web/src/features/launch-control/confirm-transition.tsx#L45)|
|AlertDialogTitle|Delete {deleting?.author.name ?? "this"}&apos;s message?|[live-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516/apps/web/src/features/launch-control/live-section.tsx#L368)|
|AlertDialogTitle|Reopen “{task.title}”?|[check-tick.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516/apps/web/src/features/launch-control/check-tick.tsx#L75)|
|summary|Where do I get this link?|[stream-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516/apps/web/src/features/launch-control/stream-section.tsx#L282)|
|summary|Just testing? Use a sample stream|[sample-streams.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516/apps/web/src/features/launch-control/sample-streams.tsx#L16)|

