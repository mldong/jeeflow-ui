<template>
  <!-- 演示站壳：顶部（品牌/后端分段切换/用户卡）+ JfLayout 管理系统形态 -->
  <JfLayout :menus="menus" title="jeeflow 流程中心" :default-key="defaultKey" @select="onSelect">
    <template #header-right>
      <a
        v-if="proUrl"
        class="demo-pro-link"
        :href="proUrl"
        target="_blank"
        rel="noopener noreferrer"
        title="含权限、低代码、完整 mldong 框架栈"
      >完整版演示 →</a>
      <!-- 主题：与 vben5 同口径，切 <html class="dark">（?theme=dark / localStorage / 跟随系统） -->
      <div class="demo-segment">
        <button
          class="demo-segment__item"
          data-testid="demo-theme-toggle"
          :title="dark ? '切换到浅色主题' : '切换到深色主题'"
          @click="toggleTheme"
        >{{ dark ? '浅色' : '深色' }}</button>
      </div>
      <!-- 界面语言：演示组件包 i18n 通道（?locale= / localStorage） -->
      <div class="demo-segment">
        <button
          v-for="l in locales"
          :key="l.value"
          class="demo-segment__item"
          :class="{ active: locale === l.value }"
          :title="l.label"
          @click="switchLocale(l.value)"
        >{{ l.short }}</button>
      </div>
      <!-- 后端切换：分段控件（SPA 热切换，不 reload） -->
      <div class="demo-segment">
        <button
          v-for="b in backends"
          :key="b.value"
          class="demo-segment__item"
          :class="{ active: backend === b.value, disabled: b.disabled }"
          :title="b.disabled ? b.label + '（离线）' : b.value"
          :disabled="b.disabled"
          @click="!b.disabled && switchBackend(b.value)"
        >{{ b.label }}</button>
      </div>
      <!-- 用户切换：下拉用户卡（头像+姓名+岗位，SPA 热切换） -->
      <div class="demo-userbox" @click.stop>
        <button class="demo-usercard" @click="userOpen = !userOpen">
          <span class="demo-avatar" :style="{ background: avatarColor(currentUser) }">{{ avatarChar(currentUser) }}</span>
          <span class="demo-usercard__meta">
            <span class="demo-usercard__name">{{ userOf(currentUser).realName }}</span>
            <span class="demo-usercard__post">{{ userOf(currentUser).postName }}</span>
          </span>
          <span class="demo-usercard__caret">▾</span>
        </button>
        <div v-if="userOpen" class="demo-usermenu">
          <div
            v-for="u in DEMO_USERS"
            :key="u.userId"
            class="demo-usermenu__item"
            :class="{ active: currentUser === u.userId }"
            @click="switchUser(u.userId)"
          >
            <span class="demo-avatar" :style="{ background: avatarColor(u.userId) }">{{ u.realName[0] }}</span>
            <span class="demo-usermenu__meta">
              <span class="demo-usermenu__name">{{ u.realName }}<span class="demo-usermenu__id">{{ u.userId }}</span></span>
              <span class="demo-usermenu__post">{{ u.deptName }} · {{ u.postName }}</span>
            </span>
          </div>
        </div>
      </div>
    </template>

    <!-- 内容区：按菜单渲染页面组件；刷新走组件暴露的 refresh()，不再靠 :key 重挂载（C9） -->
    <component :is="currentComponent" :key="currentKey" ref="pageRef" @goto="onSelect" />
  </JfLayout>
</template>

<script setup>
import { inject, ref, computed, onMounted, onUnmounted } from 'vue'
import { JfLayout, JeeflowUiKey } from '@mldong/jeeflow-ui'
import {
  JfWorkbenchPage, JfApplyListPage, JfMyInstancePage, JfTodoPage, JfDonePage, JfCcListPage,
  JfProcessDefinePage, JfProcessDesignPage, JfSurrogatePage,
} from '@mldong/jeeflow-ui'
import { DEMO_USERS } from './main.js'

// ── demo 特性状态（从 .env 读取后端路径和 disabled 状态）──
const proUrl = import.meta.env.VITE_PRO_URL || ''

const backends = [
  { label: 'Java', value: import.meta.env.VITE_BACKEND_JAVA, disabled: import.meta.env.VITE_JAVA_DISABLED === 'true' },
  { label: 'Go', value: import.meta.env.VITE_BACKEND_GO, disabled: import.meta.env.VITE_GO_DISABLED === 'true' },
  { label: 'Python', value: import.meta.env.VITE_BACKEND_PYTHON, disabled: import.meta.env.VITE_PYTHON_DISABLED === 'true' },
  { label: 'Node', value: import.meta.env.VITE_BACKEND_NODE, disabled: import.meta.env.VITE_NODE_DISABLED === 'true' },
  { label: 'PHP', value: import.meta.env.VITE_BACKEND_PHP, disabled: import.meta.env.VITE_PHP_DISABLED === 'true' },
  { label: 'Rust', value: import.meta.env.VITE_BACKEND_RUST, disabled: import.meta.env.VITE_RUST_DISABLED === 'true' },
  { label: 'MoonBit', value: import.meta.env.VITE_BACKEND_MOON, disabled: import.meta.env.VITE_MOON_DISABLED === 'true' },
  { label: 'C#', value: import.meta.env.VITE_BACKEND_CSHARP, disabled: import.meta.env.VITE_CSHARP_DISABLED === 'true' },
]
// 过滤出在线后端，取第一个作为默认
const onlineBackends = backends.filter(b => !b.disabled)

// ── URL ?lang= 契约：website 各语言演示卡片携带 ?lang=xx，自动定位对应 Tab ──
const LANG_MAP = { java: 'VITE_BACKEND_JAVA', go: 'VITE_BACKEND_GO', python: 'VITE_BACKEND_PYTHON', node: 'VITE_BACKEND_NODE', php: 'VITE_BACKEND_PHP', rust: 'VITE_BACKEND_RUST', moon: 'VITE_BACKEND_MOON', csharp: 'VITE_BACKEND_CSHARP' }
const urlLang = new URLSearchParams(location.search).get('lang')
const langBackend = urlLang && LANG_MAP[urlLang.toLowerCase()] ? import.meta.env[LANG_MAP[urlLang.toLowerCase()]] : ''
const backend = ref(
  (langBackend && backends.some(b => b.value === langBackend && !b.disabled))
    ? langBackend
    : localStorage.getItem('jeeflow_backend') || (onlineBackends[0]?.value || backends[0].value)
)
// URL lang 命中时同步写入 localStorage，保持后续切换一致
if (langBackend && backends.some(b => b.value === langBackend && !b.disabled)) {
  localStorage.setItem('jeeflow_backend', langBackend)
}
const currentUser = ref(localStorage.getItem('jeeflow_user') || 'userA')
const userOpen = ref(false)
const pageRef = ref(null)
const jeeflowUi = inject(JeeflowUiKey)

// ── 界面语言（?locale= 优先，其次 localStorage；zh-CN 为内建兜底）──
const LOCALE_KEY = 'jeeflow_locale'
const locales = [
  { value: 'zh-CN', short: '中', label: '简体中文' },
  { value: 'en-US', short: 'EN', label: 'English' },
]
function normalizeLocale(v) {
  if (!v) return ''
  const s = String(v).toLowerCase()
  if (s.startsWith('en')) return 'en-US'
  if (s.startsWith('zh')) return 'zh-CN'
  return ''
}
const urlLocale = normalizeLocale(new URLSearchParams(location.search).get('locale'))
const locale = ref(urlLocale || normalizeLocale(localStorage.getItem(LOCALE_KEY)) || 'zh-CN')
if (urlLocale) localStorage.setItem(LOCALE_KEY, urlLocale)

function switchLocale(v) {
  if (locale.value === v) return
  locale.value = v
  localStorage.setItem(LOCALE_KEY, v)
  jeeflowUi?.setLocale(v)
  const url = new URL(location.href)
  if (v === 'zh-CN') url.searchParams.delete('locale')
  else url.searchParams.set('locale', v)
  history.replaceState(null, '', url.toString())
}

// ── 主题（深浅）：与 vben5 同口径，只切 <html class="dark">，组件靠 --jf-* token 自适应 ──
const THEME_KEY = 'jeeflow_theme'
function initialTheme() {
  const q = new URLSearchParams(location.search).get('theme')
  if (q === 'dark' || q === 'light') return q
  const saved = localStorage.getItem(THEME_KEY)
  if (saved === 'dark' || saved === 'light') return saved
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}
const theme = ref(initialTheme())
const dark = computed(() => theme.value === 'dark')
function applyTheme() {
  document.documentElement.classList.toggle('dark', dark.value)
}
applyTheme()
function toggleTheme() {
  theme.value = dark.value ? 'light' : 'dark'
  localStorage.setItem(THEME_KEY, theme.value)
  const url = new URL(location.href)
  if (theme.value === 'dark') url.searchParams.set('theme', 'dark')
  else url.searchParams.delete('theme')
  history.replaceState(null, '', url.toString())
  applyTheme()
}

/** C9：切后端 / 切用户后就地刷新当前页，不再靠 :key 重挂载 */
function refreshCurrent() {
  pageRef.value?.refresh?.()
}

function userOf(userId) {
  return DEMO_USERS.find((u) => u.userId === userId) || { realName: userId, postName: '-', deptName: '-' }
}

// 头像：姓名首字 + 按 userId 稳定取色
const AVATAR_COLORS = ['#1677ff', '#722ed1', '#13c2c2', '#52c41a', '#fa8c16', '#eb2f96', '#2f54eb', '#faad14']
function avatarColor(userId) {
  let h = 0
  for (const c of userId) h = (h * 31 + c.codePointAt(0)) % 997
  return AVATAR_COLORS[h % AVATAR_COLORS.length]
}
function avatarChar(userId) {
  return userOf(userId).realName[0] || userId[0]
}

// 热切换：只改 localStorage + 重挂载当前页（api baseUrl/operator 懒求值，无需 reload）
function switchBackend(v) {
  if (backend.value === v) return
  backend.value = v
  localStorage.setItem('jeeflow_backend', v)
  // 同步更新 URL ?lang= 参数（不触发导航）
  const entry = Object.entries(LANG_MAP).find(([, envKey]) => import.meta.env[envKey] === v)
  const url = new URL(location.href)
  if (entry) url.searchParams.set('lang', entry[0]); else url.searchParams.delete('lang')
  history.replaceState(null, '', url.toString())
  refreshCurrent()
}
function switchUser(userId) {
  currentUser.value = userId
  localStorage.setItem('jeeflow_user', userId)
  userOpen.value = false
  refreshCurrent()
}

function onClickOutside() {
  userOpen.value = false
}
onMounted(() => document.addEventListener('click', onClickOutside))
onUnmounted(() => document.removeEventListener('click', onClickOutside))

// ── 菜单（工作台 + 对齐 vben5-wf 8 项，图标为 JfIcon 名）──
const menus = [
  { key: 'workbench', title: '工作台', icon: 'home', component: JfWorkbenchPage },
  { key: 'apply', title: '发起申请', icon: 'apply', component: JfApplyListPage, perms: ['wf:processDesign:listByType'] },
  { key: 'todo', title: '我的待办', icon: 'todo', component: JfTodoPage, perms: ['wf:processTask:todoList'] },
  { key: 'done', title: '我的已办', icon: 'done', component: JfDonePage, perms: ['wf:processTask:doneList'] },
  { key: 'mine', title: '我发起的', icon: 'mine', component: JfMyInstancePage, perms: ['wf:processInstance'] },
  { key: 'cc', title: '我的抄送', icon: 'cc', component: JfCcListPage, perms: ['wf:processInstance:ccList'] },
  { key: 'define', title: '流程定义', icon: 'define', component: JfProcessDefinePage, perms: ['wf:processDefine'] },
  { key: 'design', title: '流程设计', icon: 'design', component: JfProcessDesignPage, perms: ['wf:processDesign'] },
  { key: 'surrogate', title: '我的委托', icon: 'surrogate', component: JfSurrogatePage, perms: ['wf:processSurrogate'] },
]

const defaultKey = computed(() => {
  const saved = localStorage.getItem('jeeflow_menu') || 'workbench'
  return menus.some((m) => m.key === saved) ? saved : 'workbench'
})

const currentKey = ref(defaultKey.value)
const currentComponent = computed(() => {
  const m = menus.find((x) => x.key === currentKey.value)
  return m?.component || JfApplyListPage
})

function onSelect(key) {
  currentKey.value = key
  localStorage.setItem('jeeflow_menu', key)
}
</script>

<style>
@import './style.css';

/* 完整版演示外链 */
.demo-pro-link {
  font-size: 13px; color: var(--jf-text-2, #4b5563); text-decoration: none;
  white-space: nowrap; transition: color .15s;
}
.demo-pro-link:hover { color: var(--jf-primary, #1677ff); }

/* 后端分段控件 */
.demo-segment {
  display: inline-flex; padding: 2px; border-radius: 8px;
  background: var(--jf-hover, #f2f4f7); border: 1px solid var(--jf-border, #e8eaed);
}
.demo-segment__item {
  padding: 4px 12px; border: none; border-radius: 6px; background: transparent;
  color: var(--jf-text-2, #4b5563); font-size: 12px; cursor: pointer; transition: all .15s;
}
.demo-segment__item:hover { color: var(--jf-primary, #1677ff); }
.demo-segment__item.active {
  background: var(--jf-bg, #fff); color: var(--jf-primary, #1677ff); font-weight: 500;
  box-shadow: 0 1px 3px rgba(0, 0, 0, .1);
}
.demo-segment__item.disabled {
  opacity: 0.4; cursor: not-allowed;
  color: var(--jf-text-3, #9ca3af);
}

/* 用户卡 */
.demo-userbox { position: relative; }
.demo-avatar {
  display: inline-flex; align-items: center; justify-content: center;
  width: 28px; height: 28px; border-radius: 50%; color: var(--jf-on-primary, #fff); font-size: 13px; flex-shrink: 0;
}
.demo-usercard {
  display: flex; align-items: center; gap: 8px; padding: 4px 10px 4px 6px;
  border: 1px solid var(--jf-border, #e8eaed); border-radius: 8px; background: var(--jf-bg, #fff); cursor: pointer; transition: all .15s;
}
.demo-usercard:hover { border-color: var(--jf-primary, #1677ff); }
.demo-usercard__meta { display: flex; flex-direction: column; align-items: flex-start; line-height: 1.25; }
.demo-usercard__name { font-size: 13px; color: var(--jf-text, #1f2937); font-weight: 500; }
.demo-usercard__post { font-size: 11px; color: var(--jf-muted, #9ca3af); }
.demo-usercard__caret { font-size: 10px; color: var(--jf-muted, #9ca3af); }

/* 用户下拉菜单 */
.demo-usermenu {
  position: absolute; right: 0; top: calc(100% + 6px); z-index: 100;
  width: 240px; padding: 6px; border-radius: 10px;
  background: var(--jf-bg, #fff); border: 1px solid var(--jf-border, #e8eaed);
  box-shadow: var(--jf-shadow-lg, 0 8px 24px rgba(0, 0, 0, .12));
}
.demo-usermenu__item {
  display: flex; align-items: center; gap: 10px; padding: 8px 10px;
  border-radius: 8px; cursor: pointer; transition: background .12s;
}
.demo-usermenu__item:hover { background: var(--jf-hover, #f5f7fa); }
.demo-usermenu__item.active { background: var(--jf-primary-soft, #e8f1ff); }
.demo-usermenu__meta { display: flex; flex-direction: column; line-height: 1.3; }
.demo-usermenu__name { font-size: 13px; color: var(--jf-text, #1f2937); }
.demo-usermenu__id { font-size: 11px; color: var(--jf-muted, #9ca3af); margin-left: 6px; }
.demo-usermenu__post { font-size: 11px; color: var(--jf-muted, #9ca3af); }
</style>
