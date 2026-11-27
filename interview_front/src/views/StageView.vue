<script setup>
import { ref, onMounted } from 'vue'
import { api, currentUser as user, clearSession } from '../api'
import LoginBox from '../components/LoginBox.vue'
import { useScanner } from '../composables/useScanner'

const code = ref('')
const queue = ref([])
const current = ref(null)
const flash = ref(null)
const manualText = ref('')
const busy = ref(false)

function notify(type, text) { flash.value = { type, text } }
// 同页面登录时主动加载；角色不符时交给目标页 onMounted
function onLoggedIn(u) { user.value = u; if (u.role === 'stage' || u.role === 'admin') load() }
function logout() { api.logout().catch(() => {}); clearSession(); user.value = null }

async function load() {
  try {
    const [q, d] = await Promise.all([api.queue(), api.display()])
    queue.value = q.queue
    current.value = d.current
  } catch (e) { notify('error', e.message) }
}

async function join(scanned) {
  code.value = scanned
  if (!code.value) { notify('error', '二维码内容为空'); return }
  busy.value = true
  try {
    const { participant } = await api.joinStage(code.value)
    notify('success', `${participant.name} 已加入等候队列`)
    code.value = ''
    await load()
  } catch (e) { notify('error', e.message) }
  finally { busy.value = false }
}

async function callNext() {
  busy.value = true
  try {
    const { participant } = await api.callNext()
    notify('success', `请 ${participant.name}（${participant.unique_code}）上台`)
    current.value = participant
    await load()
  } catch (e) { notify('error', e.message) }
  finally { busy.value = false }
}

async function complete() {
  if (!current.value) return
  busy.value = true
  try {
    await api.completeStage(current.value.unique_code)
    notify('success', `${current.value.name} 已完成上台`)
    current.value = null
    await load()
  } catch (e) { notify('error', e.message) }
  finally { busy.value = false }
}

function manualSubmit() {
  const v = manualText.value.trim()
  if (!v) return
  manualText.value = ''
  join(v)
}

const { video, scanning, scanError, start, stop } = useScanner((text) => { stop(); join(text) })
onMounted(() => { if (user.value) load() })
</script>

<template>
  <LoginBox v-if="user?.role !== 'stage' && user?.role !== 'admin'" @logged-in="onLoggedIn" />

  <div v-else class="stage">
    <header class="bar">
      <div><strong>舞台管理</strong> <span class="muted small">· {{ user.display_name }}</span></div>
      <div class="actions">
        <RouterLink to="/display" class="btn ghost small">打开大屏</RouterLink>
        <button class="btn ghost small" @click="logout">退出</button>
      </div>
    </header>

    <div v-if="flash" :class="['flash', flash.type]">{{ flash.text }}</div>

    <div class="card" v-if="current">
      <div class="section-title">正在上台</div>
      <div class="current-box">
        <div>
          <div class="current-name">{{ current.name }}</div>
          <div class="mono muted">{{ current.unique_code }}</div>
        </div>
        <button class="btn ok" :disabled="busy" @click="complete">确认完成</button>
      </div>
    </div>

    <div class="card">
      <div class="section-title">扫码加入等候队列</div>
      <video ref="video" class="preview" :class="{ hidden: !scanning }" playsinline muted></video>
      <div v-if="scanError" class="flash error">{{ scanError }}</div>
      <button v-if="!scanning" class="btn block" @click="start()">打开摄像头扫码</button>
      <button v-else class="btn danger block" @click="stop()">关闭摄像头</button>
      <div class="row" style="margin-top:.8rem">
        <input v-model="manualText" class="input" placeholder="或输入编号" @keyup.enter="manualSubmit" />
        <button class="btn" :disabled="busy" @click="manualSubmit">加入</button>
      </div>
    </div>

    <div class="card">
      <div class="queue-header">
        <div class="section-title" style="margin:0">
          等候队列 <span class="badge waiting">{{ queue.length }}</span>
        </div>
        <button class="btn warn" :disabled="busy || !!current || queue.length === 0" @click="callNext">
          呼叫下一位
        </button>
      </div>
      <div v-if="current" class="flash info" style="margin:.5rem 0 0">
        请先确认当前上台者（{{ current.name }}）完成，再呼叫下一位
      </div>
      <div v-else-if="queue.length === 0" class="flash info" style="margin:.5rem 0 0">
        队列为空，请先扫码或输入编号将参与者加入队列
      </div>
      <div v-if="queue.length === 0" class="muted center" style="padding:1.5rem">队列为空</div>
      <ol v-else class="queue">
        <li v-for="(p, i) in queue" :key="p.id">
          <span class="idx">{{ i + 1 }}</span>
          <span class="qname">{{ p.name }}</span>
          <span class="mono small muted">{{ p.unique_code }}</span>
        </li>
      </ol>
    </div>
  </div>
</template>

<style scoped>
.stage { max-width: 560px; margin: 0 auto; padding: 1rem 1rem 2rem; }
.bar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem; }
.bar .small { padding: .3rem .6rem; text-decoration: none; }
.actions { display: flex; gap: .4rem; }
.card { margin-bottom: 1rem; }
.section-title { font-weight: 700; margin-bottom: .8rem; }
.queue-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: .8rem; }
.current-box { display: flex; justify-content: space-between; align-items: center; background: #f5f3ff; border-radius: .6rem; padding: 1rem; }
.current-name { font-size: 1.4rem; font-weight: 700; color: var(--primary); }
.preview { width: 100%; border-radius: .6rem; margin-bottom: .8rem; background: #000; }
.preview.hidden { display: none; }
.row { display: flex; gap: .5rem; }
.row .input { flex: 1; }
.queue { list-style: none; padding: 0; margin: 0; }
.queue li { display: flex; align-items: center; gap: .7rem; padding: .7rem .4rem; border-bottom: 1px solid var(--line); }
.queue li:last-child { border-bottom: 0; }
.idx { width: 1.8rem; height: 1.8rem; border-radius: 50%; background: var(--bg); display: flex; align-items: center; justify-content: center; font-size: .8rem; font-weight: 700; }
.qname { flex: 1; font-weight: 600; }
</style>
