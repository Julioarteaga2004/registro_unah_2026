/* ===================================================================
   Portal del estudiante (diseño de index.html)
   =================================================================== */
const state = {
  perfil: null,
  periodo: null,         
  matricula: null,      
  sinPeriodo: false,
  secciones: [],        
  seleccion: [],         
  historial: null,     
  espera: { enEspera: [], resueltas: [] },
  plan: null             
}

if (!sesion.token()) location.replace('login.html')

const VISTAS = ['inicio', 'historial', 'horario', 'plan', 'oferta', 'matricula', 'espera']

/* ---------- Utilidades de interfaz ---------- */
function toast(texto, tipo = '') {
  const t = document.createElement('div')
  t.className = 'toast ' + tipo
  t.textContent = texto
  $('#toasts').appendChild(t)
  setTimeout(() => t.remove(), 5500)
}

function aviso(texto) {
  $('#aviso').innerHTML = texto ? `<div class="aviso-error" role="alert">${esc(texto)}</div>` : ''
}

function confirmar({ titulo, texto, motivo = false, boton = 'Confirmar' }) {
  return new Promise((resolver) => {
    const d = $('#dlgConfirm')
    $('#cfTitulo').textContent = titulo
    $('#cfTexto').textContent = texto
    $('#cfMotivoWrap').hidden = !motivo
    $('#cfMotivo').value = ''
    $('#cfAceptar').textContent = boton
    d.returnValue = ''
    d.addEventListener('close',
      () => resolver(d.returnValue === 'si' ? { motivo: $('#cfMotivo').value.trim() } : null),
      { once: true })
    d.showModal()
  })
}

const nombreSec = (s) => `${s.asignatura.codigo}-${s.codigoSeccion}`
const activos = () => (state.matricula?.detalle ?? []).filter((d) => d.estado === 'Activa')
const vacio = (titulo, texto, boton = '') =>
  `<div class="vacio"><h3>${esc(titulo)}</h3><p>${esc(texto)}</p>${boton}</div>`
const irA = (v, txt) => `<button class="btn" data-ir="${v}">${esc(txt)}</button>`

/* ---------- Carga de datos ---------- */
async function cargarMatricula() {
  try {
    const r = await llamar('/enrollments/me')
    state.periodo = r.periodo
    state.matricula = r.matricula
    state.sinPeriodo = false
  } catch (e) {
    if (e.status !== 404) throw e
    state.sinPeriodo = true      
    state.periodo = null
    state.matricula = null
  }
}

async function refrescar() {
  await cargarMatricula()
  const [secciones, espera, historial] = await Promise.all([
    state.sinPeriodo ? { datos: [] } : llamar('/sections'),
    llamar('/enrollments/waitlist/me'),
    llamar('/academic-history')
  ])
  state.secciones = secciones.datos
  state.espera = espera
  state.historial = historial
  
  state.seleccion = state.seleccion.filter((s) => state.secciones.some((x) => x._id === s._id && x.cuposDisponibles > 0))
  renderTodo()
}

function renderTodo() {
  renderBadge()
  renderInicio()
  renderHistorial()
  renderHorario()
  renderMatricula()
  renderOferta()
  renderEspera()
  if (state.plan) renderPlan()
}

function renderBadge() {
  const n = state.espera.enEspera.length
  const b = $('#badgeEspera')
  b.hidden = n === 0
  b.textContent = n
}


const hoyTexto = () => {
  const t = new Date().toLocaleDateString('es-HN', { weekday: 'long', day: 'numeric', month: 'long' })
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/* Próximo bloque de clase a partir de ahora */
function proximaClase() {
  const lista = activos()
  if (!lista.length) return null
  const ahora = new Date()
  const minAhora = ahora.getHours() * 60 + ahora.getMinutes()
  const hoy = ((ahora.getDay() + 6) % 7) + 1          // 1 = lunes ... 7 = domingo

  for (let off = 0; off < 8; off++) {
    const dia = ((hoy - 1 + off) % 7) + 1
    const bloques = lista
      .flatMap((d) => d.horarios.filter((h) => h.dia === dia).map((h) => ({ d, h })))
      .filter(({ h }) => off > 0 || aMin(h.horaFin) > minAhora)
      .sort((a, b) => aMin(a.h.horaInicio) - aMin(b.h.horaInicio))
    if (bloques.length) {
      const { d, h } = bloques[0]
      const enCurso = off === 0 && aMin(h.horaInicio) <= minAhora
      const etiqueta = enCurso ? `AHORA · hasta ${h.horaFin}`
        : off === 0 ? `HOY ${h.horaInicio}`
        : off === 1 ? `MAÑANA ${h.horaInicio}`
        : `${DIAS[dia].toUpperCase()} ${h.horaInicio}`
      return { d, etiqueta }
    }
  }
  return null
}

const circulo = (valor, texto) =>
  `<div class="circular-progress" style="background: conic-gradient(var(--accent) ${valor ?? 0}%, #e2e8f0 0deg);"><span>${texto}</span></div>`

function renderInicio() {
  const p = state.perfil
  const r = state.historial.resumen
  const m = state.matricula
  const lista = activos()
  const nombre = p.nombres.split(' ')[0]

  // Métricas
  const ip = r.ultimoPeriodo
  const subPeriodo = !ip ? 'Aún no hay períodos con notas'
    : r.variacion == null ? `Período ${esc(ip.nombre)}`
    : r.variacion > 0 ? `${r.variacion} puntos arriba del período anterior`
    : r.variacion < 0 ? `${Math.abs(r.variacion)} puntos abajo del período anterior`
    : 'Igual que el período anterior'
  const subGlobal = r.indiceGlobal == null ? 'Sin notas registradas'
    : r.indiceGlobal >= 80 ? 'Buen rendimiento académico'
    : r.indiceGlobal >= 70 ? 'Rendimiento aceptable' : 'Hay espacio para mejorar'

  // Próxima clase
  const prox = proximaClase()
  const bloqueProx = prox
    ? `<div class="class-info-box"><span class="class-tag">${esc(prox.etiqueta)}</span>
        <div class="class-title">${esc(prox.d.asignatura.nombre)}</div>
        <div class="class-room">${esc(prox.d.aula ? `Aula ${prox.d.aula.edificio} ${prox.d.aula.codigo}` : 'Aula por asignar')}</div>
        <div class="class-prof" style="margin-top:.2rem">${esc(prox.d.docente?.nombre ?? 'Docente por asignar')}</div></div>`
    : `<div class="class-info-box"><div class="class-title">Sin clases próximas</div>
        <div class="class-room">${lista.length ? 'No hay más clases esta semana.' : 'Aún no tienes asignaturas matriculadas.'}</div></div>`

  // Mis clases
  const filas = lista.map((d) => `
    <tr>
      <td><span class="code-badge">${esc(d.asignatura.codigo)}</span> ${esc(d.asignatura.nombre)}</td>
      <td>${esc(d.codigoSeccion)}</td>
      <td>${esc(d.aula ? d.aula.codigo : '—')}</td>
      <td>${esc(soloDias(d.horarios))}</td>
      <td>${esc(d.docente?.nombre ?? 'Por asignar')}</td>
    </tr>`).join('')
  const tablaClases = lista.length
    ? `<div class="tabla-wrap"><table class="classes-table"><thead><tr><th>Asignatura</th><th>Sección</th><th>Aula</th><th>Días</th><th>Catedrático</th></tr></thead><tbody>${filas}</tbody></table></div>`
    : vacio(state.sinPeriodo ? 'No hay un período abierto' : 'Aún no tienes asignaturas matriculadas',
        state.sinPeriodo ? 'Cuando se abra el período podrás matricularte.' : 'Elige tus clases del período.',
        state.sinPeriodo ? '' : irA('oferta', 'Matricular clases'))

  // Avisos
  let avisos = ''
  const enEspera = state.espera.enEspera
  if (enEspera.length)
    avisos += `<div class="notice-card amber"><div class="notice-icon">⏳</div><div class="notice-content">
      <h4>LISTA DE ESPERA • ${enEspera.length} sección${enEspera.length > 1 ? 'es' : ''}</h4>
      <p>${enEspera.map((e) => `${esc(e.asignatura.codigo)}-${esc(e.codigoSeccion)} (posición ${e.posicion} de ${e.enEspera})`).join(' · ')}. Si se libera un cupo, te matriculamos automáticamente.</p>
      <a data-ir="espera">Ver mi lista de espera</a></div></div>`
  const nuevas = state.espera.resueltas.filter((x) => x.estado === 'Matriculado' && Date.now() - new Date(x.fechaResolucion) < 3 * 86400000)
  if (nuevas.length)
    avisos += `<div class="notice-card verde"><div class="notice-icon">✔</div><div class="notice-content">
      <h4>¡CUPO ASIGNADO!</h4>
      <p>Pasaste de la lista de espera a la matrícula en: ${nuevas.map((x) => `${esc(x.asignatura.codigo)}-${esc(x.codigoSeccion)}`).join(', ')}.</p>
      <a data-ir="matricula">Ver mi matrícula</a></div></div>`

  const limite = state.periodo?.fechaLimiteRetiro
  const avisoPeriodo = limite
    ? `<div class="notice-card"><div class="notice-icon">🔔</div><div class="notice-content">
        <h4>AVISO IMPORTANTE • Adiciones y cancelaciones</h4>
        <p>${new Date(limite) > new Date()
          ? `El período de adiciones y cancelaciones finaliza el ${esc(fechaLarga(limite))}.`
          : `El período de adiciones y cancelaciones finalizó el ${esc(fechaLarga(limite))}.`}</p>
        <a data-ir="oferta">Ir a matrícula de clases</a></div></div>`
    : ''

  $('#v-inicio').innerHTML = `
    <div class="welcome-header">
      <div>
        <span class="period-badge">${state.periodo ? `Período académico ${esc(state.periodo.nombre)}` : 'Sin período abierto'}</span>
        <h1>Bienvenido de vuelta, ${esc(nombre)}</h1>
        <p>${esc(p.estudiante?.carrera?.nombre ?? '')}</p>
      </div>
      <div class="date-pill">${esc(hoyTexto())}</div>
    </div>

    ${avisos}

    <div class="dashboard-grid">
      <div class="metrics-container">
        <div class="card metric-card">
          <h3>Índice del período</h3>
          <div class="metric-content"><div><div class="metric-value">${ip ? ip.indice + '%' : '—'}</div></div>
            ${circulo(ip?.indice, ip ? Math.round(ip.indice) : '—')}</div>
          <div class="metric-sub">${subPeriodo}</div>
        </div>
        <div class="card metric-card">
          <h3>Índice global</h3>
          <div class="metric-content"><div><div class="metric-value">${r.indiceGlobal != null ? r.indiceGlobal + '%' : '—'}</div></div>
            ${circulo(r.indiceGlobal, r.indiceGlobal != null ? Math.round(r.indiceGlobal) : '—')}</div>
          <div class="metric-sub">${subGlobal}</div>
        </div>
      </div>
      <div class="card next-class-card"><h3>PRÓXIMA CLASE</h3>${bloqueProx}</div>
    </div>

    <div class="fila-2">
      <div class="classes-section" style="margin-bottom:0">
        <div class="classes-header">
          <div><h3>Mis clases del período</h3>
            <span style="font-size:.75rem">${lista.length} asignatura${lista.length === 1 ? '' : 's'} matriculada${lista.length === 1 ? '' : 's'}${m ? ` · ${m.totalCreditos} UV` : ''}</span></div>
          <a href="#" data-ir="horario" style="font-size:.8rem;color:var(--accent);text-decoration:none;font-weight:600">Ver horario →</a>
        </div>
        ${tablaClases}
      </div>

      <div class="academic-progress-card">
        <div>
          <h3>AVANCE ACADÉMICO</h3>
          <div class="progress-number">${Math.round(r.porcentajeAvance)}%</div>
          <div class="progress-bar-bg"><div class="progress-bar-fill" style="width:${r.porcentajeAvance}%"></div></div>
          <p>${r.asignaturasAprobadas} de ${r.asignaturasPlan} asignaturas completadas · ${r.creditosAprobados} de ${r.creditosPlan} UV</p>
        </div>
        <a href="#" data-ir="plan">Ver plan de estudios →</a>
      </div>
    </div>

    ${avisoPeriodo}`
}

/* ===================================================================
   HISTORIAL ACADÉMICO
   =================================================================== */
const ESTADO_NOTA = {
  Aprobada: '<span class="estado ok">Aprobada</span>',
  Reprobada: '<span class="estado mal">Reprobada</span>',
  Cursando: '<span class="estado cur">Cursando</span>'
}

function renderHistorial() {
  const h = state.historial
  const r = h.resumen

  const bloques = [...h.periodos].reverse().map((p) => `
    <div class="classes-section periodo-bloque">
      <div class="classes-header">
        <div><h3>Período ${esc(p.periodo.nombre)}</h3>
          <span style="font-size:.75rem">${p.asignaturas.length} asignatura${p.asignaturas.length === 1 ? '' : 's'} · ${p.creditosAprobados} UV aprobadas</span></div>
        <span class="period-badge">${p.indice != null ? `Índice ${p.indice}%` : 'En curso'}</span>
      </div>
      <div class="tabla-wrap"><table class="classes-table">
        <thead><tr><th>Asignatura</th><th class="num">UV</th><th class="num">Nota</th><th>Estado</th></tr></thead>
        <tbody>${p.asignaturas.map((a) => `
          <tr><td><span class="code-badge">${esc(a.codigo)}</span> ${esc(a.nombre)}</td>
          <td class="num">${a.creditos}</td>
          <td class="num">${a.nota != null ? a.nota : '—'}</td>
          <td>${ESTADO_NOTA[a.estado] ?? esc(a.estado)}</td></tr>`).join('')}</tbody></table></div>
    </div>`).join('')

  $('#v-historial').innerHTML = `
    <div class="page-title"><h1>Historial académico</h1><p>Tus notas por período y tu avance en la carrera.</p></div>
    <div class="fila-4">
      <div class="card metric-card"><h3>Índice global</h3><div class="metric-small">${r.indiceGlobal != null ? r.indiceGlobal + '%' : '—'}</div></div>
      <div class="card metric-card"><h3>Unidades valorativas</h3><div class="metric-small">${r.creditosAprobados} <small>de ${r.creditosPlan}</small></div>
        <div class="bar-uv"><div style="width:${r.creditosPlan ? (r.creditosAprobados / r.creditosPlan) * 100 : 0}%"></div></div></div>
      <div class="card metric-card"><h3>Asignaturas aprobadas</h3><div class="metric-small">${r.asignaturasAprobadas} <small>de ${r.asignaturasPlan}</small></div></div>
      <div class="card metric-card"><h3>Avance de la carrera</h3><div class="metric-small">${Math.round(r.porcentajeAvance)}%</div>
        <div class="bar-uv"><div style="width:${r.porcentajeAvance}%"></div></div></div>
    </div>
    ${h.periodos.length ? bloques : vacio('Aún no tienes historial', 'Cuando se registren tus notas, aparecerán aquí.')}`
}

/* ===================================================================
   HORARIO SEMANAL
   =================================================================== */
function renderHorario() {
  const lista = activos()
  const cont = $('#v-horario')
  const titulo = `<div class="page-title"><h1>Horario de clases</h1><p>${state.periodo ? `Período ${esc(state.periodo.nombre)}` : 'Sin período abierto'}</p></div>`
  if (!lista.length) {
    cont.innerHTML = titulo + vacio('No tienes clases matriculadas', 'Tu horario aparecerá cuando matricules asignaturas.',
      state.sinPeriodo ? '' : irA('oferta', 'Matricular clases'))
    return
  }

  const bloques = lista.flatMap((d, i) => d.horarios.map((h) => ({
    ...h, color: i % 6, codigo: d.asignatura.codigo, seccion: d.codigoSeccion, aula: d.aula?.codigo ?? ''
  })))
  const inicio = Math.min(7, ...bloques.map((b) => Math.floor(aMin(b.horaInicio) / 60)))
  const fin = Math.max(18, ...bloques.map((b) => Math.ceil(aMin(b.horaFin) / 60)))
  const dias = bloques.some((b) => b.dia === 7) ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5, 6]
  const alto = 46
  const total = (fin - inicio) * alto

  const horas = Array.from({ length: fin - inicio + 1 }, (_, i) => i + inicio)
  const colHoras = `<div><div class="cab"></div><div class="horas" style="height:${total}px">
    ${horas.map((h) => `<span class="hora" style="top:${(h - inicio) * alto}px">${String(h).padStart(2, '0')}:00</span>`).join('')}</div></div>`
  const lineas = horas.map((h) => `<div class="linea" style="top:${(h - inicio) * alto}px"></div>`).join('')
  const columnas = dias.map((d) => {
    const delDia = bloques.filter((b) => b.dia === d).map((b) => {
      const top = ((aMin(b.horaInicio) - inicio * 60) / 60) * alto
      const h = ((aMin(b.horaFin) - aMin(b.horaInicio)) / 60) * alto
      return `<div class="bloque-clase c${b.color}" style="top:${top}px;height:${h - 2}px">
        <b>${esc(b.codigo)}-${esc(b.seccion)}</b>${esc(b.horaInicio)}–${esc(b.horaFin)}<br>${esc(b.aula)}</div>`
    }).join('')
    return `<div><div class="cab">${DIAS[d]}</div><div class="col" style="height:${total}px">${lineas}${delDia}</div></div>`
  }).join('')

  cont.innerHTML = titulo + `<div class="classes-section"><div class="semana" style="grid-template-columns:52px repeat(${dias.length}, minmax(100px, 1fr))">${colHoras}${columnas}</div></div>`
}

/* ===================================================================
   PLAN DE ESTUDIOS
   =================================================================== */
async function cargarPlan() {
  const params = new URLSearchParams({ limit: 100 })
  const q = $('#pBuscar').value.trim()
  if (q) params.set('search', q)
  if ($('#pAnio').value) params.set('anioPlan', $('#pAnio').value)
  const carreraId = state.perfil.estudiante?.carrera?.id
  if (carreraId) params.set('carreraId', carreraId)
  try {
    state.plan = (await llamar('/subjects?' + params)).datos
    renderPlan()
  } catch (err) { $('#tablaPlan').innerHTML = `<div class="aviso-error">${esc(err.message)}</div>` }
}

/* Estado de cada asignatura según historial y matrícula actual */
function estadoPlan(codigo) {
  const mejor = new Map()
  const orden = { Aprobada: 3, Cursando: 2, Reprobada: 1 }
  for (const p of state.historial.periodos) for (const a of p.asignaturas)
    if ((orden[a.estado] ?? 0) > (orden[mejor.get(a.codigo)] ?? 0)) mejor.set(a.codigo, a.estado)
  if (mejor.get(codigo) === 'Aprobada') return '<span class="estado ok">Aprobada</span>'
  if (activos().some((d) => d.asignatura.codigo === codigo)) return '<span class="estado cur">Matriculada</span>'
  if (state.espera.enEspera.some((e) => e.asignatura.codigo === codigo)) return '<span class="estado esp">En espera</span>'
  if (mejor.get(codigo) === 'Cursando') return '<span class="estado cur">Cursando</span>'
  if (mejor.get(codigo) === 'Reprobada') return '<span class="estado mal">Reprobada</span>'
  return '<span class="estado pen">Pendiente</span>'
}

function renderPlan() {
  const tabla = $('#tablaPlan')
  if (!state.plan.length) { tabla.innerHTML = vacio('Sin resultados', 'Prueba con otra búsqueda.'); return }
  tabla.innerHTML = `<table class="classes-table">
    <thead><tr><th>Asignatura</th><th class="num">UV</th><th>Año / Período</th><th>Prerrequisitos</th><th>Estado</th></tr></thead>
    <tbody>${state.plan.map((a) => `
      <tr><td><span class="code-badge">${esc(a.codigo)}</span> ${esc(a.nombre)}</td>
      <td class="num">${a.creditos}</td>
      <td>${a.anioPlan ? `Año ${a.anioPlan} · P${a.periodoPlan}` : '—'}</td>
      <td>${a.prerrequisitos.length
        ? a.prerrequisitos.map((p) => `<span class="code-badge" title="${esc(p.nombre)}" style="margin-right:.25rem">${esc(p.codigo)}</span>`).join('')
        : '<span class="muted">Ninguno</span>'}</td>
      <td>${estadoPlan(a.codigo)}</td></tr>`).join('')}</tbody></table>`
}

let esperaPlan
const buscarPlan = () => { clearTimeout(esperaPlan); esperaPlan = setTimeout(cargarPlan, 300) }
$('#pBuscar').addEventListener('input', buscarPlan)
$('#pAnio').addEventListener('change', cargarPlan)

/* ===================================================================
   MI MATRÍCULA
   =================================================================== */
function renderMatricula() {
  const cont = $('#v-matricula')
  const titulo = `<div class="page-title"><h1>Mi matrícula</h1><p>${state.periodo ? `Período ${esc(state.periodo.nombre)}` : 'Sin período abierto'}</p></div>`

  if (state.sinPeriodo) { cont.innerHTML = titulo + vacio('No hay un período de matrícula abierto', 'Cuando la universidad abra el período podrás matricularte desde aquí.'); return }

  const m = state.matricula
  const max = state.periodo.maxCreditos
  const lista = activos()
  if (!m || !lista.length) {
    cont.innerHTML = titulo + vacio('Aún no tienes asignaturas matriculadas',
      `Puedes llevar hasta ${max} UV en este período.`, irA('oferta', 'Matricular clases'))
    return
  }

  const pct = Math.min(100, Math.round((m.totalCreditos / max) * 100))
  const filas = lista.map((d) => `
    <tr>
      <td><span class="code-badge">${esc(d.asignatura.codigo)}</span> ${esc(d.asignatura.nombre)}</td>
      <td>${esc(d.codigoSeccion)}</td>
      <td>${esc(d.docente?.nombre ?? 'Por asignar')}</td>
      <td>${esc(d.aula ? `${d.aula.edificio} ${d.aula.codigo}` : 'Por asignar')}</td>
      <td>${esc(textoHorarios(d.horarios))}</td>
      <td class="num">${d.asignatura.creditos}</td>
      <td><button class="btn btn-mal btn-peq" data-retirar="${esc(d.seccionId)}"
        data-nombre="${esc(d.asignatura.codigo + ' ' + d.asignatura.nombre)}">Retirar</button></td>
    </tr>`).join('')

  const retiradas = (m.detalle ?? []).filter((d) => d.estado === 'Retirada')
  const bloqueRetiradas = retiradas.length
    ? `<p class="muted" style="font-size:.8rem;margin-bottom:1.5rem">Retiradas: ${retiradas.map((d) =>
        `<span class="code-badge">${esc(d.asignatura.codigo)}-${esc(d.codigoSeccion)}</span>`).join(' ')}</p>` : ''

  cont.innerHTML = titulo + `
    <div class="fila-4" style="grid-template-columns:1.4fr 1fr 1fr">
      <div class="card metric-card"><h3>Créditos matriculados</h3>
        <div class="metric-small">${m.totalCreditos} <small>de ${max} UV</small></div>
        <div class="bar-uv ${pct >= 100 ? 'llena' : ''}"><div style="width:${pct}%"></div></div></div>
      <div class="card metric-card"><h3>Asignaturas</h3><div class="metric-small">${m.totalAsignaturas}</div></div>
      <div class="card metric-card"><h3>Código de matrícula</h3><div class="metric-small" style="font-size:1.05rem">${esc(m.codigoMatricula)}</div>
        <div class="metric-sub" style="margin-top:.4rem">Confirmada el ${esc(fechaLarga(m.fechaConfirmacion))}</div></div>
    </div>
    <div class="classes-section">
      <div class="classes-header"><h3>Asignaturas del período ${esc(state.periodo.nombre)}</h3>
        <button class="btn btn-sec btn-peq" id="verComprobante">Ver comprobante</button></div>
      <div class="tabla-wrap"><table class="classes-table">
        <thead><tr><th>Asignatura</th><th>Sección</th><th>Docente</th><th>Aula</th><th>Horario</th><th class="num">UV</th><th></th></tr></thead>
        <tbody>${filas}</tbody></table></div>
    </div>
    ${bloqueRetiradas}`
}

$('#v-matricula').addEventListener('click', async (e) => {
  if (e.target.closest('[data-ir]')) return
  if (e.target.closest('#verComprobante')) return mostrarComprobante()
  const btn = e.target.closest('[data-retirar]')
  if (!btn) return
  const r = await confirmar({
    titulo: 'Retirar asignatura',
    texto: `¿Seguro que quieres retirar ${btn.dataset.nombre}? Se libera tu cupo y deberás matricularla de nuevo si te arrepientes.`,
    motivo: true, boton: 'Sí, retirar'
  })
  if (!r) return
  try {
    await llamar(`/enrollments/${state.matricula.id}/withdraw`, {
      metodo: 'POST', cuerpo: { seccionId: btn.dataset.retirar, motivo: r.motivo || undefined }
    })
    toast('Asignatura retirada', 'ok')
    await refrescar()
  } catch (err) { toast(err.message, 'error') }
})

async function mostrarComprobante() {
  try {
    const c = await llamar(`/enrollments/${state.matricula.id}/receipt`)
    const filas = c.asignaturas.map((a) => `
      <tr><td><span class="code-badge">${esc(a.codigo)}</span> ${esc(a.nombre)}</td><td>${esc(a.seccion)}</td>
      <td>${esc(a.docente ?? '—')}</td><td>${esc(a.aula ?? '—')}</td>
      <td>${esc(textoHorarios(a.horarios))}</td><td class="num">${a.creditos}</td></tr>`).join('')
    $('#comprobante').innerHTML = `
      <div class="comp-cab"><div><h3>Comprobante de matrícula</h3><span class="muted" style="font-size:.8rem">Período ${esc(c.periodo.nombre)}</span></div>
        <div style="text-align:right"><b>${esc(c.codigoMatricula)}</b><br>
        <span class="muted" style="font-size:.8rem">Emitido el ${esc(fechaLarga(c.fechaEmision))}</span></div></div>
      <div class="comp-datos">
        <div><b>Estudiante</b>${esc(c.estudiante.nombre)}</div>
        <div><b>Número de cuenta</b>${esc(c.estudiante.numeroCuenta)}</div>
        <div><b>Correo</b>${esc(c.estudiante.correo)}</div>
        <div><b>Carrera</b>${esc(c.estudiante.carrera?.nombre ?? '')}</div>
      </div>
      <div class="tabla-wrap"><table class="classes-table">
        <thead><tr><th>Asignatura</th><th>Sec.</th><th>Docente</th><th>Aula</th><th>Horario</th><th class="num">UV</th></tr></thead>
        <tbody>${filas}</tbody></table></div>
      <p style="margin:.85rem 0 0;text-align:right"><b>${c.totalAsignaturas} asignaturas · ${c.totalCreditos} créditos</b></p>`
    $('#dlgComprobante').showModal()
  } catch (err) { toast(err.message, 'error') }
}
$('#cerrarComp').addEventListener('click', () => $('#dlgComprobante').close())
$('#imprimirComp').addEventListener('click', () => window.print())

/* ===================================================================
   MATRÍCULA DE CLASES (oferta + lista de espera)
   =================================================================== */
function cupoTexto(s) {
  if (s.cuposDisponibles <= 0)
    return [`Sin cupos · ${s.enEspera} ${s.enEspera === 1 ? 'estudiante' : 'estudiantes'} en espera`, 'nada']
  if (s.cuposDisponibles <= 5) return [`Quedan ${s.cuposDisponibles} cupos`, 'poco']
  return [`${s.cuposDisponibles} cupos de ${s.cupoMaximo}`, '']
}

function renderOferta() {
  const lista = $('#listaOferta')

  if (state.sinPeriodo) {
    lista.innerHTML = vacio('No hay un período abierto', 'Aún no puedes matricular asignaturas.')
    renderBandeja()
    return
  }

  const q = $('#fBuscar').value.trim().toLowerCase()
  const soloCupo = $('#fCupo').checked
  const seccionesMatriculadas = new Set(activos().map((d) => d.seccionId))
  const asignaturasMatriculadas = new Set(activos().map((d) => d.asignatura._id))
  const elegidas = new Set(state.seleccion.map((s) => s._id))
  const esperaPorSeccion = new Map(state.espera.enEspera.map((e) => [e.seccionId, e]))
  const asignaturasEnEspera = new Set(state.espera.enEspera.map((e) => e.asignatura._id))

  const visibles = state.secciones.filter((s) =>
    (!soloCupo || s.cuposDisponibles > 0) &&
    (!q || `${s.asignatura.codigo} ${s.asignatura.nombre}`.toLowerCase().includes(q)))

  if (!visibles.length) {
    lista.innerHTML = vacio('Sin resultados', 'Prueba con otra búsqueda.')
    renderBandeja()
    return
  }

  lista.innerHTML = visibles.map((s) => {
    const [cupo, claseCupo] = cupoTexto(s)
    const miEspera = esperaPorSeccion.get(s._id)
    let accion
    if (seccionesMatriculadas.has(s._id)) accion = `<span class="estado ok">Matriculada</span>`
    else if (asignaturasMatriculadas.has(s.asignatura._id)) accion = `<span class="estado pen">Ya la llevas</span>`
    else if (miEspera) accion = `<span class="estado esp">En espera · posición ${miEspera.posicion} de ${miEspera.enEspera}</span>
      <button class="btn btn-mal btn-peq" data-salir-espera="${esc(miEspera.id ?? miEspera._id)}">Salir de la espera</button>`
    else if (s.cuposDisponibles <= 0) accion = asignaturasEnEspera.has(s.asignatura._id)
      ? `<span class="estado pen">Ya esperas otra sección</span>`
      : `<button class="btn btn-sec" data-espera="${esc(s._id)}">Unirme a la lista de espera</button>
         <small>Entrarás en la posición ${s.enEspera + 1}</small>`
    else if (elegidas.has(s._id)) accion = `<button class="btn btn-mal" data-add="${esc(s._id)}">Quitar</button>`
    else accion = `<button class="btn" data-add="${esc(s._id)}">Agregar</button>`

    return `<article class="sec ${elegidas.has(s._id) ? 'elegida' : ''}">
      <div>
        <h3>${esc(s.asignatura.codigo)} · ${esc(s.asignatura.nombre)}</h3>
        <div class="meta">Sección ${esc(s.codigoSeccion)} · ${s.asignatura.creditos} UV<br>
          ${esc(textoHorarios(s.horarios))}<br>
          ${esc(s.docente?.nombre ?? 'Docente por asignar')} · ${esc(s.aula ? `${s.aula.edificio} ${s.aula.codigo}` : 'Aula por asignar')}</div>
        <div class="cupos ${claseCupo}">${esc(cupo)}</div>
      </div>
      <div class="accion">${accion}</div>
    </article>`
  }).join('')

  renderBandeja()
}

function alternarSeleccion(id) {
  const s = state.secciones.find((x) => x._id === id)
  if (!s) return
  const i = state.seleccion.findIndex((x) => x._id === id)
  if (i >= 0) { state.seleccion.splice(i, 1); return renderOferta() }

  // Una sola sección por asignatura: la nueva reemplaza a la anterior
  state.seleccion = state.seleccion.filter((x) => x.asignatura._id !== s.asignatura._id)

  // Aviso rápido de choque (el servidor vuelve a validar al confirmar)
  const choque = [...activos(), ...state.seleccion].find((o) => chocan(s.horarios, o.horarios))
  if (choque) {
    toast(`${nombreSec(s)} choca en horario con ${nombreSec(choque)}`, 'error')
    return renderOferta()
  }
  state.seleccion.push(s)
  renderOferta()
}

function renderBandeja() {
  const b = $('#bandeja')
  if (state.sinPeriodo) { b.innerHTML = ''; return }

  if (!state.seleccion.length) {
    b.innerHTML = `<p class="muted" style="font-size:.85rem">Agrega secciones de la lista para armar tu matrícula.</p>
      <p class="nota-bandeja">Las secciones sin cupo tienen el botón “Unirme a la lista de espera”: si alguien se retira, el primero de la lista se matricula automáticamente.</p>`
    return
  }
  const max = state.periodo.maxCreditos
  const actuales = state.matricula?.totalCreditos ?? 0
  const nuevos = state.seleccion.reduce((t, s) => t + s.asignatura.creditos, 0)
  const total = actuales + nuevos
  const excede = total > max

  b.innerHTML = `
    <ul>${state.seleccion.map((s) => `
      <li><span><b>${esc(nombreSec(s))}</b> <span class="muted">${s.asignatura.creditos} UV</span></span>
      <button data-quitar="${esc(s._id)}" aria-label="Quitar ${esc(nombreSec(s))}">×</button></li>`).join('')}</ul>
    <div class="total"><span>Ya matriculados</span><span>${actuales} UV</span></div>
    <div class="total"><span>Nuevos</span><span>${nuevos} UV</span></div>
    <div class="total ${excede ? 'excede' : ''}"><span>Total</span><span>${total} de ${max} UV</span></div>
    ${excede ? `<div class="error-bandeja">Superas el máximo de ${max} créditos. Quita alguna asignatura.</div>` : ''}
    <div class="error-bandeja" id="errorBandeja" role="alert"></div>
    <button class="btn btn-lime" id="btnConfirmar" ${excede ? 'disabled' : ''}>Confirmar matrícula</button>`
}

async function unirseEspera(seccionId) {
  try {
    const r = await llamar('/enrollments/waitlist', { metodo: 'POST', cuerpo: { seccionId } })
    toast(r.mensaje, 'ok')
    await refrescar()
    if (!r.matriculado) cambiarVista('espera')
  } catch (err) { toast(err.message, 'error') }
}

async function salirEspera(id) {
  const r = await confirmar({
    titulo: 'Salir de la lista de espera',
    texto: 'Perderás tu posición en la fila. Si te arrepientes tendrás que volver a unirte al final.',
    boton: 'Sí, salir'
  })
  if (!r) return
  try {
    await llamar(`/enrollments/waitlist/${id}`, { metodo: 'DELETE' })
    toast('Saliste de la lista de espera', 'ok')
    await refrescar()
  } catch (err) { toast(err.message, 'error') }
}

$('#listaOferta').addEventListener('click', (e) => {
  const add = e.target.closest('[data-add]')
  if (add) return alternarSeleccion(add.dataset.add)
  const esp = e.target.closest('[data-espera]')
  if (esp) return unirseEspera(esp.dataset.espera)
  const sal = e.target.closest('[data-salir-espera]')
  if (sal) return salirEspera(sal.dataset.salirEspera)
})

$('#bandeja').addEventListener('click', async (e) => {
  const q = e.target.closest('[data-quitar]')
  if (q) {
    state.seleccion = state.seleccion.filter((s) => s._id !== q.dataset.quitar)
    return renderOferta()
  }
  if (!e.target.closest('#btnConfirmar')) return

  const btn = $('#btnConfirmar')
  btn.disabled = true
  $('#errorBandeja').textContent = ''
  try {
    await llamar('/enrollments', { metodo: 'POST', cuerpo: { seccionIds: state.seleccion.map((s) => s._id) } })
    toast('Matrícula confirmada', 'ok')
    state.seleccion = []
    await refrescar()
    cambiarVista('matricula')
  } catch (err) {
    $('#errorBandeja').textContent = err.message      // ej. prerrequisitos, choque, cupo
    btn.disabled = false
    if (err.datos?.codigo === 'SIN_CUPO') await refrescar()   // alguien tomó el último cupo
  }
})

$('#fBuscar').addEventListener('input', renderOferta)
$('#fCupo').addEventListener('change', renderOferta)

/* ===================================================================
   LISTA DE ESPERA
   =================================================================== */
function renderEspera() {
  const { enEspera, resueltas } = state.espera
  const filas = enEspera.map((e) => `
    <tr>
      <td><span class="code-badge">${esc(e.asignatura.codigo)}</span> ${esc(e.asignatura.nombre)}</td>
      <td>${esc(e.codigoSeccion)}</td>
      <td>${esc(textoHorarios(e.horarios))}</td>
      <td><span class="estado esp">Posición ${e.posicion} de ${e.enEspera}</span></td>
      <td>${esc(fechaLarga(e.fechaSolicitud))}</td>
      <td><button class="btn btn-mal btn-peq" data-salir-espera="${esc(e._id)}">Salir</button></td>
    </tr>`).join('')

  const tablaEspera = enEspera.length
    ? `<div class="tabla-wrap"><table class="classes-table">
        <thead><tr><th>Asignatura</th><th>Sección</th><th>Horario</th><th>Tu lugar</th><th>Desde</th><th></th></tr></thead>
        <tbody>${filas}</tbody></table></div>`
    : vacio('No estás en ninguna lista de espera',
        'Cuando una sección no tenga cupos podrás unirte desde Matrícula de clases.',
        state.sinPeriodo ? '' : irA('oferta', 'Ir a matrícula de clases'))

  const filasRes = resueltas.map((r) => `
    <tr>
      <td><span class="code-badge">${esc(r.asignatura.codigo)}</span> ${esc(r.asignatura.nombre)}</td>
      <td>${esc(r.codigoSeccion)}</td>
      <td>${r.estado === 'Matriculado' ? '<span class="estado ok">Matriculado</span>' : '<span class="estado pen">Cancelada</span>'}</td>
      <td class="muted">${esc(r.motivo ?? '')}</td>
      <td>${esc(fechaLarga(r.fechaResolucion))}</td>
    </tr>`).join('')

  $('#v-espera').innerHTML = `
    <div class="page-title"><h1>Lista de espera</h1>
      <p>Cuando se libera un cupo, el primero de la fila se matricula automáticamente si todavía cumple los requisitos.</p></div>
    <div class="classes-section"><div class="classes-header"><h3>En espera ahora</h3></div>${tablaEspera}</div>
    ${resueltas.length ? `<div class="classes-section"><div class="classes-header"><h3>Resueltas recientemente</h3></div>
      <div class="tabla-wrap"><table class="classes-table">
        <thead><tr><th>Asignatura</th><th>Sección</th><th>Resultado</th><th>Detalle</th><th>Fecha</th></tr></thead>
        <tbody>${filasRes}</tbody></table></div></div>` : ''}`
}

$('#v-espera').addEventListener('click', (e) => {
  const sal = e.target.closest('[data-salir-espera]')
  if (sal) salirEspera(sal.dataset.salirEspera)
})

/* ===================================================================
   Navegación (menú lateral, enlaces internos y menú móvil)
   =================================================================== */
function cambiarVista(nombre) {
  VISTAS.forEach((v) => $('#v-' + v).classList.toggle('activa', v === nombre))
  $$('.menu-item').forEach((a) => a.classList.toggle('active', a.dataset.vista === nombre))
  if (nombre === 'plan' && !state.plan) cargarPlan()
  cerrarMenu()
  window.scrollTo({ top: 0 })
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-vista], [data-ir]')
  if (!a) return
  e.preventDefault()
  cambiarVista(a.dataset.vista || a.dataset.ir)
})

const abrirMenu = () => { $('#sidebar').classList.add('abierto'); $('#velo').classList.add('visible') }
const cerrarMenu = () => { $('#sidebar').classList.remove('abierto'); $('#velo').classList.remove('visible') }
$('#menuToggle').addEventListener('click', abrirMenu)
$('#velo').addEventListener('click', cerrarMenu)

$('#salir').addEventListener('click', () => { sesion.cerrar(); location.href = 'login.html' })

/* ---------- Inicio ---------- */
;(async function iniciar() {
  try {
    state.perfil = await llamar('/auth/me')
    if (state.perfil.rol === 'ADMINISTRADOR') {
      location.replace('admin.html')
      return
    }
    if (state.perfil.rol !== 'ESTUDIANTE') {
      sesion.cerrar()
      location.replace('login.html')
      return
    }
    const p = state.perfil
    $('#uNombre').textContent = `${p.nombres} ${p.apellidos}`
    $('#uCuenta').textContent = `Cuenta: ${p.estudiante?.numeroCuenta ?? ''}`
    $('#uIniciales').textContent = ((p.nombres[0] || '') + (p.apellidos[0] || '')).toUpperCase()
    await refrescar()
  } catch (err) {
    aviso(err.message)
  }
})()
