# ops — redesigned UI specification

**Layout and change:** Full-width dark room; top event state/timer, metrics, video and source controls, chat/Q&A/polls, timeline/health. Independent realtime vs video state, operator vs analyst, actual player, no fictitious data or quality fields.

**Reference:** `screenshots/desktop/ops.png`, `screenshots/mobile/ops.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

**v1.1 correction:** Keep exact demo reset indicator. For 320×640 keep key controls within the first viewport; preserve actual source gates and accessible focus order. See `REVISION-v1.1.md`.

## Original source audit (verbatim)

# 直播运营室

路由 `/events/[eventId]/live` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28app%29/events/%5BeventId%5D/live/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

活动团队查看播出状态、当前观众、流健康、互动与事故。

**主要操作。** 看预览、计时、并发和时间线；主持人可暂停画面、恢复、选备用源、审核互动或结束。分析师主要观察。

**适用身份与场景。** Owner/Manager 主持并审核；Analyst 可看指标；观众另从 watch 进入。

**字段和业务含义。** On air 及计时是实际开播状态；Watching now、peak、expected、聊天/问题速率各有不同分母；事故、活动时间线用于定位变化。

**成功、失败与去向。** 实时未连接与播放故障是两种反馈；预览可静音、暂挂或主备切换；结束确认后报告结算。

**状态与限制。** LIVE 前后呈现不同主操作；备用源和健康条件决定可切换性；提前结束有不可逆确认，完成后进入本场报告。外部编码器需单独停止。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 直播前控制室 | Manager（演示） | /events/[eventId]/live | [mobile · 直播前控制室](../screenshots/mobile/ops-main-Manager-mobile.png) · [desktop · 直播前控制室](../screenshots/desktop/ops-main-Manager-desktop.png) |
| 直播指标只读 | Analyst | /events/[eventId]/live | [mobile · 直播指标只读](../screenshots/mobile/ops-readonly-live-Analyst-mobile.png) · [desktop · 直播指标只读](../screenshots/desktop/ops-readonly-live-Analyst-desktop.png) |
| 正在进行的投票 | Manager（演示） | /events/[eventId]/live | [desktop · 正在进行的投票](../screenshots/interactions/ops-poll-Manager-desktop.png) |
| 切换候场图的确认框 | Manager（演示） | /events/[eventId]/live | [desktop · 切换候场图的确认框](../screenshots/interactions/ops-hold-dialog-Manager-desktop.png) |
| 提前结束及编码器提示 | Manager（演示） | /events/[eventId]/live | [desktop · 提前结束及编码器提示](../screenshots/interactions/ops-end-modal-Manager-desktop.png) |
| 正在直播，预览已有画面 | Manager（演示） | /events/[eventId]/live | [desktop · 正在直播，预览已有画面](../screenshots/desktop/ops-on-air-Manager-desktop.png) · [mobile · 正在直播，预览已有画面](../screenshots/mobile/ops-on-air-Manager-mobile.png) |
| 结束前确认及外部编码器说明 | Manager（演示） | /events/[eventId]/live | [mobile · 结束前确认及外部编码器说明](../screenshots/interactions/ops-complete-confirm-Manager-mobile.png) · [desktop · 结束前确认及外部编码器说明](../screenshots/interactions/ops-complete-confirm-Manager-desktop.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 直播前控制室 | Operations room: Autumn product launch · Open incidents · What attendees see · Chat · Audience · Timeline | Launch Control · Operations room · Public page (opens in a new tab) · Audit trail · Chat 0 · Q&A 0 open · Polls · Your message · Send（禁用） · Show the figures · Launch Control Prepare and check · Operations room Run it live · Public page (opens in a new tab) What attendees see · Audit trail Every change |
| 直播指标只读 | Share with attendees | The attendees' link · Copy link · Turn the sound on |
| 正在进行的投票 | Options (2 to 6, each different) | Complete event early · Show the holding slate · Chat 1 · Q&A 1 open · New poll question · Option 1 · Option 2 · Add an option · Save as draft（禁用） · Close: Which session is most useful? |
| 切换候场图的确认框 | Show the holding slate? | Delete message from Studio Viewer |
| 提前结束及编码器提示 | Complete event early? | Show the stream again |
| 正在直播，预览已有画面 | Operations room: Quarterly all-hands | 见前列状态 |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### ops-room-page

区域：{room === undefined ? "Operations room" : `Operations room: ${room.event.title}`}、The live updates stopped、Open incidents、Stream down since {" "} {timeInZone(incident.openedAt, zone)}、Audience、Timeline、What attendees see、{title}。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| ← Launch Control | href={`/events/${eventId}`} | [ops-room-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/ops-room-page.tsx#L96) |
| Try again | onClick={retry} | [ops-room-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/ops-room-page.tsx#L149) |
| MoveButton | 查看所属组件的受控值或嵌套触发器 | [ops-room-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/ops-room-page.tsx#L454) |
| {COMPLETE_EARLY.label} | disabled={move.isPending} | [ops-room-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/ops-room-page.tsx#L461) |

### minute-chart

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Show the figures | 查看所属组件的受控值或嵌套触发器 | [minute-chart.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/charts/minute-chart.tsx#L144) |

### event-tabs

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| {content} | href={href} | [event-tabs.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/event-tabs.tsx#L114) |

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

### use-launch-control


| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| 读取或按配置调用 | `/events/${eventId}` | [use-launch-control.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/use-launch-control.ts#L30) |

### confirm-transition

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| {label} | 查看所属组件的受控值或嵌套触发器 | [confirm-transition.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/confirm-transition.tsx#L38) |
| {label} | disabled={disabled} | [confirm-transition.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/confirm-transition.tsx#L39) |
| Keep it | 查看所属组件的受控值或嵌套触发器 | [confirm-transition.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/confirm-transition.tsx#L50) |
| {label} | onClick={onConfirm} | [confirm-transition.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/confirm-transition.tsx#L51) |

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

### use-move


| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| POST | `/events/${eventId}/transitions` | [use-move.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/use-move.ts#L56) |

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

### share-with-attendees

区域：Share with attendees。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Audience | href={`/events/${event.id}#audience`} | [share-with-attendees.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/share-with-attendees.tsx#L40) |
| Audience | onClick={onShowAudience} · type=button | [share-with-attendees.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/share-with-attendees.tsx#L44) |
| The attendees' link | value={link} | [share-with-attendees.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/share-with-attendees.tsx#L61) |
| Copy link | onClick={() =&gt; { void navigator.clipboard.writeText(link).then( () =&gt; toast.success("Link copied, ready to send."), () =&gt; t… · type=button | [share-with-attendees.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/share-with-attendees.tsx#L70) |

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

### readiness-panel

区域：Readiness。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| {expanded ? "Hide " : "Show "} Scoring details | onClick={() =&gt; { setExpanded(!expanded); }} · type=button | [readiness-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/readiness-panel.tsx#L163) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| 读取或按配置调用 | `/events/${eventId}/readiness` | [readiness-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/readiness-panel.tsx#L43) |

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

### player

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Turn the sound on | onClick={() =&gt; { const element = video.current; if (element !== null) { element.muted = false; void element.play().catch(()… · type=button | [player.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/player.tsx#L376) |

### backup-switch

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Back to the main stream | onClick={() =&gt; { change.mutate(false); }} · disabled={change.isPending} | [backup-switch.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/backup-switch.tsx#L65) |
| Move attendees to the backup | onClick={() =&gt; { change.mutate(true); }} · disabled={change.isPending} | [backup-switch.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/backup-switch.tsx#L88) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| PUT | `/events/${room.event.id}/backup` | [backup-switch.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/backup-switch.tsx#L32) |
| change.mutate | false | [backup-switch.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/backup-switch.tsx#L71) |
| change.mutate | true | [backup-switch.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/backup-switch.tsx#L94) |

### hold-switch

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Show the stream again | onClick={() =&gt; { change.mutate(false); }} · disabled={change.isPending} | [hold-switch.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/hold-switch.tsx#L67) |
| Show the holding slate | 查看所属组件的受控值或嵌套触发器 | [hold-switch.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/hold-switch.tsx#L86) |
| Show the holding slate | disabled={change.isPending} | [hold-switch.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/hold-switch.tsx#L87) |
| Keep the stream | 查看所属组件的受控值或嵌套触发器 | [hold-switch.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/hold-switch.tsx#L106) |
| Show the holding slate | onClick={() =&gt; { change.mutate(true); }} | [hold-switch.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/hold-switch.tsx#L107) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| PUT | `/events/${eventId}/hold` | [hold-switch.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/hold-switch.tsx#L42) |
| change.mutate | false | [hold-switch.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/hold-switch.tsx#L72) |
| change.mutate | true | [hold-switch.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/hold-switch.tsx#L109) |

## 服务端与测试证据

[backup.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/live-ops/backup.controller.ts) · [hold.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/live-ops/hold.controller.ts) · [live-ops.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/live-ops/live-ops.controller.ts) · [chat.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/live/chat.controller.ts) · [polls.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/live/polls.controller.ts) · [questions.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/live/questions.controller.ts) · [watch.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/live/watch.controller.ts) · [streams.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/streams/streams.controller.ts) · [events.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/events/events.controller.ts)

| 对应源码测试（本轮未执行完整套件） | 定位 |
|---|---|
| says when attendees see the test stream, not the event (decision D) | [ops-room-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/ops-room-page.test.tsx#L143) |
| opens the event's stream with the session's cookies | [ops-room-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/ops-room-page.test.tsx#L160) |
| says the event is on air only while it is live | [ops-room-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/ops-room-page.test.tsx#L169) |
| shows the backup stream's state beside the main one, only when there is one (FR-ST-5) | [ops-room-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/ops-room-page.test.tsx#L182) |
| is one image, named and summarised for assistive technology | [minute-chart.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/charts/minute-chart.test.tsx#L15) |
| says one viewer, not one viewers | [minute-chart.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/charts/minute-chart.test.tsx#L32) |
| offers the same figures as a table | [minute-chart.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/charts/minute-chart.test.tsx#L52) |
| says so when there is nothing yet | [minute-chart.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/charts/minute-chart.test.tsx#L71) |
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
| never offers marking ready while blockers are left | [event-header.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/event-header.test.ts#L24) |
| leaves the task's own move to the card | [event-header.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/event-header.test.ts#L38) |
| offers no step forward while the task is still loading | [event-header.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/event-header.test.ts#L49) |
| offers going live early, confirmed, only while the task is to wait | [event-header.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/launch-control/event-header.test.ts#L60) |
| puts the stages in their order | [lifecycle.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/events/lifecycle.test.ts#L6) |
| knows no other host, and no lookalike | [stream-provider.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/stream-provider.test.ts#L32) |
| reconnects by itself when the picture stops, says so, and plays on once the stream is back | [player.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/player.test.tsx#L127) |
| covers the picture while it reconnects, with the holding slate, until the stream is back | [player.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/player.test.tsx#L151) |
| keeps the replayed seconds quiet under the cover, then gives the attendee their sound back | [player.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/player.test.tsx#L175) |
| offers to turn the sound on while the picture plays muted, and not once it is on | [player.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/player.test.tsx#L195) |
| takes a snapshot whole, and ignores a malformed one | [live-ops-state.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/live-ops-state.test.ts#L16) |
| needs a snapshot before anything else | [live-ops-state.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/live-ops-state.test.ts#L25) |
| updates the backup stream's status, and takes it away (FR-ST-5) | [live-ops-state.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/live-ops-state.test.ts#L31) |
| updates the stream status and the rates | [live-ops-state.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/ops-room/live-ops-state.test.ts#L49) |

## 弹窗、菜单与展开区的源码定位

同一模板可被多个业务触发器复用；此表补充不一定有独立截图的分支。

|类型|标题或动态标签|源码|
|---|---|---|
|summary|Show the figures|[minute-chart.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516/apps/web/src/features/charts/minute-chart.tsx#L144)|
|AlertDialogTitle|Delete {deleting?.author.name ?? "this"}&apos;s message?|[live-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516/apps/web/src/features/launch-control/live-section.tsx#L368)|
|AlertDialogTitle|{label}?|[confirm-transition.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516/apps/web/src/features/launch-control/confirm-transition.tsx#L45)|
|summary|Event timeline|[event-header.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516/apps/web/src/features/launch-control/event-header.tsx#L183)|
|summary|Privacy notice version: {notice === "" ? "none" : notice}|[access-policy-section.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516/apps/web/src/features/launch-control/access-policy-section.tsx#L247)|
|AlertDialogTitle|Show the holding slate?|[hold-switch.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516/apps/web/src/features/ops-room/hold-switch.tsx#L98)|

