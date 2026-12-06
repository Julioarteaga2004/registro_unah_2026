
const API = 'http://localhost:3000/api'

class ErrorApi extends Error {
  constructor(status, mensaje, datos = {}) { super(mensaje); this.status = status; this.datos = datos }
}

const sesion = {
  token: () => localStorage.getItem('token'),
  usuario() {
    try { return JSON.parse(localStorage.getItem('usuario')) } catch { return null }
  },
  guardar(token, usuario) {
    localStorage.setItem('token', token)
    localStorage.setItem('usuario', JSON.stringify(usuario))
  },
  cerrar() {
    localStorage.removeItem('token')
    localStorage.removeItem('usuario')
  }
}


async function llamar(ruta, { metodo = 'GET', cuerpo, auth = true } = {}) {
  const headers = {}
  if (cuerpo !== undefined) headers['Content-Type'] = 'application/json'
  if (auth && sesion.token()) headers.Authorization = 'Bearer ' + sesion.token()

  let r
  try {
    r = await fetch(API + ruta, {
      method: metodo, headers, body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined
    })
  } catch {
    throw new ErrorApi(0, 'No se pudo conectar con el servidor. Verifica que el backend esté encendido.')
  }

  const datos = await r.json().catch(() => ({}))
  if (!r.ok) {
    if (r.status === 401 && auth && sesion.token()) {
      sesion.cerrar()
      location.href = 'login.html?expirada=1'
    }
    throw new ErrorApi(r.status, datos.mensaje || 'Error del servidor', datos)
  }
  return datos
}

/* Escapa texto antes de insertarlo en HTML */
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

const $ = (s, r = document) => r.querySelector(s)
const $$ = (s, r = document) => [...r.querySelectorAll(s)]

/* ---------- Horarios ---------- */
const DIAS = ['', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const aMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m }

/* "Lun, Mié 07:00–09:00 · Mar 14:00–16:00" */
function textoHorarios(horarios) {
  const grupos = new Map()
  for (const h of [...horarios].sort((a, b) => a.dia - b.dia)) {
    const k = `${h.horaInicio}–${h.horaFin}`
    grupos.set(k, [...(grupos.get(k) ?? []), DIAS[h.dia]])
  }
  return [...grupos].map(([rango, dias]) => `${dias.join(', ')} ${rango}`).join(' · ')
}

/* Solo los días: "Lu · Mi · Vi" */
const soloDias = (horarios) => [...new Set(horarios.map((h) => h.dia))].sort().map((d) => DIAS[d]).join(' · ')

const chocan = (a, b) => a.some((x) => b.some((y) =>
  x.dia === y.dia && aMin(x.horaInicio) < aMin(y.horaFin) && aMin(y.horaInicio) < aMin(x.horaFin)))

const fechaLarga = (f) => f
  ? new Date(f).toLocaleDateString('es-HN', { day: 'numeric', month: 'long', year: 'numeric' })
  : ''
