# jeeflow-ui — 流程中心（monorepo）

> jeeflow 工作流引擎的**通用流程前端**。目标：可集成到任意业务系统的流程中心组件
> （Vue3 同栈 npm 组件包 + 若依/异栈系统 iframe 壳）。
> 数据层完全基于**统一门面**（门面定义 48 个方法 / 47 个不同 action URL，其中 40 个已被组件消费；见 [规范 06 · 统一门面接口文档](https://jeeflow-doc.mldong.com/spec/06-facade.html)）——
> 后端框架无关，任意实现了 `/wf/**` 转发的后端均可对接。

## 仓库结构

```
jeeflow-ui/
├── packages/ui-kit/     # @mldong/jeeflow-ui 组件包（数据层已完成，组件阶段 1 拆出）
├── apps/demo/           # 演示站（薄壳：多后端切换 + 演示数据）
└── apps/embed/          # iframe 壳站点（阶段 3：token 注入 + postMessage + 白标）
```

## 快速开始（ui-kit 数据层）

```ts
import { JeeflowUiProvider, useJeeflowUi } from '@mldong/jeeflow-ui'

// 1. 注入配置（门面 3 点 + 宿主 adapters）
<JeeflowUiProvider :config="{
  baseUrl: 'http://localhost:8100',
  getToken: () => store.token,
  getOperator: () => store.userId,
  hasPermission: (codes) => hasAny(codes),
  adapters: {
    listUsers: (kw, ctx) => sysUserSelect(kw),   // 抄送/转办/委托；candidate+taskId 仍走引擎
    getDict: (code) => dictApi(code),            // SchemaForm ApiDict
    upload: (file) => oss.put(file),             // 附件；不传则只存文件名
  },
}">
  <App />
</JeeflowUiProvider>

// 2. 任意组件内调用门面（48 方法 / 47 action URL；未消费的 8 个见 api.ts 头注）
const { api, can } = useJeeflowUi()
const todos = await api.processTask.todoList({ pageNum: 1, pageSize: 10 })
await api.processTask.execute(taskId, SubmitType.AGREE, { tf_approvalComment: '同意' })
```

### 宿主 adapters

ui-kit **不调用**宿主 REST（无 `/sys/user/select`）。选人 / 字典 / 上传由宿主注入；缺哪个，对应控件降级（角色那一路见下表 `listRoles` 行）。

| adapter | 用途 | 不传时 |
|---------|------|--------|
| `listUsers(keyword, ctx)` | 抄送 / 转办 / 委托 / 指定下一处理人 / 设计器指派 | 选人提示「请注入 listUsers」 |
| `getUsersByIds(ids)` | 已选用户 chips 回显姓名 | 显示 userId |
| `listRoles(keyword)` | 设计器按角色指派——⚠️ **已声明未接线**：包内无任何调用点 | 无影响（当前包不消费） |
| `getDict(code)` | SchemaForm `ApiDict` | 空下拉 |
| `upload(file)` | 发起附件 / SchemaForm `Upload` | 只存文件名 |

接线现状（grep 实测）：`getDict` → `JfSchemaForm.vue:220-228`，`upload` → `JfSchemaForm.vue:204-206` + `JfInitiateExtras.vue:126-128`，`listUsers` / `getUsersByIds` → `JfUserPicker.vue:120-142`，均为真实消费。`listRoles` 只在 `adapters.ts:59` 有类型声明（`JeeflowRoleRow` 亦仅服务于它），全包零调用点——注入它目前不产生任何效果；按角色指派要等设计器能力定档后再接（不在本文承诺范围）。另 `listUsers` 的「设计器指派」这一路，包内组件最高只传到 `scene="assignee"` 的类型定义，实际由宿主自挂 `JfUserPicker scene="assignee"` 才会走到。

选人优先级：`scene=candidate` 且有 `taskId` → 门面 `processTask/candidatePage`；否则 `adapters.listUsers`。流程 JSON 的 `selectUserApi` 只作为 `ctx.apiHint`，ui-kit 不直接 fetch。

顶层 `listUsers` 仍可用（已废弃），会自动并入 `adapters.listUsers`。

### 宿主主题变量

组件全量走 `--jf-*` CSS 变量换肤。**变量全集现读 `packages/ui-kit/src/style.css` 的 `:root` 块**（本文不逐条抄录，避免与源码脱节），宿主在自己样式里重定义即可，注意引入顺序需晚于 `dist/style.css`。

以下几枚此前**只读不声明**（靠调用点内联兜底生效），本轮起的处置：

| 变量 | 唯一/各调用点内联兜底 | 处置 |
|------|----------------------|------|
| `--jf-mask-bg` | `rgba(0, 0, 0, .35)`（`ui/JfDrawer.vue:80`） | 已补 `:root` 声明，值与兜底逐字相同 → 渲染零变化 |
| `--jf-text-muted` | `#999`（`ui/JfDrawer.vue:96`） | 已补 `:root` 声明，同上；与既有的 `--jf-muted: #9ca3af` 是两枚不同色值的变量，非重复 |
| `--jf-primary-soft-border` | `#bae0ff`（`style.css:102`） | 已补 `:root` 声明，同上 |
| `--jf-hover-bg` | **三处兜底互不一致**：`#f5f7fa`（`ui/JfUserPicker.vue:199`）/ `#f5f5f5`（`ui/JfDrawer.vue:98`）/ `#fafbfc`（`style.css:109`、`drawers/InstanceDetailDrawer.vue:354`） | **不声明**——补任何单一值都会把其中两处以上的观感改掉，需 owner 先定基准再收敛 |
| `--jf-text-3` | `#9ca3af`（`apps/demo/src/App.vue:196`） | **不声明**——唯一消费点在 demo 壳里，不在发布包内，宿主拿不到 |

另：包内还有 `--jf-chip-bg` / `--jf-done-soft` / `--jf-warn-soft` 三枚同样只读不声明的变量（各一处调用点、兜底单一），本轮未动。

ui-kit **当前没有 i18n 机制**：组件文案全部硬编码中文，无语言包、无 locale 注入点（demo 站 URL 上的 `?lang=` 是**后端栈**切换，与界面语言无关，见 `apps/demo/src/App.vue:83-86` 的 `LANG_MAP`）。

## 开发

```bash
pnpm install
pnpm dev          # 启动演示站（默认 :5173；端口占用时自动递增）
pnpm build        # 构建全部（ui-kit 库模式 + demo）

# embed iframe 壳（异栈系统接入样板）
cd apps/embed && pnpm dev      # 默认 :5176；public/host.html 为宿主示例页
```

## 阶段路线

| 阶段 | 内容 | 状态 |
|------|------|------|
| 0 | monorepo 骨架 + 数据层（types/api/provider/表单注册表） | ✅ |
| 1 | 核心组件拆出（全量页面/抽屉/人员选择器/工作台，门面 48 方法中 40 个已消费） | ✅ |
| 2 | npm 发布 `@mldong/jeeflow-ui` + demo 薄壳化 + 集成文档 | ✅ npm 已发布（版本号现读 registry，见「集成」节）；文档已写 |
| 3 | iframe 壳（embed）：URL+postMessage 双通道注入 + 事件上报 + 白标 | ✅ |

## 集成（宿主怎么接）

能力边界、Vue 整页/拆组件、iframe、adapters：**以文档站为准**（也可按此对照源码）。

- 文档：[指南 13 · jeeflow-ui 流程中心](https://jeeflow-doc.mldong.com/guides/13-jeeflow-ui)
- 源码样板：`apps/demo`（同栈）、`apps/embed`（iframe）

`@mldong/jeeflow-ui` **已发布到 npm**（1.x 线，源码在本仓 `packages/ui-kit`）。**当前版本号不写死在文档里**——以 npm registry 为唯一真相，现读：

```bash
npm view @mldong/jeeflow-ui version      # 或看 https://www.npmjs.com/package/@mldong/jeeflow-ui
```

安装：`pnpm add @mldong/jeeflow-ui`（peerDeps 需 `vue ^3.4`）＋样式 `import '@mldong/jeeflow-ui/dist/style.css'`。本地联调仍可 clone 本仓 `pnpm install && pnpm dev`。

## 相关

- 统一门面接口文档：[jeeflow-doc · 规范 06](https://jeeflow-doc.mldong.com/spec/06-facade.html)
- 流程定义配置项参考：[jeeflow-doc · 规范 02](https://jeeflow-doc.mldong.com/spec/02-flow-definition.html)
- 设计器：[mldong-flow-designer-plus](https://www.npmjs.com/package/mldong-flow-designer-plus)（钉钉风格，canvas/dingtalk 双模式）

## License

Copyright © 2025-2026 mldong

Licensed under the Apache License, Version 2.0.
See [LICENSE](./LICENSE) and [NOTICE](./NOTICE).
