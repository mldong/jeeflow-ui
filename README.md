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
├── apps/embed/          # iframe 壳站点（阶段 3：token 注入 + postMessage + 白标）
└── scripts/             # 发布形态冒烟 smoke-published.mjs（见「开发」节）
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

上面的 `<JeeflowUiProvider>` 只是组件形态。非组件宿主拿的是同一套能力：本仓两个样板（`apps/demo/src/main.js:44,75`、`apps/embed/src/main.js:82,134`）走的是 `createJeeflowUi(cfg)` ＋ 手动 `app.provide(JeeflowUiKey, ctx)`，Provider 内部无非也是 `createJeeflowUi(props.config)` 再挂一个 `watch`——所以下一节的稳定壳 / `update()` / `readonly config` 语义两条路一致，不是 Provider 独享。

### 换配置与 `can()` 语义

- `:config` 被换成**另一个对象**时即时生效：api / can / adapters / config 重新绑定新 `baseUrl` / `getToken` / `getOperator` / `hasPermission` / `permissionMode` / `adapters`，而**宿主注册的业务表单不会丢**——注册表实例在 Provider 生命周期内唯一。
- **组件里解构出来的引用同样跟随新配置**：`ctx.api` / `ctx.adapters` / `ctx.config` 是身份稳定壳（只换指向、不换对象），所以 setup 里的 `const { api, config, can } = useJeeflowUi()` 在 update 之后取到的就是新配置的值——`ApproveDrawer` 的转办正是靠这条拿到新 `getOperator`（`drawers/ApproveDrawer.vue:266` 解构、`:638` 用 `config.getOperator()` 作 `fromActor`）。注意壳**不等于**宿主传入的那份对象（`ctx.config !== props.config`），别拿它做 `===` 判等或原地写回。三份壳的机制并不相同：`api` / `config` 是 `Proxy`（转发到"当前那份"门面 / 配置），`adapters` 是**就地改内容**的普通对象（`update()` 先清空自有键再 `Object.assign`），所以 `ctx.adapters.listUsers` 这类**顶层方法**引用也会跟随。
- **两枚壳都是只读面：读转发、写硬拒**。`api` / `config` 两枚 `Proxy`（`provider.ts` 的 `createStableApi` / `createStableConfig`）读侧全量转发到"当前那份"门面 / 配置：`get`（receiver 显式传内层对象）、`has`、`ownKeys`、`getOwnPropertyDescriptor`（只把描述符的 `configurable` 报成 `true`），`in` / `Object.keys` / spread 一律看得到。写侧 **`set` / `deleteProperty` / `defineProperty` / `preventExtensions` 四枚陷阱在两枚壳上都当场抛 `TypeError`**，`api` 壳的报错文案直接指回注入缝（`api 只读：赋值 "flow" 无效。注入请走 config 的 fetchImpl / onRequest`）。于是 `api.flow = fn`、`delete api.processTask`、`Object.defineProperty(api, k, {...})`，以及把 `Object.freeze` / `Object.seal` / `Object.preventExtensions` 作用到任一枚壳上，现在全是硬错——不存在"先假成功、换配置再蒸发"那条静默路。唯一放行的是 Vue `markRaw()` 写的那枚 `__v_skip`（`configurable: true`）：两枚壳都接受并**转发到内层对象**，不碰壳自己那个空 target。拒完不留后遗症，`in` / `Object.keys` / spread / `update()` 照常（逐枚判据钉在 `src/__tests__/api-shell.spec.ts`）。要在请求层注入（测试替身 / 加 header / 改 body）走 `JeeflowApiConfig` 的 `fetchImpl` 与 `onRequest`，不要 patch 门面。
- **四条真限制**（稳定壳帮不到的地方）：
  - **别缓存嵌套引用**。壳只转发 `api.xxx` / `config.xxx` 这一层读取：`const pd = api.processDefine`、`const todo = api.processTask.todoList` 抓到的是**当时那份门面实例里的对象**，而 `ctx.update()` / 换 `:config` 会 `createJeeflowApi` 重建门面，缓存里那个仍绑旧 `baseUrl` / `getOperator`（实测：update 前抓的 `api.processTask.todoList` 在 update 后调用仍打到 `/base-a/wf/processTask/todoList`，从壳上重读一次才走 `/base-b/...`；`api.processDefine` 与缓存那份已非同一对象）。要跟随新配置，就每次写全 `api.processTask.todoList(...)`，或换完配置重新取一次引用。
  - **经壳调用 `config` 里的方法，`this` 是壳而不是宿主对象**。取值器不受影响（`get` 陷阱把 receiver 显式传成当前配置对象，实测宿主 class 上的 `derived` 里 `this === 宿主对象`）；简写方法经壳调用时 `this` 落成壳（实测 `cfg.isShell()` 返回 `true`），只是靠"壳再转发一次字段读取"侥幸能用。**类实例配置因此不支持**：私有字段当场抛 `TypeError: Cannot read private member #tok from an object whose class did not declare it`，原型方法也不出现在 `Object.keys(ctx.config)`（壳转发的是自有键）。宿主那份 `config` 请写成普通对象 + 闭包函数，别传 class 实例。
  - **`markRaw()` 的标记活不过 `update()`**。放行的 `__v_skip` 是转发写进**内层那份对象**的（实测 `hostCfg.__v_skip === true`），不是打在壳上；换成新 `:config` 后内层指向新对象，标记自然不在（实测 update 后 `Object.getOwnPropertyNames(ctx.config).includes("__v_skip") === false`）。靠它挡 Vue 响应式包装的宿主，换完配置要重新 `markRaw(ctx.config)` 一次。
  - **调试器里两枚壳都显示成 `{}`**。Proxy 的 target 是一枚空对象，Node/V8 的 `util.inspect`（`console.log` 走的就是它）只读 target，于是 `util.inspect(ctx.api)` 与 `util.inspect(ctx.config)` 都打印成 `{}`；只有显式开 `showProxy` 才看得到 `Proxy [{}, { get, has, ownKeys, ... }]`。枚举与调用其实全通（实测同一刻 `Object.keys(ctx.api).length === 6`、`Object.keys(ctx.api.processTask).length === 13`）。别在断点或日志里凭一个 `{}` 判定壳是空的——要看形状用 `Object.keys(ctx.api)` / `JSON.stringify(ctx.api)`。
- `ctx.config` **只读**：类型上是 `readonly`，且这是**行为变更**——`ctx.config = x`（`config` 现在是 getter-only 访问器属性）、`ctx.config.baseUrl = x`、`delete ctx.config.baseUrl`、`Object.defineProperty(ctx.config, ...)`、`Object.freeze(ctx.config)`（Proxy 的 `set` / `deleteProperty` / `defineProperty` / `preventExtensions` 四枚陷阱）**当场抛 `TypeError`**（ESM 恒严格模式）。1.0.x 上 `config` 只是返回对象上的普通数据属性，赋值不报错、也**不会重建门面**（`api` / `adapters` 建上下文时算一次，旧版没有 `update()`），改完看起来成功其实仍在旧配置上——故现在改成硬抛。换配置只有两条**等价**入口——整体替换 `:config` 对象，或调 `ctx.update(nextCfg)`；`Provider` 收到新对象时做的就是后者（`provider.ts` 中 `JeeflowUiProvider` 的 `watch(() => props.config, ..., { flush: 'sync' })`）。
- ⚠️ **`:config` 必须是稳定引用**（`ref` / `reactive` / setup 里的一份常量对象）。Provider 侧是 `watch(() => props.config, ..., { flush: 'sync' })` ＋ `update()` 开头的 `next === current` 短路——判据只有对象身份。模板里写行内字面量 `:config="{ baseUrl: ..., adapters: {...} }"`，父组件**每次重渲染都会产出一个新对象**，于是每次都重建门面（`createJeeflowApi` + `adapters` 清空重写），这是实打实的性能坑。
- 原地改 `config` 的字段：`baseUrl` / `getOperator` / `getToken` / `hasPermission` 按次求值即生效（函数式 baseUrl 的 SPA 热切后端就靠这条，见 `apps/demo/src/main.js`）。只改 `adapters` 里的函数或换 `fetchImpl` 不在此列——它们是建上下文/建门面时取一次的，请整体换 `:config` 对象（或调 `ctx.update()`）。
- 非组件宿主（`app.provide(JeeflowUiKey, createJeeflowUi(cfg))`，见 `apps/demo` / `apps/embed`）走的是同一个 `createJeeflowUi`，**上面那节只读壳与真限制对他们同样成立**（不是"只有 Provider 才只读"）；如需换配置，调 `ctx.update(nextCfg)`（注册表内容保留），或把自建 registry 作第二个参数传进去在多份上下文间共享：`createJeeflowUi(cfg, registry)`。
- `can(codes)`：注入 `hasPermission` 时只认宿主返回值（多码 OR 由宿主实现，包内不改写码集）。**未注入时默认一律放行（fail-open）**——这是 1.0.x 以来的既有默认，不改。需要"没接权限就当没权限"的宿主显式声明：

```ts
:config="{ baseUrl: '/api', getOperator: ..., hasPermission: (codes) => userCodes.some(c => codes.includes(c)), permissionMode: 'closed' }"
```

`permissionMode: 'open' | 'closed'`（缺省 `'open'`）只在**未注入 `hasPermission`** 时接管缺省值；注入了就以宿主判定为准。该开关声明在 `JeeflowApiConfig` 上，`createJeeflowApi(...).can` 与 `useJeeflowUi().can` 走同一份判定函数（`resolvePermission`），两条路语义一致——直接吃 `createJeeflowApi` 的老宿主一旦设了 `permissionMode: 'closed'`，其 `can` 也会转为 fail-closed。

### 权限码清单（选 `permissionMode: 'closed'` 前必读）

包内查询的是 **三段码 `wf:{模块}:{方法}`**，**不是**门面的 action URL：同一个入口，action 写作 `processTask/execute`、码写作 `wf:processTask:execute`（`api.ts` 里 `JeeflowApiConfig.hasPermission` 的注释就是这条，别按 URL 拼码）。当前组件实际会问这 **14 枚**，现读口径＝组件源文件里 `can([...])` 的码集（`grep -rhoP --include=*.vue --include=*.ts --exclude-dir=__tests__ "wf:[a-zA-Z]+:[a-zA-Z]+" packages/ui-kit/src | sort -u`——限定 `.vue`/`.ts` 且排除 `__tests__`，否则测试里顺手写到的码也算进码集；本小节与源码同代由 `src/__tests__/packaging.spec.ts` 的门禁断言钉住，改组件的码集必须同步这张表）：

| 权限码 | 控制的入口 |
|--------|-----------|
| `wf:processDefine:remove` | 流程定义「删除」 |
| `wf:processDefine:upAndDown` | 流程定义「启用/停用」 |
| `wf:processDefine:startAndExecute` | 发起抽屉「发起」 |
| `wf:processDesign:save` | 设计稿「新建流程」「导入 JSON」 |
| `wf:processDesign:deploy` | 设计稿「发布」（生成新版本定义） |
| `wf:processDesign:redeploy` | 设计稿「重新发布」（覆盖最新定义，版本号不变） |
| `wf:processDesign:remove` | 设计稿「删除」 |
| `wf:processInstance:withdraw` | 我的申请 / 实例详情「撤回」 |
| `wf:processInstance:createCCInstance` | 抄送列表 / 实例详情「抄送」 |
| `wf:processSurrogate:save` | 委托代理「新增委托」 |
| `wf:processSurrogate:remove` | 委托代理「删除」 |
| `wf:processTask:execute` | 待办「办理」「协办」、已办「撤回」、审批抽屉的同意/拒绝/退回/退回发起人/会签拒绝/跳转/加签/协办/撤回动态会签 |
| `wf:processTask:transfer` | 待办「转办」、审批抽屉「转办」 |
| `wf:processTask:surrogate` | 待办「委托」 |

**已闭合的判定面**（C6）：待办办理入口、已办撤回、发起提交、委托删除、转办、全部 `processTask/execute` 办理动作都已走 `can()`；缺省 `permissionMode: 'open'` 时一律放行，所以 demo/embed 行为不变。`JfLayout` 侧边菜单的 `perms` 仍由宿主自定义（包内只负责 `can(m.perms)` 过滤，不约定格式）。

`JfLayout.vue` 侧边菜单的 `perms` 由**宿主自己定义**（包内只负责 `can(m.perms)` 过滤，不约定格式，见 `layout/JfLayout.vue:83`）。宿主权限体系里没有上面这些码就选 `'closed'` 的话，结果是**所有按钮消失**——尤其**照门面 URL 猜码形**（把 `wf:processTask/execute` 之类写进自己的码集）时，判定会全数落空；要么按三段码补齐码集，要么保持缺省 `'open'`。

### 宿主 adapters

ui-kit **不调用**宿主 REST（无 `/sys/user/select`）。选人 / 字典 / 上传由宿主注入；缺哪个，对应控件降级（角色那一路见下表 `listRoles` 行）。

| adapter | 用途 | 不传时 |
|---------|------|--------|
| `listUsers(keyword, ctx)` | 抄送 / 转办 / 委托 / 指定下一处理人 / 设计器指派；树模式作为 `pageUsers` 的回退（宿主自行处理 `ctx.deptIds`） | 选人提示「请注入 listUsers」 |
| `listDepts()` | 部门树（`{ id, name, parentId?, children? }` 嵌套或宿主自行组树）；**注入后选人自动切「左树右表」抽屉** | 选人保持平铺联想 |
| `pageUsers(query)` | 树模式右表分页：`{ keyword, deptIds, pageNum, pageSize, scene, taskId, apiHint }` → `{ rows, recordCount, pageNum?, pageSize? }`；部门含子部门由宿主自行展开 | 回落 `listUsers`，组件前端分页 |
| `getUsersByIds(ids)` | 已选用户 chips 回显姓名 | 显示 userId |
| `listRoles(keyword)` | 设计器按角色指派——⚠️ **已声明未接线**：包内无任何调用点 | 无影响（当前包不消费） |
| `getDict(code)` | SchemaForm `ApiDict` | 空下拉 |
| `upload(file)` | 发起附件 / SchemaForm `Upload` | 只存文件名 |

接线现状（现读 `packages/ui-kit/src/`）：`upload` / `getDict` 在 `JfSchemaForm.vue` 与 `JfInitiateExtras.vue` 内真实消费；`listUsers` / `listDepts` / `pageUsers` / `getUsersByIds` 由 `ui/JfUserPicker.vue` 消费。`listRoles` 只在 `adapters.ts` 的 `JeeflowHostAdapters` 上有类型声明（`JeeflowRoleRow` 亦仅服务于它），全包零调用点——注入它目前不产生任何效果；按角色指派要等设计器能力定档后再接（不在本文承诺范围）。另 `listUsers` 的「设计器指派」这一路，包内组件最高只传到 `scene="assignee"` 的类型定义，实际由宿主自挂 `JfUserPicker scene="assignee"` 才会走到。

选人优先级：`scene=candidate` 且有 `taskId` → 门面 `processTask/candidatePage`（**强制平铺**，引擎候选池不认部门参数）；否则注入 `listDepts` 时走树抽屉（用户数据优先 `pageUsers`，缺省回落 `listUsers`）；再否则平铺 `adapters.listUsers`。树模式可由 `<JfUserPicker :show-dept-tree="false">` 强制关闭；单选场景传 `single`（转办这类一对一交接）。流程 JSON 的 `selectUserApi` 只作为 `ctx.apiHint`，ui-kit 不直接 fetch。

顶层 `listUsers` 仍可用（已废弃），会自动并入 `adapters.listUsers`。

### 流程设计器二开（自定义字段 / 属性面板）

`JfProcessDesignPage` 内置的 `mldong-flow-designer-dingtalk` 默认用通用输入框编辑节点属性（`assignmentHandler` / `candidateHandler` / `preInterceptors` / `postInterceptors` 都只是 `Input`）。集成方要把它们换成**字典下拉或自家组件**（例如 `wf_assignment_handler`、`wf_candidate_handler`、`wf_flow_interceptor_*`），不用 fork 组件包，在 provider 配置里注入 `designer` 即可：

```js
import { h } from 'vue'
import { createJeeflowUi } from '@mldong/jeeflow-ui'

const jeeflowUi = createJeeflowUi({
  // …baseUrl / getOperator / adapters 等
  designer: {
    props: {
      // ① 任务节点表单：用 render/slot 换掉处理类字段（传入即替换设计器内置任务表单）
      //    只加字段的宿主记得把内置字段（name/displayName/assignee/performType/countersignType…）一并带上，
      //    内置字段清单见 flow-designer 源码 plugins/schema.ts
      dndPanel: [
        { type: 'snaker:task', form: { formItems: [
          { name: 'name', label: '编码', component: 'Input' },
          { name: 'displayName', label: '名称', component: 'Input' },
          { name: 'assignmentHandler', label: '参与人处理类',
            render: () => h(MyDictSelect, { dictType: 'wf_assignment_handler' }) },
          { name: 'candidateHandler', label: '候选处理类',
            render: () => h(MyDictSelect, { dictType: 'wf_candidate_handler' }) },
          { name: 'preInterceptors', label: '前置拦截器',
            render: () => h(MyDictMultiSelect, { dictType: 'wf_flow_interceptor_pre_process' }) },
        ] } },
        // 其余节点类型（start/end…）按需给出；dndPanel 是"整盘替换"，不传则用设计器默认面板
      ],
      // ② 流程级字段：processForm / edgeForm 同口径；或整块交给你自己的属性抽屉
      processForm: { formItems: [/* … */] },
    },
    // ③ 自定义完整属性抽屉（对齐 mldong-vben5-wf：dndPanel 项的 nodeClick 打开自家 Drawer）
    onInit(api) { myDesignerApi = api },   // 设计器 API：宿主抽屉据此读写节点/边
    onRender() { /* 渲染完成，可回填当前选中节点 */ },
  },
})
```

契约要点：

- `designer.props` **原样透传**设计器：`dndPanel` / `processForm` / `edgeForm` / `control` / `initControl` / `initDndPanel` / `locale` / `messages` / `dagreOptions`。设计器字段项支持 `component`（Input/Select）、`componentProps.options`、`render(ctx)`、`slot`、`show/omit/validate/cast/multiWrite`。
- **替换语义**：`dndPanel`、`processForm`、`edgeForm` 传入即替换内置默认值，不是合并。只追加少量字段时，请把内置字段一起带上（参考 `mldong-vben5-wf` 的 `flow-designer.vue`、`process-drawer-schema.ts`、`prop-config/task-drawer.vue`）。
- `onInit(api)` 拿到设计器 API（`getLfInstance()/getDesignerApi()` 同一对象），宿主抽屉据此读写节点/边；`onRender()` 可做回填。
- 设计器文案可用 `props.locale/messages` 覆盖；字段 `label` 若写 `fd.*` 键会跟随设计器语种。
- **页面级扩展事件**：默认沿用设计器内置属性面板，单独接入即可用；宿主要自绘属性抽屉时显式传 `:host-designer-panels="true"`，节点点击与画布右键会改走 `designer-task-click` / `designer-blank-contextmenu`：
  ```vue
  <JfProcessDesignPage
    host-designer-panels
    @designer-task-click="({ event, lf }) => taskDrawer.open(event.data, lf)"
    @designer-blank-contextmenu="({ event, lf }) => { event.e?.preventDefault?.(); processDrawer.open(lf) }"
    @designer-init="api => (designerApi = api)"
  />
  ```
  `mldong-vben5-jeeflow` 的 `views/wf-jeeflow/design.vue` 就是这条接法的样板（Task/Process 两个属性抽屉）。

### 宿主 SchemaForm 渲染器（复用宿主表单体系）

内置 `JfSchemaForm` 只提供最小控件集。宿主若已有自己的表单体系（如 vben5 的 `useVbenForm`），在 provider 配置里注入 `schemaForm` 即可让**发起 / 办理 / 详情**里的 schema 驱动表单全部改走宿主控件：

```ts
import VbenSchemaForm from './VbenSchemaForm.vue'

createJeeflowUi({
  // …baseUrl / getOperator / adapters 等
  schemaForm: {
    component: VbenSchemaForm,
    // 可选：把统一上下文映射成宿主 props；返回即整体替换默认透传
    // mapProps: (ctx) => ({ schema: ctx.schema, data: ctx.modelValue, readonly: ctx.readonly }),
  },
})
```

渲染器组件契约：

- `v-model`：`modelValue` / `update:modelValue`，键名与传入的 `fieldPrefix` 一致（`f_*` 或 `tf_*`）。
- props：`schema`（原始列定义，含 `component` / `ext.dictCode|options|span|required|addHide|editHide|viewHide`）、`fieldLabels`、`permissions`（1 只读 / 2 可编辑 / 3 隐藏）、`readonly`、`view`、`fieldPrefix`、`scene`（`start|approve|detail`）、`tableName`、`emptyHint`。
- `validate()`：返回 `string | null` 或 `Promise<string | null>`；宿主表单的 Promise 校验会被 ui-kit `await`。
- 不传 `schemaForm` 时回落内置 `JfSchemaForm`，默认渲染面不变；`registerForm(formKey)` 仍然优先级更高，用于整表单完全自定义。

可参考 `mldong-vben5-jeeflow` 的 `apps/web-antd/src/jeeflow/VbenSchemaForm.vue`：它把列定义映射成宿主组件（`Input/InputNumber/DatePicker/Textarea/Select/RadioGroup/ApiSelect/Upload`），并按字段权限控制禁用/隐藏。

### 宿主主题变量（含深色）

组件全量走 `--jf-*` CSS 变量换肤，**不再有裸色值**（`__tests__/theme-tokens.spec.ts` 静态守卫）。变量全集现读 `packages/ui-kit/src/style.css`；本文不逐条抄录，避免与源码脱节。

**深浅切换（与 vben5 同口径）**：在 `<html>` 上加 `.dark` 即切深色（也认 `data-theme="dark"`）：

```js
document.documentElement.classList.toggle('dark', isDark)
```

深色块 `html.dark, html[data-theme='dark']` 已覆盖全部表面/文本/语义软底/阴影 token（`--jf-bg` / `--jf-content-bg` / `--jf-text` / `--jf-border` / `--jf-primary-soft` / `--jf-input-bg` / `--jf-canvas-bg` …），组件无需任何改动；`color-scheme` 一并切换，原生下拉/滚动条跟随。`JfFlowViewer` 的画布底色跟随同一类名（设计器内部节点配色由 `mldong-flow-designer-dingtalk` 自带样式决定，不在本包换肤范围）。

- **demo**：页头「深色/浅色」按钮，`?theme=dark` 优先，其次 `localStorage.jeeflow_theme`，否则跟随 `prefers-color-scheme`；`index.html` 有首屏前置脚本防闪白。
- **embed**：URL `?dark=1`，或宿主 `postMessage({ type:'jeeflow:init', theme:{ dark:true } })`。
- **白标主色**：深色块把 `--jf-primary` 默认提亮到 `#4096ff`。要钉死品牌色，在包样式之后写 `html.dark { --jf-primary: … }`（与包同特异度、后者胜）。

重定义能不能压过包默认值，判据顺序是**先分层、再特异度、最后引入顺序**：

- `:where(:root)` 里的 `--jf-primary-soft-border` / `--jf-mask-bg`：`:where()` 把特异度压成 0，**宿主未分层**的 `:root`（或更高特异度）重定义都压得过，**与引入先后无关**。
- `:root` 里的其余 token：特异度 0-1-0，宿主同样未分层、选择器又同为 `:root` 时按引入顺序（后者胜）——**仍需宿主样式晚于 `dist/style.css` 引入**，或自带更高特异度选择器。
- `html.dark` 块特异度 0-1-1：宿主只写 `:root` 压不过深色默认值（这是刻意的——否则深色下会黑底黑字）；白标请按上面的 `html.dark` 入口覆盖。
- ⚠️ **宿主把 `--jf-*` 写在 `@layer …` 里，上面几条一律失效**：未分层声明整体优先于任何分层声明，而本包 `dist/style.css` 通篇不声明 `@layer`——宿主 `@layer` 里的重定义无论顺序、特异度都压不过包默认值。Tailwind v4 / vben5（v4 派生）默认就把用户样式放进 `@layer`，要压过就得写在 layer 之外。
- 包内不再有"只读不声明"的 `--jf-*`：`--jf-hover-bg`、`--jf-text-muted`、`--jf-primary-soft-border`、`--jf-mask-bg` 均已在 token 表声明，调用点兜底仅是防御。

### i18n（界面语言）

组件文案全部走 `ctx.t(key, params)`，内建 zh-CN 表兜底；**未注入 i18n 的宿主渲染与 1.1.0 逐字节相同**（`zero-diff` 金样守）。

```ts
createJeeflowUi({
  // ...
  i18n: {
    locale: 'en-US',            // 当前语言
    fallbackLocale: 'zh-CN',    // 可省，默认 zh-CN
    messages: { 'en-US': { 'jf.todo.title': 'My To-dos' /* ... */ } },
    // 整包委托宿主 $t（优先级最高）：
    // translate: (key, params) => i18n.global.t(key, params),
  },
})
```

- 回落链：`translate → messages[locale] → messages[fallbackLocale] → builtin[locale] → builtin[fallbackLocale] → key`。
- `ctx.t` 是稳定引用；切语言用 **`ctx.setLocale(locale)`**——只替换 locale 浅拷贝，不重建门面、不清 `adapters`、不重挂载组件。下一次 `update(config)` 以 `config.i18n` 为准。
- 内建只有 zh-CN（**不随包发 en**），宿主自带字典；`translate` 可直接传宿主 `$t`，不必合并字典（`jf.*` 前缀天然不撞宿主的 `wf.*`）。
- helpers 的 `stateLabel` / `taskStateLabel` / `submitTypeLabel` / `addSignHistoryLabel` / `aidantHistoryLabel` 均接受可选第二参 `tr`，不传则走内建表。
- 键前缀：`jf.state.*` / `jf.submitType.*` / `jf.<页面或组件>.*`。
- 已知 residual（不参与翻译）：`api.ts` 的 3 条开发期错误文案；`JfLayout` 品牌名「jeeflow 流程中心」（Q-7）；`JfFlowViewer` 图例 3 枚（改插值会改变静态 vnode 属性顺序、破金样字节基线，是否重录待定）。
- demo 站：`?locale=en-US` 或右上角「中/EN」切换（写 `localStorage.jeeflow_locale`）。注意 `?lang=` 是**后端栈**切换，与界面语言无关。

### 页面组件与页头开关（嵌入 vben5 宿主）

- 9 个页面组件都接受 **`:show-header="false"`**：隐藏组件自带的标题行（图标＋标题），搜索/工具按钮保留。宿主已有自己的 `Page` 页头（如 mldong-vben5）时用它，避免标题重复。
- 审批列表页按主流 OA（飞书/钉钉审批中心）的卡片行形态重构：页头（图标块＋标题）右侧内联搜索（放大镜输入＋搜索/重置），下方「共 N 条＋刷新」工具条，主体是白色圆角行卡——左侧姓名首字头像，中间标题＋浅底状态 pill、业务摘要、`流程 · 发起人 · 部门` 元信息与相对时间（刚刚 / N 分钟前 / N 小时前 / N 天前，超 7 天回落日期，悬停看全量时间），右侧/底部为行内操作；空态是虚线卡片＋图标，加载态是三行骨架屏。
- 行卡基件已导出：`JfApprovalRow`（标题/状态/摘要/头像/元信息/时间 + `actions` 插槽，整行可点开详情）与 `JfAvatar`（无头像资源时用姓氏首字 + 稳定配色），宿主可自行组合同款列表。
- 行操作：待办 `办理 / 委托 / 转办 / 协办 / 详情`，已办 `我的办理 / 撤回 / 详情`，我发起 `详情 / 撤回`，抄送 `详情 / 抄送他人`。办理为主按钮，其余为链接式；委托→`processTask/surrogate`，转办→`processTask/transfer`（`fromActor` 取宿主 `getOperator()`），协办→`processTask/aidant`（可选「等待协办完成」开关）。
- 列表搜索参数对齐引擎白名单：待办/已办走 `m_t_LIKE_displayName`（节点名）；我发起/抄送走 `m_pd_LIKE_displayName`＋`m_pd_LIKE_name`（显示名称/唯一编码）。发起部门取行的 `instanceExt.u_deptName`，发起时间取 `instanceCreateTime`；行卡不再展示原始 `formKey`。
- `m_` 前缀查询由引擎侧按白名单过滤：**不被识别的键会被静默丢弃（不报错、返回未过滤全集）**。旧版组件传的 `m_LIKE_processDefineDisplayName` 在任务/实例列表上均不生效，升级后改传上面两组键。

## 开发

```bash
pnpm install
pnpm dev          # 先 build:kit 再起演示站（默认 :5173；端口占用时自动递增）
pnpm build        # 构建全部（ui-kit 库模式 + demo + embed）
pnpm build:demo   # = build:kit + demo 构建（不再假设 dist 已经存在）
pnpm test         # kit 门禁（vitest + happy-dom，跑 packages/ui-kit/src/__tests__）
pnpm smoke:published  # 发布形态冒烟：npm pack → 临时最小工程装 tarball → 按宿主口径断言四条解析路径
                      # 前置是 dist 已建（build:kit）；只连 npm registry，不依赖任何 jeeflow 后端

# 改 ui-kit 要即时热更新（把两枚壳的 @mldong/jeeflow-ui 指回源码）
JEEFLOW_LINK_SRC=1 pnpm dev    # PowerShell：$env:JEEFLOW_LINK_SRC='1'; pnpm dev

# 单仓门禁（发布前）
cd packages/ui-kit && npx vitest run && npx vue-tsc --noEmit -p tsconfig.json && npm pack --dry-run

# embed iframe 壳（异栈系统接入样板）
cd apps/embed && pnpm dev      # 默认 :5176；public/host.html 为宿主示例页
```

**两枚壳默认按发布形态解析 `@mldong/jeeflow-ui`**：走 workspace 包的 `exports` → `packages/ui-kit/dist`，所以线上演示站与 npm 包是同一份产物；样式因此必须显式引一刀（`apps/*/src/main.js` 里的 `import '@mldong/jeeflow-ui/dist/style.css'`——库模式下 kit 的 CSS 被抽成独立文件，不再随 JS 注入）。只有 `JEEFLOW_LINK_SRC=1` 才把裸标识符指回 `packages/ui-kit/src/index.ts` 保 HMR，样式子路径同步映射到 `src/style.css`。

**CI 门禁**：`.github/workflows/gate.yml` 在 push `master` / PR 上按序跑 `pnpm install --frozen-lockfile` → `pnpm build:kit` → `vue-tsc --noEmit`（含 `__tests__` 的裸面）→ `pnpm test` → `test -f packages/ui-kit/dist/style.css` → demo 构建（kit 已建，只建 demo 本体）→ `scripts/check-demo-dist.mjs`（产物里必须真有 kit 样式）→ embed 构建 + 同样的样式断言 → `node scripts/smoke-published.mjs`。`release.yml` 侧 publish 作业同样带 `pnpm test` 与 `style.css` 断言（两处安装改 `--frozen-lockfile`）；build 作业在打包前也跑 `check-demo-dist.mjs`；deploy 作业末尾对线上演示站做部署后冒烟：index 必须 200，HTML 里那枚 `/assets/*.js` 与 `/assets/*.css` 必须 200，JS >100 KB、CSS >10 KB 且含 `--jf-primary`（防 `rm: true` 清空后没铺上产物、或少了样式 import 而线上白屏，作业却仍是绿的）。

## 阶段路线

| 阶段 | 内容 | 状态 |
|------|------|------|
| 0 | monorepo 骨架 + 数据层（types/api/provider/表单注册表） | ✅ |
| 1 | 核心组件拆出（全量页面/抽屉/人员选择器/工作台，门面 48 方法中 40 个已消费） | ✅ |
| 2 | npm 发布 `@mldong/jeeflow-ui` + demo 薄壳化 + 集成文档 | ✅ npm 已发布（版本号现读 registry，见「集成」节）；文档已写 |
| 3 | iframe 壳（embed）：URL+postMessage 双通道注入 + 事件上报 + 白标 | ✅ |

## 集成（宿主怎么接）

> ⚠️ **升级须知：两枚壳从"可写"改成"只读"**。下面是相对已发布旧版的行为差异（版本号不写死在文档里，现读口径见本节末）；共同点是**以前静默无效或假成功，现在当场报错**：
>
> | 写法 | 旧版 | 现在 |
> |------|------|------|
> | `Object.freeze(ctx.api)` / `Object.seal` / `Object.preventExtensions`（`ctx.config` 同理） | 非可扩展性直接落在门面 / 配置对象上，成功返回 | 抛 `TypeError`——冻结会把壳的枚举焊死在快照上；要冻住东西冻宿主自己那份对象 |
> | `ctx.config = x` | 只是返回对象上的普通数据属性，赋值不报错、也**不重建门面**（假成功） | 抛 `TypeError`（`config` 已是 getter-only 访问器，类型上也标了 `readonly`） |
> | `ctx.config` 与宿主传入那份 `:config` 的关系 | 同一对象 | **不再等价**（`ctx.config !== props.config`）：它是转发壳，别拿它做 `===` 判等或原地写回 |
> | patch 门面：`api.flow = fn` / `api.processTask = 桩` / `delete api.xxx` / `Object.defineProperty(api, k, ...)` | 改在门面实例上，当场生效 | 抛 `TypeError`；注入改走 `JeeflowApiConfig` 的 `fetchImpl` / `onRequest`（两枚壳唯一仍放行的属性定义是 `markRaw()` 写的 `__v_skip`） |

能力边界、Vue 整页/拆组件、iframe、adapters：**以文档站为准**（也可按此对照源码）。

- 文档：[指南 13 · jeeflow-ui 流程中心](https://jeeflow-doc.mldong.com/guides/13-jeeflow-ui)
- 源码样板：`apps/demo`（同栈）、`apps/embed`（iframe）
- **未在本仓验证**：仓内可核对的宿主路径只有上面两条。外部 **RuoYi 3.9.2 集成**的接线方式（用 `JeeflowUiProvider` 还是 `createJeeflowUi`、是否依赖已废弃的顶层 `listUsers`）本仓**未验证**，不做任何承诺；跨 `readonly config` 这次行为变更升级的宿主，请照自己的实际用法复核。

`@mldong/jeeflow-ui` **已发布到 npm**（1.x 线，源码在本仓 `packages/ui-kit`）。**当前版本号不写死在文档里**——以 npm registry 为唯一真相，现读：

```bash
npm view @mldong/jeeflow-ui version      # 或看 https://www.npmjs.com/package/@mldong/jeeflow-ui
```

安装：`pnpm add @mldong/jeeflow-ui`（peerDeps 两枚：`vue ^3.4` ＋ `mldong-flow-designer-dingtalk`——后者仅走设计器那一路才需要；枚举与精确钉版现读 `npm view @mldong/jeeflow-ui peerDependencies`）＋样式 `import '@mldong/jeeflow-ui/dist/style.css'`。本地联调仍可 clone 本仓 `pnpm install && pnpm dev`。

## 相关

- 统一门面接口文档：[jeeflow-doc · 规范 06](https://jeeflow-doc.mldong.com/spec/06-facade.html)
- 流程定义配置项参考：[jeeflow-doc · 规范 02](https://jeeflow-doc.mldong.com/spec/02-flow-definition.html)
- 设计器：[mldong-flow-designer-plus](https://www.npmjs.com/package/mldong-flow-designer-plus)（钉钉风格，canvas/dingtalk 双模式）

## License

Copyright © 2025-2026 mldong

Licensed under the Apache License, Version 2.0.
See [LICENSE](./LICENSE) and [NOTICE](./NOTICE).
