# watch — redesigned UI specification

**Layout and change:** Separate dark attendee room: video/slate, state and interactions; active chat, Q&A and polls, reconnect, waiting, hold, closed/read-only and revoked. Real HLS and scoped sessions remain.

**Reference:** `screenshots/desktop/watch.png`, `screenshots/mobile/watch.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

## Original source audit (verbatim)

# 观众观看与互动

路由 `/e/[slug]/watch` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28public%29/e/%5Bslug%5D/watch/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

已验证的观众在一场活动中候场、观看、聊天、提问、投票。

**主要操作。** 候场看等待图；直播后观看 HLS、控制声音、切换聊天/问答并参与投票；结束后阅读历史。

**适用身份与场景。** 绑定本活动的已验证 Attendee；员工运营和审核工具在 staff 页面。

**字段和业务含义。** 聊天序号和客户端重试标识处理补发；提问、赞同、答案、置顶和投票结果是不同数据；心跳用于出席统计。

**成功、失败与去向。** 候场、开播、暂挂、断线、结束、撤销分别影响视频与写权限；已结束保留只读互动。

**状态与限制。** 观众身份绑定活动；撤销/取消/归档时停止对应访问。审核状态影响内容可见性；实时重连用序号补齐。Ended 明确提示且停止写入。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 未验证访问观看页 | 访客 | /e/[slug] | [desktop · 未验证访问观看页](../screenshots/desktop/watch-guest-Guest-desktop.png) · [mobile · 未验证访问观看页](../screenshots/mobile/watch-guest-Guest-mobile.png) |
| 观众聊天已发送 | 本场已验证观众／处于验证流程 | /e/[slug]/watch | [desktop · 观众聊天已发送](../screenshots/interactions/watch-sent-Attendee-desktop.png) |
| 观众问答与投票入口 | 本场已验证观众／处于验证流程 | /e/[slug]/watch | [desktop · 观众问答与投票入口](../screenshots/interactions/watch-qa-Attendee-desktop.png) |
| 直播投票 | 本场已验证观众／处于验证流程 | /e/[slug]/watch | [mobile · 直播投票](../screenshots/interactions/watch-poll-Attendee-mobile.png) · [desktop · 直播投票](../screenshots/interactions/watch-poll-Attendee-desktop.png) |
| 已结束，只读历史 | 本场已验证观众／处于验证流程 | /e/[slug]/watch | [mobile · 已结束，只读历史](../screenshots/mobile/watch-ended-Attendee-mobile.png) · [desktop · 已结束，只读历史](../screenshots/desktop/watch-ended-Attendee-desktop.png) |
| 候场：已上传的测试等待画面 | 本场已验证观众／处于验证流程 | /e/[slug]/watch | [mobile · 候场：已上传的测试等待画面](../screenshots/mobile/watch-waiting-Attendee-mobile.png) · [desktop · 候场：已上传的测试等待画面](../screenshots/desktop/watch-waiting-Attendee-desktop.png) |
| 正在直播：已解码的示例视频 | 本场已验证观众／处于验证流程 | /e/[slug]/watch | [desktop · 正在直播：已解码的示例视频](../screenshots/desktop/watch-on-air-Attendee-desktop.png) · [mobile · 正在直播：已解码的示例视频](../screenshots/mobile/watch-on-air-Attendee-mobile.png) |
| 直播中暂挂，展示已上传的等待图 | 本场已验证观众／处于验证流程 | /e/[slug]/watch | [mobile · 直播中暂挂，展示已上传的等待图](../screenshots/mobile/watch-hold-Attendee-mobile.png) · [desktop · 直播中暂挂，展示已上传的等待图](../screenshots/desktop/watch-hold-Attendee-desktop.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 未验证访问观看页 | Autumn product launch · Register | Privacy notice (version 2026-11) · Name · Email address · I have read the privacy notice and agree to it. · Remind me a day and an hour before it starts. |
| 观众聊天已发送 | Chat | Turn the sound on · Chat 1 · Q&A 0 · Your message · Send（禁用） |
| 观众问答与投票入口 | Questions | Q&A 1 · Your question · Ask（禁用） · Vote for: When does the workshop begin? |
| 直播投票 | Live poll · Which session is most useful? | Opening · Workshop · Send answer（禁用） |
| 已结束，只读历史 | Poll results | 见前列状态 |
| 候场：已上传的测试等待画面 | Quarterly all-hands | Chat 0 |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### watch-room

区域：{info.title}。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Back to the event page | href={`/e/${slug}`} | [watch-room.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/watch-room.tsx#L232) |
| Chat and questions | 查看所属组件的受控值或嵌套触发器 | [watch-room.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/watch-room.tsx#L279) |

### public-ui

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| button | 查看所属组件的受控值或嵌套触发器 | [public-ui.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/public-ui.tsx#L23) |
| input | id={id} | [public-ui.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/public-ui.tsx#L51) |

### chat-panel

区域：Chat。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Delete message from {message.author.name} | onClick={() =&gt; { onDelete(message); }} · type=button | [chat-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/chat-panel.tsx#L205) |
| Try again | onClick={() =&gt; { onRetry(message.clientMessageId); }} · type=button | [chat-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/chat-panel.tsx#L226) |
| {unseen === 1 ? "1 new message" : `${String(unseen)} new messages`} {" "} ↓ | onClick={jump} · type=button | [chat-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/chat-panel.tsx#L244) |
| Your message Send | onSubmit={submit} | [chat-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/chat-panel.tsx#L255) |
| input | onChange={(change) =&gt; { setDraft(change.target.value); }} · value={draft} · id=chat-message | [chat-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/chat-panel.tsx#L259) |

### realtime-connection


| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| this.socket .timeout(ACK_TIMEOUT_MS) .emitWithAck | name | [realtime-connection.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/realtime-connection.ts#L163) |

### player

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Turn the sound on | onClick={() =&gt; { const element = video.current; if (element !== null) { element.muted = false; void element.play().catch(()… · type=button | [player.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/player.tsx#L376) |

### poll-card

区域：{poll.status === "OPEN" ? "Live poll" : "Poll results"}、{poll.question}。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| {poll.question} {poll.options.map((option) =&gt; ( &lt;label key={option.id} className="flex items-center g… Send an… | onSubmit={(submitted) =&gt; { submitted.preventDefault(); if (choice === undefined) return; setBusy(true); void onAnswer(poll, … | [poll-card.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/poll-card.tsx#L62) |
| {name} | onChange={() =&gt; { setChoice(option.id); }} · value={option.id} · type=radio | [poll-card.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/poll-card.tsx#L88) |

### questions-panel

区域：Questions。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Your question Ask | onSubmit={(form) =&gt; void submit(form)} | [questions-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/questions-panel.tsx#L66) |
| Ask a question | onChange={(change) =&gt; { setDraft(change.target.value); }} · value={draft} · id=question-body | [questions-panel.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/questions-panel.tsx#L74) |

## 服务端与测试证据

[chat.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/live/chat.controller.ts) · [polls.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/live/polls.controller.ts) · [questions.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/live/questions.controller.ts) · [watch.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/live/watch.controller.ts) · [backup.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/live-ops/backup.controller.ts) · [hold.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/live-ops/hold.controller.ts) · [live-ops.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/live-ops/live-ops.controller.ts) · [audience.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/attendees/audience.controller.ts) · [public.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/attendees/public.controller.ts)

| 对应源码测试（本轮未执行完整套件） | 定位 |
|---|---|
| shows the slate before the event, and reloads for the stream when it goes live | [watch-room.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/watch-room.test.tsx#L144) |
| puts the holding slate up at once, still watching, and reloads for the stream when it comes down (FR-RN-9) | [watch-room.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/watch-room.test.tsx#L166) |
| reloads for the stream when the holding slate comes down | [watch-room.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/watch-room.test.tsx#L208) |
| reloads for the backup stream when attendees are moved to it, and for the main one when they are moved back (FR-ST-5) | [watch-room.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/watch-room.test.tsx#L234) |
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
| reconnects by itself when the picture stops, says so, and plays on once the stream is back | [player.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/player.test.tsx#L127) |
| covers the picture while it reconnects, with the holding slate, until the stream is back | [player.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/player.test.tsx#L151) |
| keeps the replayed seconds quiet under the cover, then gives the attendee their sound back | [player.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/player.test.tsx#L175) |
| offers to turn the sound on while the picture plays muted, and not once it is on | [player.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/live/player.test.tsx#L195) |
