# inbox — redesigned UI specification

**Layout and change:** Browser-scoped demo inbox, empty and message states, folded sensitive link and confirmation action; not actual mail service.

**Reference:** `screenshots/desktop/inbox.png`, `screenshots/mobile/inbox.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

## Original source audit (verbatim)

# 演示收件箱

路由 `/demo-inbox` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28public%29/demo-inbox/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

试用者在同一浏览器拿到虚构观众的确认邮件。

**主要操作。** 浏览消息、点确认/其他邮件动作；可展开完整链接。本包不展示完整凭据。

**适用身份与场景。** 对应浏览器中的演示访客；另一浏览器可以没有任何消息。

**字段和业务含义。** 消息标题、时间、正文和行动按钮；真实访问令牌只留在本地流程。

**成功、失败与去向。** 空态与已有消息态；确认动作去 verify，浏览器确认后回公开页。

**状态与限制。** 与当前演示浏览器关联，不是工作区通用邮件管理后台；无消息有空状态。真实工作区通过邮件投递。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 本浏览器暂无演示邮件 | 访客 | /demo-inbox | [desktop · 本浏览器暂无演示邮件](../screenshots/desktop/inbox-main-Guest-desktop.png) · [mobile · 本浏览器暂无演示邮件](../screenshots/mobile/inbox-main-Guest-mobile.png) |
| 本浏览器的虚构确认邮件，明文链接折叠 | 持演示收件箱的浏览器 | /demo-inbox | [mobile · 本浏览器的虚构确认邮件，明文链接折叠](../screenshots/mobile/inbox-populated-Inbox-mobile.png) · [desktop · 本浏览器的虚构确认邮件，明文链接折叠](../screenshots/desktop/inbox-populated-Inbox-desktop.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 本浏览器暂无演示邮件 | Demo inbox | 见前列状态 |
| 本浏览器的虚构确认邮件，明文链接折叠 | Confirm your registration for Autumn product launch | Confirm and join · Show the full links |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### demo-inbox

区域：{message.subject}。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| {linkLabel(part)} | href={part} | [demo-inbox.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/demo-inbox.tsx#L91) |
| Show the full links | 查看所属组件的受控值或嵌套触发器 | [demo-inbox.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/demo-inbox.tsx#L115) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| 读取或按配置调用 | "/public/demo-inbox" | [demo-inbox.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/demo-inbox.tsx#L19) |

## 服务端与测试证据

[demo.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/demo/demo.controller.ts) · [audience.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/attendees/audience.controller.ts) · [public.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/attendees/public.controller.ts) · [email-events.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/mail/email-events.controller.ts)

| 对应源码测试（本轮未执行完整套件） | 定位 |
|---|---|
| shows this browser's messages, with links to this site as named buttons | [demo-inbox.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/demo-inbox.test.tsx#L11) |

## 弹窗、菜单与展开区的源码定位

同一模板可被多个业务触发器复用；此表补充不一定有独立截图的分支。

|类型|标题或动态标签|源码|
|---|---|---|
|summary|Show the full links|[demo-inbox.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516/apps/web/src/features/public/demo-inbox.tsx#L115)|

