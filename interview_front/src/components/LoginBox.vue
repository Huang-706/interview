<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { api, setSession } from '../api'

const emit = defineEmits(['logged-in'])
const router = useRouter()

// 不同角色登录后跳转到各自的工作页面
const HOME_BY_ROLE = { admin: '/admin', entry: '/entry', stage: '/stage' }

const username = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)

async function submit() {
  error.value = ''
  loading.value = true
  try {
    const { token, user } = await api.login(username.value, password.value)
    setSession(token, user)
    emit('logged-in', user)
    // 按身份跳转到对应页面
    router.push(HOME_BY_ROLE[user.role] || '/')
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="login-wrap">
    <div class="card login-card">
      <h2>工作人员登录</h2>
      <p class="muted small">请使用你的账号登录以继续</p>
      <div v-if="error" class="flash error">{{ error }}</div>
      <form @submit.prevent="submit">
        <div class="field">
          <label>用户名</label>
          <input v-model="username" class="input" autocomplete="username" placeholder="如 entry / stage / admin" required />
        </div>
        <div class="field">
          <label>密码</label>
          <input v-model="password" class="input" type="password" autocomplete="current-password" placeholder="密码" required />
        </div>
        <button class="btn block lg" :disabled="loading">{{ loading ? '登录中…' : '登录' }}</button>
      </form>
      <p class="muted small center" style="margin-top:1rem">
        演示账号：admin/admin123 · entry/entry123 · stage/stage123
      </p>
    </div>
  </div>
</template>

<style scoped>
.login-wrap { display: flex; justify-content: center; align-items: center; min-height: 70vh; padding: 1rem; }
.login-card { width: 100%; max-width: 380px; }
h2 { margin: 0 0 .3rem; }
</style>
