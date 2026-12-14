# how — redesigned UI specification

**Layout and change:** Editorial article with system boundaries, in-page topics and demo CTA; retain ALL actual technical sections, diagrams and evidence links from source, not the abbreviated sample copy.

**Reference:** `screenshots/desktop/how.png`, `screenshots/mobile/how.png`, `coverage-matrix.csv` state rows, and `prototype/app.js` renderer.

**Implementation requirement:** keep original URL, condition-dependent visibility, fields, handlers, API, feedback and existing role/tenant guards in source documentation below. Preview is synthetic; all original functionality, including any fields absent from mock, must remain in implementation. If the production state needs extra space, follow tokens and component specs rather than dropping it.

---

## Original source audit (verbatim)

# 实现说明

路由 `/how-its-built` · [页面源码](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/app/how-its-built/page.tsx) · [截图总索引](../screenshot-index.html)

## 使用任务

招聘者或技术评估者查看系统如何支撑一次实际直播。

**主要操作。** 阅读架构、机制与证据，沿文内导航定位专题，再回首页或进入试用。

**适用身份与场景。** 产品说明面向公开访客，各角色看到相同内容。

**字段和业务含义。** 架构图、工程决策和验证证据是陈述性内容。

**成功、失败与去向。** 可直接深链进入；阅读后可到首页或试用。不存在保存、发布或写入动作。

**状态与限制。** 静态说明和示例只用于理解系统，不改变活动、数据或权限。

## 本地浏览器实测

角色是访问当时的身份；未登录跳回公开页、无权提示和缺失链接均保留为独立状态。相同状态在两种尺寸的图片并列。

| 状态 | 访问身份 | 实际到达 | 截图 |
|---|---|---|---|
| 公开技术说明 | 访客 | /how-its-built | [desktop · 公开技术说明](../screenshots/desktop/how-main-Guest-desktop.png) · [mobile · 公开技术说明](../screenshots/mobile/how-main-Guest-mobile.png) |
| 完整纵向页面，用于审核首屏以外的分区 | 访客 | /how-its-built | [desktop · 完整纵向页面，用于审核首屏以外的分区](../screenshots/desktop/how-full-Guest-desktop.png) · [mobile · 完整纵向页面，用于审核首屏以外的分区](../screenshots/mobile/how-full-Guest-mobile.png) |

## 功能区域与可见操作

下表取自渲染后的标题、标签和交互控件。补充控件按首次出现的状态排列；完整页面中的固定导航见 [导航说明](../user-flows.md)。

| 观察位置 | 新出现的区域 | 新出现的操作 / 字段 |
|---|---|---|
| 公开技术说明 | How GoLiveBoard is built · Two paths to one host · A request · A release · Decisions, and what they cost · A modular monolith, not services · The database enforces every race that matters · Side effects leave through an outbox · Chat guarantees come from a journal, not the socket · Video stays with the customer's provider · The model sees labels, never IDs · One host, not containers on ECS behind a load balancer · How a commit reaches production · The evidence · Limits, stated plainly | /api/v1/openapi.json · Source · Architecture · The decision record · The runbook · Engineering standards · Security review · Accessibility audit · Load test · A real live stream · A backup stream · Runbooks · Production readiness |

## 条件控件与真实连接

按页面组合的源码组件追踪。英文标签保留界面原文。动态标签可能显示为模板表达式；定位行可阅读其所属条件与完整处理器。没有独立提交的字段通过所属表单一起保存。

### how-built-page

区域：How GoLiveBoard is built、{decision.title}、{title}、{label}。

| 控件 / 字段 | 实际绑定（跳转、事件、禁用条件等） | 位置 |
|---|---|---|
| GoLiveBoard | href=/ | [how-built-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/how-built/how-built-page.tsx#L33) |
| GitHub | href={REPOSITORY} | [how-built-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/how-built/how-built-page.tsx#L40) |
| /api/v1/openapi.json | href=/api/v1/openapi.json | [how-built-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/how-built/how-built-page.tsx#L59) |
| Source | href={onGitHub(figure.source)} | [how-built-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/how-built/how-built-page.tsx#L77) |
| Architecture | href={onGitHub(ARCHITECTURE_DOC)} | [how-built-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/how-built/how-built-page.tsx#L96) |
| The decision record | href={onGitHub(decision.record)} | [how-built-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/how-built/how-built-page.tsx#L119) |
| The runbook | href={onGitHub(ROLLBACK_RUNBOOK)} | [how-built-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/how-built/how-built-page.tsx#L142) |
| {item.title} | href={onGitHub(item.path)} | [how-built-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/how-built/how-built-page.tsx#L156) |
| Home | href=/ | [how-built-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/how-built/how-built-page.tsx#L182) |
| Source on GitHub | href={REPOSITORY} | [how-built-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/how-built/how-built-page.tsx#L185) |
| Docs | href={`${REPOSITORY}/tree/main/docs`} | [how-built-page.tsx](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/web/src/features/how-built/how-built-page.tsx#L188) |

## 服务端与测试证据

[demo.controller.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/demo/demo.controller.ts)

按模块检查服务端用例：[demo.int.test.ts](https://github.com/zhanru-dev/GoLiveBoard/blob/c041516f1af6bfba8829396b4a5facd7b6ea0df2/apps/api/src/demo/demo.int.test.ts)。
