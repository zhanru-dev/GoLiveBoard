# verify — redesigned UI specification

**Layout and change:** Focused status/error/redirect surface. Successful verification should be automatic redirect in real app; preview manually simulates it only.

**Reference:** `screenshots/desktop/verify.png`, `screenshots/mobile/verify.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

## Original source audit (verbatim)

# 观众邮件确认

路由 `/e/[slug]/verify` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28public%29/e/%5Bslug%5D/verify/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

观众用一次性链接证明拥有报名邮箱。

**主要操作。** 打开邮件链接后自动确认，成功替换为已登录的活动公开页；失败时回公开页重新申请。

**适用身份与场景。** 尚未确认、从邮件到达的访客。

**字段和业务含义。** 一次性凭据确认报名者；成功响应给出所对应的活动 slug。

**成功、失败与去向。** 自动跳回公开页，随后才可看播；旧链接需重新获取；缺少片段时组件不会发确认请求。

**状态与限制。** 确认时重新判断政策、活动状态、撤销信息。无效或重复使用无法换取观众会话。成功是一次跳转，几乎没有稳定的成功页。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 无效验证链接 | 访客 | /e/[slug]/verify | [desktop · 无效验证链接](../screenshots/desktop/verify-main-Guest-desktop.png) · [mobile · 无效验证链接](../screenshots/mobile/verify-main-Guest-mobile.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 无效验证链接 | Confirm your registration | Back to the event page |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### verify-attendee

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Back to the event page | href={`/e/${slug}`} | [verify-attendee.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/verify-attendee.tsx#L49) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| POST | "/public/attendee-verifications" | [verify-attendee.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/verify-attendee.tsx#L30) |
| router.replace | `/e/${verified.slug}` | [verify-attendee.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/verify-attendee.tsx#L36) |

## 服务端与测试证据

[audience.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/attendees/audience.controller.ts) · [public.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/attendees/public.controller.ts)

| 对应源码测试（本轮未执行完整套件） | 定位 |
|---|---|
| uses the link's token once and opens the event page | [verify-attendee.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/verify-attendee.test.tsx#L18) |
| explains a used or expired link | [verify-attendee.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/public/verify-attendee.test.tsx#L41) |
