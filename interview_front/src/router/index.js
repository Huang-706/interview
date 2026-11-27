import { createRouter, createWebHistory } from 'vue-router'
import ClaimView from '../views/ClaimView.vue'
import AdminView from '../views/AdminView.vue'
import EntryView from '../views/EntryView.vue'
import StageView from '../views/StageView.vue'
import DisplayView from '../views/DisplayView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'claim', component: ClaimView, meta: { title: '领取入场二维码' } },
    { path: '/admin', name: 'admin', component: AdminView, meta: { title: '管理后台' } },
    { path: '/entry', name: 'entry', component: EntryView, meta: { title: '签到台' } },
    { path: '/stage', name: 'stage', component: StageView, meta: { title: '舞台管理' } },
    { path: '/display', name: 'display', component: DisplayView, meta: { title: '舞台大屏', fullscreen: true } },
  ],
})

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · 毕业典礼` : '毕业典礼'
})

export default router
