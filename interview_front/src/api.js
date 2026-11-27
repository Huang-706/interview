// API 请求封装：自动携带 token，统一错误处理
import { ref } from 'vue'

const TOKEN_KEY = 'grad_token';
const USER_KEY = 'grad_user';

// 全局登录状态：一处登录/退出，所有页面同步
function readUser() {
  try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null') } catch { return null }
}
export const currentUser = ref(readUser())

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || ''
}
export function getUser() {
  return currentUser.value
}
export function setSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token)
  localStorage.setItem(USER_KEY, JSON.stringify(user))
  currentUser.value = user
}
export function clearSession() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
  currentUser.value = null
}

async function request(path, options = {}) {
  const token = getToken()
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) }
  if (token) headers.Authorization = `Bearer ${token}`

  let res
  try {
    res = await fetch(`/api${path}`, {
      ...options,
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    })
  } catch {
    throw new Error('无法连接服务器，请检查后端是否已启动')
  }

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data.message || `请求失败 (${res.status})`)
    err.code = data.error
    err.status = res.status
    if (res.status === 401) clearSession()
    throw err
  }
  return data
}

export const api = {
  login: (username, password) => request('/login', { method: 'POST', body: { username, password } }),
  logout: () => request('/logout', { method: 'POST' }),
  me: () => request('/me'),
  register: (name, email) => request('/register', { method: 'POST', body: { name, email } }),

  listParticipants: (params = {}) => {
    const q = new URLSearchParams(params).toString()
    return request(`/participants${q ? '?' + q : ''}`)
  },
  createParticipant: (data) => request('/participants', { method: 'POST', body: data }),
  updateParticipant: (id, data) => request(`/participants/${id}`, { method: 'PUT', body: data }),

  lookup: (code) => request(`/lookup/${encodeURIComponent(code)}`),
  checkin: (code) => request('/checkin', { method: 'POST', body: { code } }),
  joinStage: (code) => request('/stage/join', { method: 'POST', body: { code } }),
  callNext: () => request('/stage/call', { method: 'POST' }),
  completeStage: (code) => request('/stage/complete', { method: 'POST', body: { code } }),
  queue: () => request('/queue'),
  stats: () => request('/stats'),
  display: () => request('/display'),
}
