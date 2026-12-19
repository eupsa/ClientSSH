// O main manda status, versão e o início do fade pelo preload (window.splash).
const status = document.getElementById('status')
window.splash.onStatus((t) => {
  const cur = document.createElement('span')
  cur.className = 'cur'
  cur.textContent = '_'
  status.replaceChildren(t, cur)
})
window.splash.onVersion((v) => (document.getElementById('ver').textContent = 'v' + v))
window.splash.onClose(() => document.body.classList.add('out'))
