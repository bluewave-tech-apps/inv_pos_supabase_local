const copy = {
  en: {
    dir: 'ltr',
    badge: 'Offline Mode',
    title: 'You are currently offline',
    desc: 'This page was not cached yet. Your queued POS checkouts and Stock Count entries remain safely stored on this device and will synchronize automatically once connection returns.',
    retry: 'Retry Connection',
    pos: 'Open POS Terminal',
    sc: 'Open Stock Count',
    toggle: 'العربية',
  },
  ar: {
    dir: 'rtl',
    badge: 'وضع عدم الاتصال',
    title: 'أنت غير متصل بالإنترنت حالياً',
    desc: 'لم يتم تخزين هذه الصفحة مؤقتاً بعد. عمليات نقطة البيع وجرد المخزون المعلقة محفوظة بأمان على هذا الجهاز وستتم مزامنتها تلقائياً فور عودة الاتصال.',
    retry: 'إعادة المحاولة',
    pos: 'فتح نقطة البيع',
    sc: 'فتح جرد المخزون',
    toggle: 'English',
  },
}

let currentLang = (
  localStorage.getItem('app_i18n_lang') ||
  localStorage.getItem('i18nextLng') ||
  navigator.language ||
  'en'
).startsWith('ar')
  ? 'ar'
  : 'en'

function render() {
  const t = copy[currentLang]
  document.documentElement.lang = currentLang
  document.documentElement.dir = t.dir
  const badge = document.getElementById('badge')
  const title = document.getElementById('title')
  const desc = document.getElementById('desc')
  const retryBtn = document.getElementById('retryBtn')
  const posLink = document.getElementById('posLink')
  const scLink = document.getElementById('scLink')
  const langToggle = document.getElementById('langToggle')

  if (badge) badge.textContent = t.badge
  if (title) title.textContent = t.title
  if (desc) desc.textContent = t.desc
  if (retryBtn) retryBtn.textContent = t.retry
  if (posLink) posLink.textContent = t.pos
  if (scLink) scLink.textContent = t.sc
  if (langToggle) langToggle.textContent = t.toggle
}

function toggleLang() {
  currentLang = currentLang === 'ar' ? 'en' : 'ar'
  render()
}

document.addEventListener('DOMContentLoaded', () => {
  const retryBtn = document.getElementById('retryBtn')
  const langToggle = document.getElementById('langToggle')
  retryBtn?.addEventListener('click', () => window.location.reload())
  langToggle?.addEventListener('click', toggleLang)
  render()
})

window.addEventListener('online', () => window.location.reload())
