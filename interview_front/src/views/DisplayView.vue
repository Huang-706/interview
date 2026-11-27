<script setup>
import { ref, onMounted, onBeforeUnmount, computed } from 'vue'
import { api } from '../api'

const current = ref(null)
const stats = ref(null)
const connected = ref(false)
const clock = ref('')
let es = null
let timer = null

function updateClock() {
  clock.value = new Date().toLocaleTimeString('zh-CN', { hour12: false })
}

function applyState(payload) {
  if (!payload) return
  if ('current' in payload) current.value = payload.current
  if ('stats' in payload) stats.value = payload.stats
}

onMounted(async () => {
  updateClock()
  timer = setInterval(updateClock, 1000)
  try { applyState(await api.display()) } catch {}

  // SSE 实时推送，舞台切换后大屏自动更新
  es = new EventSource('/api/events')
  es.onopen = () => (connected.value = true)
  es.addEventListener('state', (e) => {
    try { applyState(JSON.parse(e.data)) } catch {}
  })
  es.addEventListener('stats', (e) => {
    try { applyState(JSON.parse(e.data)) } catch {}
  })
  es.onerror = () => (connected.value = false)
})

onBeforeUnmount(() => {
  if (es) es.close()
  if (timer) clearInterval(timer)
})

const codeSpaced = computed(() =>
  current.value ? current.value.unique_code.replace(/(.{4})/g, '$1 ').trim() : ''
)
</script>

<template>
  <div class="screen">
    <header class="top">
      <div class="title">2026 毕业典礼</div>
      <div class="clock">{{ clock }}</div>
    </header>

    <main class="center">
      <template v-if="current">
        <div class="label">有请上台</div>
        <div class="name">{{ current.name }}</div>
        <div class="code">{{ codeSpaced }}</div>
        <div class="divider"></div>
        <div class="hint">请前往舞台领取证书</div>
      </template>
      <template v-else>
        <div class="label">毕业典礼</div>
        <div class="name idle">敬请期待</div>
        <div class="hint">下一位参与者即将上台</div>
      </template>
    </main>

    <footer class="bottom">
      <div v-if="stats" class="stat">
        <span>已签到 <b>{{ stats.checkedIn }}</b> / {{ stats.total }}</span>
        <span>等候 <b>{{ stats.waiting }}</b></span>
        <span>已完成 <b>{{ stats.completed }}</b></span>
      </div>
      <div class="conn" :class="{ off: !connected }">
        {{ connected ? '● 实时连接' : '○ 连接中断，尝试重连…' }}
      </div>
    </footer>
  </div>
</template>

<style scoped>
.screen { position: fixed; inset: 0; background: linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #1e3a8a 100%); color: #fff; display: flex; flex-direction: column; }
.top { display: flex; justify-content: space-between; align-items: center; padding: 1.5rem 2.5rem; font-size: 1.2rem; letter-spacing: .05em; }
.title { font-weight: 700; }
.clock { font-variant-numeric: tabular-nums; opacity: .8; }
.center { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 1rem; }
.label { font-size: clamp(1.2rem, 3vw, 2rem); color: #a5b4fc; letter-spacing: .4em; margin-bottom: 1rem; }
.name { font-size: clamp(4rem, 14vw, 11rem); font-weight: 800; line-height: 1.1; text-shadow: 0 4px 30px rgba(0,0,0,.3); }
.name.idle { font-size: clamp(3rem, 9vw, 7rem); opacity: .9; }
.code { font-size: clamp(1.2rem, 3.5vw, 2.6rem); font-family: ui-monospace, monospace; letter-spacing: .15em; color: #fbbf24; margin-top: 1rem; }
.divider { width: 120px; height: 3px; background: #fbbf24; margin: 1.5rem auto; border-radius: 2px; }
.hint { font-size: clamp(1rem, 2vw, 1.5rem); opacity: .75; }
.bottom { padding: 1.2rem 2.5rem; display: flex; justify-content: space-between; align-items: center; font-size: 1rem; }
.stat { display: flex; gap: 2rem; opacity: .85; }
.stat b { color: #fbbf24; font-size: 1.2rem; }
.conn { font-size: .9rem; color: #6ee7b7; }
.conn.off { color: #fca5a5; }
</style>
