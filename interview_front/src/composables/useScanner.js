import { ref, onBeforeUnmount } from 'vue'

// 摄像头扫码：优先用浏览器原生 BarcodeDetector（Chrome/Android 支持）
// iOS Safari 不支持时，页面会提示改用手动输入编号（需求本身也要求手动输入）
export function useScanner(onDetect) {
  const video = ref(null)
  const scanning = ref(false)
  const scanError = ref('')
  let stream = null
  let timer = 0
  let lastCode = ''
  let lastTime = 0
  let detector = null

  const supported = typeof window !== 'undefined' && 'BarcodeDetector' in window

  async function start() {
    scanError.value = ''
    if (!supported) {
      scanError.value = '当前浏览器不支持摄像头扫码（iOS Safari 等），请使用下方手动输入编号'
      return
    }
    try {
      detector = new window.BarcodeDetector({ formats: ['qr_code'] })
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
      scanning.value = true
      await new Promise((r) => setTimeout(r, 100))
      if (!video.value) return
      video.value.srcObject = stream
      await video.value.play()
      timer = setInterval(scanFrame, 300)
    } catch (e) {
      scanError.value = '无法打开摄像头：请确认使用 localhost/HTTPS 并允许相机权限'
      scanning.value = false
    }
  }

  async function scanFrame() {
    if (!scanning.value || !video.value || !detector) return
    try {
      const codes = await detector.detect(video.value)
      if (codes && codes.length) {
        const data = codes[0].rawValue.trim()
        const now = Date.now()
        if (data !== lastCode || now - lastTime > 3000) {
          lastCode = data
          lastTime = now
          onDetect(data)
        }
      }
    } catch {}
  }

  function stop() {
    scanning.value = false
    clearInterval(timer)
    if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null }
    if (video.value) video.value.srcObject = null
  }

  onBeforeUnmount(stop)
  return { video, scanning, scanError, start, stop, supported }
}
