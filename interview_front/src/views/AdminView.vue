<script setup>
import { ref, onMounted, computed } from 'vue'
import { api, currentUser as user, clearSession } from '../api'
import LoginBox from '../components/LoginBox.vue'

const stats = ref(null)
const rows = ref([])
const search = ref('')
const status = ref('')
const error = ref('')
const flash = ref(null)
const showAdd = ref(false)
const newItem = ref({ name: '', email: '' })
const editing = ref(null)

function notify(type, text) { flash.value = { type, text } }
// 同页面登录时路由不跳转，需主动加载；角色不符时交给目标页 onMounted，避免用错身份请求
function onLoggedIn(u) { user.value = u; if (u.role === 'admin') load() }
function logout() { api.logout().catch(() => {}); clearSession(); user.value = null }

async function load() {
  error.value = ''
  try {
    const [s, r] = await Promise.all([
      api.stats(),
      api.listParticipants({ search: search.value, status: status.value }),
    ])
    stats.value = s.stats
    rows.value = r.participants
  } catch (e) { error.value = e.message }
}

async function add() {
  try {
    await api.createParticipant(newItem.value)
    showAdd.value = false
    newItem.value = { name: '', email: '' }
    notify('success', '参与者已添加')
    await load()
  } catch (e) { notify('error', e.message) }
}

async function saveEdit(p) {
  try {
    await api.updateParticipant(p.id, { name: p.name, email: p.email, stageStatus: p.stage_status })
    editing.value = null
    notify('success', '资料已保存')
    await load()
  } catch (e) { notify('error', e.message) }
}

const statusText = (s) => ({
  registered: '未签到', checked_in: '已签到', waiting: '等候中', on_stage: '上台中', done: '已完成',
}[s] || s)

const cards = computed(() => stats.value ? [
  { label: '总登记人数', value: stats.value.total, color: '#4f46e5' },
  { label: '已签到', value: stats.value.checkedIn, color: '#059669' },
  { label: '未签到', value: stats.value.notCheckedIn, color: '#6b7280' },
  { label: '等候上台', value: stats.value.waiting, color: '#d97706' },
  { label: '正在上台', value: stats.value.onStage, color: '#7c3aed' },
  { label: '已完成', value: stats.value.completed, color: '#0d9488' },
] : [])

onMounted(() => { if (user.value) load() })
</script>

<template>
  <LoginBox v-if="user?.role !== 'admin'" @logged-in="onLoggedIn" />

  <div v-else class="admin">
    <header class="bar">
      <div><strong>管理后台</strong> <span class="muted small">· {{ user.display_name }}</span></div>
      <div class="actions">
        <RouterLink to="/display" class="btn ghost small">大屏</RouterLink>
        <button class="btn ghost small" @click="logout">退出</button>
      </div>
    </header>

    <div v-if="flash" :class="['flash', flash.type]">{{ flash.text }}</div>

    <div class="cards">
      <div v-for="c in cards" :key="c.label" class="stat-card">
        <div class="stat-label">{{ c.label }}</div>
        <div class="stat-value" :style="{ color: c.color }">{{ c.value }}</div>
      </div>
    </div>

    <div class="card">
      <div class="toolbar">
        <input v-model="search" class="input" placeholder="搜索姓名 / 编号 / 邮箱" @keyup.enter="load" />
        <select v-model="status" class="input" @change="load">
          <option value="">全部状态</option>
          <option value="registered">未签到</option>
          <option value="checked_in">已签到</option>
          <option value="waiting">等候中</option>
          <option value="on_stage">上台中</option>
          <option value="done">已完成</option>
        </select>
        <button class="btn" @click="load">筛选</button>
        <button class="btn ok" @click="showAdd = !showAdd">+ 新增</button>
      </div>

      <div v-if="showAdd" class="add-panel">
        <input v-model="newItem.name" class="input" placeholder="姓名" />
        <input v-model="newItem.email" class="input" placeholder="邮箱" />
        <button class="btn ok" @click="add">保存</button>
        <button class="btn ghost" @click="showAdd = false">取消</button>
      </div>

      <div v-if="error" class="flash error">{{ error }}</div>

      <div class="table-wrap">
        <table>
          <thead><tr><th>编号</th><th>姓名</th><th>邮箱</th><th>状态</th><th>签到人</th><th>操作</th></tr></thead>
          <tbody>
            <tr v-for="p in rows" :key="p.id">
              <template v-if="editing === p.id">
                <td class="mono small">{{ p.unique_code }}</td>
                <td><input v-model="p.name" class="input" /></td>
                <td><input v-model="p.email" class="input" /></td>
                <td>
                  <select v-model="p.stage_status" class="input">
                    <option value="registered">未签到</option>
                    <option value="checked_in">已签到</option>
                    <option value="waiting">等候中</option>
                    <option value="on_stage">上台中</option>
                    <option value="done">已完成</option>
                  </select>
                </td>
                <td class="small muted">{{ p.checkin_by_name || '-' }}</td>
                <td>
                  <button class="btn ok small" @click="saveEdit(p)">保存</button>
                  <button class="btn ghost small" @click="editing = null; load()">取消</button>
                </td>
              </template>
              <template v-else>
                <td class="mono small">{{ p.unique_code }}</td>
                <td>{{ p.name }}</td>
                <td class="small">{{ p.email }}</td>
                <td><span :class="['badge', p.stage_status]">{{ statusText(p.stage_status) }}</span></td>
                <td class="small muted">{{ p.checkin_by_name || '-' }}</td>
                <td><button class="btn ghost small" @click="editing = p.id">编辑</button></td>
              </template>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="muted small">共 {{ rows.length }} 条记录</p>
    </div>

    <nav class="links">
      <RouterLink to="/">领取二维码</RouterLink>
      <RouterLink to="/entry">签到台</RouterLink>
      <RouterLink to="/stage">舞台管理</RouterLink>
    </nav>
  </div>
</template>

<style scoped>
.admin { max-width: 1100px; margin: 0 auto; padding: 1rem 1rem 3rem; }
.bar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem; }
.bar .small { padding: .3rem .6rem; text-decoration: none; }
.actions { display: flex; gap: .4rem; }
.cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: .8rem; margin-bottom: 1rem; }
.stat-card { background: #fff; border: 1px solid var(--line); border-radius: .8rem; padding: 1rem; }
.stat-label { font-size: .85rem; color: var(--muted); }
.stat-value { font-size: 2rem; font-weight: 800; margin-top: .3rem; }
.card { padding: 1rem; }
.toolbar { display: flex; gap: .5rem; margin-bottom: 1rem; flex-wrap: wrap; }
.toolbar .input:first-child { flex: 1; min-width: 180px; }
.toolbar select { width: 140px; }
.add-panel { display: flex; gap: .5rem; margin-bottom: 1rem; padding: 1rem; background: var(--bg); border-radius: .6rem; }
.add-panel .input { flex: 1; }
.table-wrap { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-size: .9rem; }
th, td { text-align: left; padding: .6rem; border-bottom: 1px solid var(--line); white-space: nowrap; }
th { color: var(--muted); font-weight: 600; }
.btn.small { padding: .35rem .6rem; font-size: .8rem; }
.links { display: flex; gap: 1.5rem; margin-top: 1.5rem; font-size: .9rem; }
.links a { color: var(--primary); text-decoration: none; }
</style>
