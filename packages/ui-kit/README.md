# @mldong/jeeflow-ui

jeeflow 工作流引擎的**通用流程前端组件包**（Vue 3 同栈）：数据层全部走统一门面（48 方法 / 47 个不同 action URL），后端框架无关，任意实现了 `/wf/**` 转发的后端均可对接。

> 本文件只是 npm 包页入口，**不重复正文**。完整口径——换配置与 `can()` 语义、权限码清单、宿主 adapters、主题变量、阶段路线——以[仓库根 README](https://github.com/mldong/jeeflow-ui#readme) 和文档站为准，避免两份文档各说各话。

## 安装

```bash
pnpm add @mldong/jeeflow-ui    # peerDeps：vue ^3.4 ＋ mldong-flow-designer-dingtalk（设计器那一路才需要）
```

样式出口只有一枚：

```ts
import '@mldong/jeeflow-ui/dist/style.css'
```

## 现在读什么

| 要查的东西 | 去哪读 |
|-----------|--------|
| 当前版本号（文档不写死） | `npm view @mldong/jeeflow-ui version` |
| 接入方式与能力边界 | [指南 13 · jeeflow-ui 流程中心](https://jeeflow-doc.mldong.com/guides/13-jeeflow-ui) |
| 门面接口契约 | [规范 06 · 统一门面接口文档](https://jeeflow-doc.mldong.com/spec/06-facade.html) |
| 权限码清单 / adapters / 主题变量 | 仓库根 README 对应小节（与 `src/__tests__/packaging.spec.ts` 的同代门禁绑定） |
| 源码样板 | 本仓 `apps/demo`（同栈）、`apps/embed`（iframe 壳） |

## License

Copyright © 2025-2026 mldong

Licensed under the Apache License, Version 2.0.
See [LICENSE](./LICENSE) and [NOTICE](./NOTICE).
