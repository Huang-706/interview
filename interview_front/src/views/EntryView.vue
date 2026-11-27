<script setup>
import { ref, computed } from 'vue'
import { api, currentUser as user, clearSession } from '../api'
import LoginBox from '../components/LoginBox.vue'
import { useScanner } from '../composables/useScanner'

const code = ref('')
const participant = ref(null)
const flash = ref(null)
const confirming = ref(false)
const manualText = ref('')

function notify(type, text) {
  flash.value = { type, text }
}

function onLoggedIn(u) { user.value = u }

function logout() {
  api.logout().catch(() => {})
  clearSession()
  user.value = null
}

async function lookup(scanned) {
  code.value = scanned
  participant.value = null
  flash.value = null
  if (!code.value) { notify('error', '二维码内容为空'); return }
  try {
    const { participant: p } = await api.lookup(code.value)
    participant.value = p
    if (p.stage_status !== 'registered') {
      notify('info', `该参与者当前状态：${statusText(p.stage_status)}`)
    }
  } catch (e) {
    notify('error', e.message)
  }
}

async function confirm() {
  confirming.value = true
  try {
    const { participant: p } = await api.checkin(code.value)
    participant.value = p
    notify('success', `签到成功：${p.name}（${p.uniqueCode}）`)
    code.value = ''
  } catch (e) {
    notify('error', e.message)
  } finally {
    confirming.value = false
  }
}

function manualSubmit() {
  const v = manualText.value.trim()
  if (!v) { notify('error', '请输入参与者编号'); return }
  manualText.value = ''
  lookup(v)
}

const statusText = (s) => ({
  registered: '未签到', checked_in: '已签到', waiting: '等候中', on_stage: '上台中', done: '已完成',
}[s] || s)

const { video, scanning, scanError, start, stop } = useScanner((text) => {
  stop()
  lookup(text)
})
</script>

<template>
  <LoginBox v-if="!user" @logged-in="onLoggedIn" />

  <div v-else class="entry">
    <header class="bar">
      <div><strong>签到台</strong> <span class="muted small">· {{ user.display_name }}</span></div>
      <button class="btn ghost small" @click="logout">退出</button>
    </header>

    <div v-if="flash" :class="['flash', flash.type]">{{ flash.text }}</div>

    <div class="card scan-card">
      <h2>扫描二维码签到</h2>
      <p class="muted small">用手机摄像头扫描参与者出示的二维码</p>
      <video ref="video" class="preview" :class="{ hidden: !scanning }" playsinline muted></video>
      <div v-if="scanError" class="flash error">{{ scanError }}</div>
      <button v-if="!scanning" class="btn block lg" @click="start()">打开摄像头扫码</button>
      <button v-else class="btn danger block" @click="stop()">关闭摄像头</button>
    </div>

    <div class="card manual-card">
      <label>或手动输入编号</label>
      <div class="row">
        <input v-model="manualText" class="input" placeholder="如 GRAD-2026-001" @keyup.enter="manualSubmit" />
        <button class="btn" @click="manualSubmit">查询</button>
      </div>
    </div>

    <div v-if="participant" class="card result-card">
      <h3>参与者资料</h3>
      <div class="detail"><span>姓名</span><strong>{{ participant.name }}</strong></div>
      <div class="detail"><span>邮箱</span><span>{{ participant.email }}</span></div>
      <div class="detail"><span>编号</span><strong class="mono">{{ participant.unique_code }}</strong></div>
      <div class="detail"><span>状态</span><span :class="['badge', participant.stage_status]">{{ statusText(participant.stage_status) }}</span></div>
      <button class="btn ok block lg" :disabled="participant.stage_status !== 'registered' || confirming"
        @click="confirm">
        {{ confirming ? '处理中…' : participant.stage_status === 'registered' ? '确认签到' : '已处理' }}
      </button>
    </div>

    <p class="small muted center" style="margin-bottom:2rem">扫码后请核对资料，再点击确认签到</p>
  </div>
</template>

<style scoped>
.entry { max-width: 520px; margin: 0 auto; padding: 1rem 1rem 2rem; }
.bar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem; }
.bar .small { padding: .3rem .6rem; }
.card { margin-bottom: 1rem; }
h2 { margin: 0 0 .2rem; font-size: 1.2rem; }
h3 { margin: 0 0 1rem; }
.preview { width: 100%; border-radius: .6rem; margin: .8rem 0; background: #000; }
.preview.hidden { display: none; }
.row { display: flex; gap: .5rem; }
.row .input { flex: 1; }
.detail { display: flex; justify-content: space-between; align-items: center; padding: .6rem 0; border-bottom: 1px solid var(--line); }
.detail:first-of-type { border-top: 1px solid var(--line); }
.result-card .btn { margin-top: 1rem; }
</style>
