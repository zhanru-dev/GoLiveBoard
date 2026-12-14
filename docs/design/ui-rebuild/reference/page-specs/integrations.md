# integrations — redesigned UI specification

**Layout and change:** Owner only: endpoints, subscriptions and privacy section; delivery table and details/retry. Secure one-time signing secret and rotation; actual delivery responses and conditions.

**Reference:** `screenshots/desktop/integrations.png`, `screenshots/mobile/integrations.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

## Original source audit (verbatim)

# Webhook 集成

路由 `/settings/integrations` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/%28app%29/settings/integrations/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

Owner 配置把业务事件推给外部接收端，并查投递状态。

**主要操作。** 设 HTTPS 接收 URL、订阅事件、描述；管理端点、轮换密钥、查看投递及尝试、选择是否带观众个人信息。

**适用身份与场景。** Owner 管理；直接访问的 Analyst 得到受限态。

**字段和业务含义。** 端点 URL、订阅类型、active、说明、版本；投递有状态、尝试数、下次重试、上次响应和耗时。

**成功、失败与去向。** 能暂停、轮换签名或移除端点；人工重发按记录条件开放；敏感载荷默认关闭。

**状态与限制。** 普通成员不能管理。显示一次的签名密钥须妥善保存；重试和失败状态来自投递记录。静态审阅不向第三方试投递。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 端点配置与个人数据开关 | Owner | /settings/integrations | [desktop · 端点配置与个人数据开关](../screenshots/desktop/integrations-main-Owner-desktop.png) · [mobile · 端点配置与个人数据开关](../screenshots/mobile/integrations-main-Owner-mobile.png) |
| 直接访问的权限提示 | Analyst | /settings/integrations | [desktop · 直接访问的权限提示](../screenshots/desktop/integrations-denied-Analyst-desktop.png) · [mobile · 直接访问的权限提示](../screenshots/mobile/integrations-denied-Analyst-mobile.png) |
| 接收 URL 校验 | Owner | /settings/integrations | [desktop · 接收 URL 校验](../screenshots/interactions/integrations-invalid-Owner-desktop.png) · [mobile · 接收 URL 校验](../screenshots/interactions/integrations-invalid-Owner-mobile.png) |
| 测试夹具：已暂停端点和耗尽的投递；未向外发送 | Owner | /settings/integrations | [mobile · 测试夹具：已暂停端点和耗尽的投递；未向外发送](../screenshots/mobile/integrations-failed-delivery-Owner-mobile.png) · [desktop · 测试夹具：已暂停端点和耗尽的投递；未向外发送](../screenshots/desktop/integrations-failed-delivery-Owner-desktop.png) |
| 密钥轮换确认，未生成新密钥 | Owner | /settings/integrations | [desktop · 密钥轮换确认，未生成新密钥](../screenshots/interactions/integrations-rotate-Owner-desktop.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 端点配置与个人数据开关 | Integrations · Add an endpoint · Send these events · Personal data | Receiver URL · An event is ready (event.ready) · An event goes live (event.live) · An event completes (event.completed) · An event is cancelled (event.cancelled) · An attendee confirms their registration (attendee.registered) · Description (optional) · Add endpoint · Include the attendee's name and email address in attendee.registered webhooks. Off by default. Never sent for an attendee who has |
| 测试夹具：已暂停端点和耗尽的投递；未向外发送 | 同前 | Deliveries · Resume · Rotate secret · Delete |
| 密钥轮换确认，未生成新密钥 | Rotate the signing secret? | 见前列状态 |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### integrations-page

区域：Integrations、Deliveries、Add an endpoint、Personal data。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| input | onChange={(event) =&gt; { change.mutate(event.target.checked); }} · type=checkbox · disabled={workspace.data === undefined ／／ change.isPending} | [integrations-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/integrations-page.tsx#L104) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| 读取或按配置调用 | "/workspace" | [integrations-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/integrations-page.tsx#L83) |
| PATCH | "/workspace" | [integrations-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/integrations-page.tsx#L87) |
| change.mutate | event.target.checked | [integrations-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/integrations-page.tsx#L110) |

### deliveries

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Send again | onClick={() =&gt; { redeliver.mutate(delivery.id); }} · disabled={redeliver.isPending} | [deliveries.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/deliveries.tsx#L112) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| 读取或按配置调用 | `/webhook-deliveries?endpointId=${endpointId}&limit=50` | [deliveries.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/deliveries.tsx#L35) |
| POST | `/webhook-deliveries/${deliveryId}/redeliver` | [deliveries.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/deliveries.tsx#L43) |
| redeliver.mutate | delivery.id | [deliveries.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/deliveries.tsx#L117) |

### endpoint-form

区域：Send these events。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Send these events {WebhookEventType.options.map((type) =&gt; ( &lt;label key={type} className="flex items-cen… {erro… | onSubmit={(event) =&gt; void onSubmit(event)} | [endpoint-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/endpoint-form.tsx#L69) |
| Receiver URL | type=url | [endpoint-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/endpoint-form.tsx#L76) |
| input | value={type} · type=checkbox | [endpoint-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/endpoint-form.tsx#L93) |
| Description (optional) | 查看所属组件的受控值或嵌套触发器 | [endpoint-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/endpoint-form.tsx#L104) |
| Add endpoint | type=submit · disabled={isSubmitting} | [endpoint-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/endpoint-form.tsx#L109) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| POST | "/webhook-endpoints" | [endpoint-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/endpoint-form.tsx#L44) |
| create.mutateAsync | values | [endpoint-form.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/endpoint-form.tsx#L55) |

### endpoints-list

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Deliveries | onClick={() =&gt; { onSelect(endpoint.id); }} | [endpoints-list.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/endpoints-list.tsx#L116) |
| {endpoint.active ? "Pause" : "Resume"} | onClick={() =&gt; { toggle.mutate(endpoint); }} · disabled={toggle.isPending} | [endpoints-list.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/endpoints-list.tsx#L126) |
| {label} | 查看所属组件的受控值或嵌套触发器 | [endpoints-list.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/endpoints-list.tsx#L172) |
| {label} | 查看所属组件的受控值或嵌套触发器 | [endpoints-list.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/endpoints-list.tsx#L173) |
| Keep it | 查看所属组件的受控值或嵌套触发器 | [endpoints-list.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/endpoints-list.tsx#L183) |
| {label} | onClick={onConfirm} | [endpoints-list.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/endpoints-list.tsx#L184) |

| 请求 / 状态更新 | 入口 | 位置 |
|---|---|---|
| 读取或按配置调用 | "/webhook-endpoints" | [endpoints-list.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/endpoints-list.tsx#L41) |
| PATCH | `/webhook-endpoints/${endpoint.id}` | [endpoints-list.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/endpoints-list.tsx#L53) |
| POST | `/webhook-endpoints/${endpoint.id}/rotate-secret` | [endpoints-list.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/endpoints-list.tsx#L65) |
| DELETE | `/webhook-endpoints/${endpoint.id}` | [endpoints-list.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/endpoints-list.tsx#L77) |
| toggle.mutate | endpoint | [endpoints-list.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/endpoints-list.tsx#L131) |
| rotate.mutate | endpoint | [endpoints-list.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/endpoints-list.tsx#L141) |
| remove.mutate | endpoint | [endpoints-list.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/endpoints-list.tsx#L149) |

### secret-notice

区域：Copy the signing secret now。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| Copy | onClick={() =&gt; { void navigator.clipboard.writeText(secret).then( () =&gt; toast.success("Copied"), () =&gt; toast.error("Could n… | [secret-notice.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/secret-notice.tsx#L28) |
| I have saved it | onClick={onDone} | [secret-notice.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/secret-notice.tsx#L39) |

## 服务端与测试证据

[webhooks.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/webhooks/webhooks.controller.ts) · [workspace.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/workspaces/workspace.controller.ts)

| 对应源码测试（本轮未执行完整套件） | 定位 |
|---|---|
| tells other roles that only Owners manage webhooks | [integrations-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/integrations-page.test.tsx#L62) |
| adds an endpoint and shows its secret once | [integrations-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/integrations-page.test.tsx#L70) |
| asks for at least one event, and shows the API's refusal of the URL | [integrations-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/integrations-page.test.tsx#L105) |
| pauses an endpoint with the version it was loaded at | [integrations-page.test.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/integrations/integrations-page.test.tsx#L142) |

## 弹窗、菜单与展开区的源码定位

同一模板可被多个业务触发器复用；此表补充不一定有独立截图的分支。

|类型|标题或动态标签|源码|
|---|---|---|
|AlertDialogTitle|{title}|[endpoints-list.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516/apps/web/src/features/integrations/endpoints-list.tsx#L179)|

