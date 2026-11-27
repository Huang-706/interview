<script setup>
import { ref, onMounted } from 'vue'
import QRCode from 'qrcode'
import { api } from '../api'

const name = ref('')
const email = ref('')
const result = ref(null)
const error = ref('')
const loading = ref(false)
const qrDataUrl = ref('')

onMounted(() => {
  const saved = localStorage.getItem('grad_my_code')
  if (saved) {
    try {
      result.value = JSON.parse(saved)
      QRCode.toDataURL(result.value.uniqueCode, { width: 320, margin: 2, color: { dark: '#1f2937', light: '#ffffff' } })
        .then((url) => (qrDataUrl.value = url))
    } catch {}
  }
})

async function submit() {
  error.value = ''
  if (!name.value.trim()) { error.value = '请填写姓名'; return }
  if (!/^\S+@\S+\.\S+$/.test(email.value)) { error.value = '邮箱格式不正确'; return }
  loading.value = true
  try {
    const data = await api.register(name.value.trim(), email.value.trim())
    result.value = data
    localStorage.setItem('grad_my_code', JSON.stringify(data))
    qrDataUrl.value = await QRCode.toDataURL(data.uniqueCode, {
      width: 320, margin: 2, color: { dark: '#1f2937', light: '#ffffff' },
    })
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

function reset() {
  result.value = null
  qrDataUrl.value = ''
  localStorage.removeItem('grad_my_code')
}
</script>

<template>
  <div class="claim">
    <header class="hero">
      <div class="cap">2026 毕业典礼</div>
      <h1>领取你的入场二维码</h1>
      <p>填写资料生成专属二维码，现场出示给工作人员扫码签到</p>
    </header>

    <div v-if="!result" class="card form-card">
      <div v-if="error" class="flash error">{{ error }}</div>
      <form @submit.prevent="submit">
        <div class="field">
          <label>姓名</label>
          <input v-model="name" class="input" placeholder="请输入你的姓名" required />
        </div>
        <div class="field">
          <label>邮箱</label>
          <input v-model="email" class="input" type="email" placeholder="name@example.com" required />
        </div>
        <button class="btn block lg" :disabled="loading">{{ loading ? '生成中…' : '生成我的二维码' }}</button>
      </form>
      <p class="muted small center" style="margin-top:1rem">同一邮箱重复提交会返回同一个二维码</p>
    </div>

    <div v-else class="card ticket">
      <div class="flash success center">二维码已生成，请保存到手机</div>
      <div class="qr-box">
        <img v-if="qrDataUrl" :src="qrDataUrl" alt="入场二维码" />
      </div>
      <div class="info">
        <div><span class="muted">姓名</span><strong>{{ result.name }}</strong></div>
        <div><span class="muted">编号</span><strong class="mono">{{ result.uniqueCode }}</strong></div>
      </div>
      <button class="btn ghost block" @click="reset">重新领取</button>
    </div>

    <nav class="links">
      <RouterLink to="/entry">工作人员签到 →</RouterLink>
      <RouterLink to="/display">舞台大屏 →</RouterLink>
    </nav>
  </div>
</template>

<style scoped>
.claim { max-width: 480px; margin: 0 auto; padding: 2rem 1rem 4rem; }
.hero { text-align: center; margin-bottom: 1.5rem; }
.cap { display: inline-block; background: #eef2ff; color: var(--primary); padding: .3rem .8rem; border-radius: 999px; font-size: .8rem; font-weight: 700; }
h1 { font-size: 1.7rem; margin: .8rem 0 .3rem; }
.hero p { color: var(--muted); margin: 0; }
.form-card { padding: 1.5rem; }
.ticket { text-align: center; }
.qr-box { margin: 1rem auto; width: 240px; height: 240px; display: flex; align-items: center; justify-content: center; border: 1px dashed var(--line); border-radius: .8rem; }
.qr-box img { width: 100%; height: 100%; }
.info { text-align: left; margin: 1rem 0; padding: 1rem; background: var(--bg); border-radius: .6rem; }
.info > div { display: flex; justify-content: space-between; padding: .35rem 0; }
.links { display: flex; justify-content: space-between; margin-top: 2rem; font-size: .9rem; }
.links a { color: var(--primary); text-decoration: none; }
</style>
