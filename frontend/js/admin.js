const state = {
  perfil: null,
  periodos: [],
  periodoId: '',
  opciones: { asignaturas: [], docentes: [], aulas: [], carreras: [] },
  asignaturas: [],
  secciones: [],
  vista: 'inicio',
  busqueda: ''
}

const labelDias = ['', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

if (!sesion.token()) location.replace('login.html')

function toast(texto, tipo = '') {
  const elemento = document.createElement('div')
  elemento.className = `toast ${tipo}`
  elemento.textContent = texto
  $('#toasts').appendChild(elemento)
  setTimeout(() => elemento.remove(), 5000)
}

function fecha(valor, conHora = false) {
  if (!valor) return '—'
  const opciones = { day: 'numeric', month: 'short', year: 'numeric', timeZone: conHora ? 'America/Tegucigalpa' : 'UTC' }
  if (conHora) Object.assign(opciones, { hour: '2-digit', minute: '2-digit' })
  return new Date(valor).toLocaleString('es-HN', opciones)
}

function badgeEstado(estado) {
  const clase = estado === 'Activa' || estado === 'Abierto' || estado === 'Confirmada'
    ? 'ok' : estado === 'Planificado' ? 'warn' : 'off'
  return `<span class="badge ${clase}">${esc(estado)}</span>`
}

function query(path, params = {}) {
  const url = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') url.set(key, value)
  })
  const search = url.toString()
  return llamar(`${path}${search ? `?${search}` : ''}`)
}

function pageHead(titulo, descripcion, accion = '') {
  return `<div class="page-head"><div><span class="eyebrow">Gestión universitaria</span><h2>${esc(titulo)}</h2><p>${esc(descripcion)}</p></div>${accion}</div>`
}

function tableMessage(mensaje, clase = 'empty') {
  return `<div class="${clase}">${esc(mensaje)}</div>`
}

function selectedPeriod() {
  return state.periodos.find((p) => p._id === state.periodoId)
}

function sectionsPath() {
  return query('/admin/reports/sections', { periodoId: state.periodoId })
}

function fillPeriodSelect() {
  const select = $('#periodFilter')
  select.innerHTML = state.periodos.length
    ? state.periodos.map((p) => `<option value="${esc(p._id)}">${esc(p.nombre)} · ${esc(p.estado)}</option>`).join('')
    : '<option value="">Sin períodos creados</option>'
  select.value = state.periodoId
}

function loadingView() {
  $('#viewContent').innerHTML = '<div class="loading">Cargando información…</div>'
}

function showView(view) {
  state.vista = view
  state.busqueda = ''
  $$('.nav button').forEach((button) => button.classList.toggle('active', button.dataset.view === view))
  $('#sidebar').classList.remove('open')
  $('#backdrop').classList.remove('show')
  loadView(view)
}

async function loadView(view) {
  loadingView()
  try {
    if (view === 'inicio') await renderHome()
    else if (view === 'asignaturas') await renderSubjects()
    else if (view === 'secciones') await renderSections()
    else if (view === 'estudiantes') await renderStudents()
    else if (view === 'matriculas') await renderEnrollments()
    else if (view === 'reportes') await renderReports()
    else if (view === 'periodos') renderPeriods()
  } catch (error) {
    $('#viewContent').innerHTML = `${pageHead('No se pudo cargar', 'Ocurrió un error al consultar el servidor.')}${tableMessage(error.message, 'error-box')}`
  }
}

async function renderHome() {
  const activePeriod = selectedPeriod()
  const summary = activePeriod ? await query('/admin/reports/summary', { periodoId: activePeriod._id }) : null
  const sections = activePeriod ? await sectionsPath() : null
  const full = sections?.datos.filter((section) => section.cuposDisponibles <= 0).length ?? 0
  const mostDemanded = summary?.asignaturasMayorDemanda ?? []
  $('#viewContent').innerHTML = `
    <div class="view">
      <section class="hero"><span class="eyebrow">Espacio de trabajo administrativo</span><h2>Hola, ${esc(state.perfil.nombres.split(' ')[0])}. Todo listo para gestionar el período.</h2><p>${activePeriod ? `Período ${esc(activePeriod.nombre)} · matrícula ${esc(activePeriod.estado.toLowerCase())}` : 'Crea un período para comenzar a administrar matrículas y secciones.'}</p></section>
      <div class="grid stats">
        <article class="card stat-card"><span class="stat-label">Estudiantes registrados</span><strong class="stat-value">${summary?.estudiantes ?? '—'}</strong><small class="stat-foot">Cuentas en el sistema</small></article>
        <article class="card stat-card"><span class="stat-label">Matrículas confirmadas</span><strong class="stat-value">${summary?.matriculas ?? '—'}</strong><small class="stat-foot">${activePeriod ? esc(activePeriod.nombre) : 'Selecciona un período'}</small></article>
        <article class="card stat-card"><span class="stat-label">Estudiantes matriculados</span><strong class="stat-value">${summary?.matriculados ?? '—'}</strong><small class="stat-foot">Inscripciones activas del período</small></article>
        <article class="card stat-card"><span class="stat-label">Secciones llenas</span><strong class="stat-value">${full}</strong><small class="stat-foot">${sections?.resumen.totalSecciones ?? 0} secciones en total</small></article>
      </div>
      <div class="grid two-col">
        <section class="card"><div class="card-title"><div><h3>Asignaturas con mayor demanda</h3><p>Según las inscripciones activas</p></div><button class="btn soft small" data-view="reportes">Ver reportes</button></div>
          ${mostDemanded.length ? `<div class="demand-list">${mostDemanded.slice(0, 5).map((item, index) => `<div class="demand-row"><span class="rank">${index + 1}</span><div><strong>${esc(item.codigo)} · ${esc(item.nombre)}</strong><small>Asignatura</small></div><b>${item.matriculados}</b></div>`).join('')}</div>` : tableMessage(activePeriod ? 'Todavía no hay inscripciones para este período.' : 'No hay un período seleccionado.')}
        </section>
        <section class="card"><div class="card-title"><div><h3>Estado del período</h3><p>Control de apertura de matrícula</p></div><button class="btn soft small" data-view="periodos">Administrar</button></div>
          ${activePeriod ? `<div class="period-row"><div><strong>${esc(activePeriod.nombre)}</strong><small> · ${esc(fecha(activePeriod.fechaInicio))} a ${esc(fecha(activePeriod.fechaFin))}</small></div>${badgeEstado(activePeriod.estado)}</div><p class="muted" style="font-size:11px;margin:12px 0 0">Cierre de matrícula: ${esc(fecha(activePeriod.finMatricula, true))}</p>` : tableMessage('Aún no se han creado períodos.')}
        </section>
      </div>
    </div>`
}

async function renderSubjects() {
  const search = state.busqueda
  const response = await query('/admin/subjects', { limit: 100, search })
  state.asignaturas = response.datos
  const rows = response.datos.map((subject) => `
    <tr>
      <td><span class="code">${esc(subject.codigo)}</span></td>
      <td><strong>${esc(subject.nombre)}</strong><br><span class="muted">${esc(subject.descripcion || 'Sin descripción')}</span></td>
      <td>${subject.creditos} UV</td><td>${subject.anioPlan ? `Año ${subject.anioPlan}` : '—'}${subject.periodoPlan ? ` · Período ${subject.periodoPlan}` : ''}</td>
      <td>${badgeEstado(subject.estado)}</td>
      <td><div class="inline-actions"><button class="btn soft small" data-edit-subject="${esc(subject._id)}">Editar</button><button class="btn ${subject.estado === 'Activa' ? 'danger' : 'ghost'} small" data-toggle-subject="${esc(subject._id)}" data-status="${subject.estado === 'Activa' ? 'Inactiva' : 'Activa'}">${subject.estado === 'Activa' ? 'Desactivar' : 'Activar'}</button></div></td>
    </tr>`).join('')
  $('#viewContent').innerHTML = `<div class="view">${pageHead('Asignaturas', 'Crea, consulta, actualiza o desactiva asignaturas.', '<button class="btn primary" data-new-subject>＋ Nueva asignatura</button>')}
    <section class="card"><div class="toolbar"><label class="search"><input id="subjectSearch" type="search" placeholder="Buscar por código o nombre" value="${esc(search)}"></label><span class="muted">${response.total} asignaturas</span></div>
    <div class="table-wrap">${rows ? `<table><thead><tr><th>Código</th><th>Asignatura</th><th>Créditos</th><th>Plan académico</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>${rows}</tbody></table>` : tableMessage('No se encontraron asignaturas.')}</div></section></div>`
  debounceSearch('#subjectSearch', () => { state.busqueda = $('#subjectSearch').value.trim(); renderSubjects().catch(showLoadError) })
}

async function renderSections() {
  if (!state.periodoId) {
    $('#viewContent').innerHTML = `${pageHead('Secciones y cupos', 'Asigna docentes, horarios y aulas; aumenta el cupo cuando sea necesario.', '<button class="btn primary" data-new-section disabled>＋ Nueva sección</button>')}<section class="card">${tableMessage('Crea o selecciona un período académico para administrar secciones.')}</section>`
    return
  }
  const [report, options] = await Promise.all([sectionsPath(), query('/admin/options')])
  state.secciones = report.datos
  state.opciones = options
  const rows = report.datos.map((section) => {
    const pct = section.porcentajeOcupacion ?? 0
    return `<tr>
      <td><span class="code">${esc(section.asignatura.codigo)}-${esc(section.codigoSeccion)}</span><br><span class="muted">${esc(section.asignatura.nombre)}</span></td>
      <td>${esc(section.docente?.nombre ?? 'Sin asignar')}<br><span class="muted">${section.aula ? `${esc(section.aula.edificio)} · ${esc(section.aula.codigo)}` : 'Sin aula'}</span></td>
      <td><div class="occupancy"><div class="occupancy-top"><span>${section.cuposOcupados} / ${section.cupoMaximo}</span><b>${pct}%</b></div><div class="bar ${pct >= 100 ? 'full' : ''}"><span style="width:${Math.min(pct, 100)}%"></span></div><small class="muted">${section.cuposDisponibles} disponibles</small></div></td>
      <td>${esc(section.horarios.map((slot) => `${labelDias[slot.dia]} ${slot.horaInicio}–${slot.horaFin}`).join(' · '))}</td>
      <td>${badgeEstado(section.estado)}</td><td><button class="btn soft small" data-edit-section="${esc(section._id)}">Editar / cupos</button></td>
    </tr>`
  }).join('')
  $('#viewContent').innerHTML = `<div class="view">${pageHead('Secciones y cupos', `Administra ${esc(report.periodo.nombre)}: docente, aula, horario y capacidad.`, '<button class="btn primary" data-new-section>＋ Nueva sección</button>')}
    <div class="grid stats">
      <article class="card stat-card"><span class="stat-label">Secciones</span><strong class="stat-value">${report.resumen.totalSecciones}</strong><small class="stat-foot">Período seleccionado</small></article>
      <article class="card stat-card"><span class="stat-label">Cupos ocupados</span><strong class="stat-value">${report.resumen.totalOcupados}</strong><small class="stat-foot">De ${report.resumen.totalCupos} disponibles</small></article>
      <article class="card stat-card"><span class="stat-label">Ocupación</span><strong class="stat-value">${report.resumen.ocupacionGlobal}%</strong><small class="stat-foot">Promedio del período</small></article>
      <article class="card stat-card"><span class="stat-label">Secciones llenas</span><strong class="stat-value">${report.resumen.seccionesLlenas}</strong><small class="stat-foot">${report.resumen.totalEnEspera} estudiantes en espera</small></article>
    </div>
    <section class="card"><div class="toolbar"><span class="muted">La capacidad puede aumentarse desde “Editar / cupos”. El servidor valida que no sea menor a la matrícula actual ni exceda el aula.</span></div>
    <div class="table-wrap">${rows ? `<table><thead><tr><th>Asignatura / sección</th><th>Docente / aula</th><th>Ocupación</th><th>Horario</th><th>Estado</th><th></th></tr></thead><tbody>${rows}</tbody></table>` : tableMessage('No hay secciones para este período.')}</div></section></div>`
}

async function renderStudents() {
  const response = await query('/admin/students', { search: state.busqueda, limit: 100 })
  const rows = response.datos.map((student) => `<tr><td><span class="code">${esc(student.numeroCuenta)}</span></td><td><strong>${esc(student.persona.nombres)} ${esc(student.persona.apellidos)}</strong><br><span class="muted">${esc(student.persona.correo)}</span></td><td>${esc(student.carrera?.nombre ?? '—')}</td><td>${badgeEstado(student.persona.estado)}</td><td>${esc(fecha(student.fechaIngreso))}</td></tr>`).join('')
  $('#viewContent').innerHTML = `<div class="view">${pageHead('Estudiantes', 'Consulta las cuentas, carreras y estado de los estudiantes.')}
    <section class="card"><div class="toolbar"><label class="search"><input id="studentSearch" type="search" placeholder="Buscar por nombre, cuenta o correo" value="${esc(state.busqueda)}"></label><span class="muted">${response.total} estudiantes</span></div>
    <div class="table-wrap">${rows ? `<table><thead><tr><th>Número de cuenta</th><th>Estudiante</th><th>Carrera</th><th>Estado</th><th>Ingreso</th></tr></thead><tbody>${rows}</tbody></table>` : tableMessage('No se encontraron estudiantes.')}</div></section></div>`
  debounceSearch('#studentSearch', () => { state.busqueda = $('#studentSearch').value.trim(); renderStudents().catch(showLoadError) })
}

async function renderEnrollments() {
  if (!state.periodoId) {
    $('#viewContent').innerHTML = `${pageHead('Matrículas', 'Consulta las matrículas por período académico.')}<section class="card">${tableMessage('Crea o selecciona un período académico para consultar sus matrículas.')}</section>`
    return
  }
  const response = await query('/admin/enrollments', { periodoId: state.periodoId, search: state.busqueda, limit: 100 })
  const rows = response.datos.map((enrollment) => `<tr><td><span class="code">${esc(enrollment.codigoMatricula)}</span></td><td><strong>${esc(enrollment.estudiante.nombres)} ${esc(enrollment.estudiante.apellidos)}</strong><br><span class="muted">${esc(enrollment.estudiante.numeroCuenta)} · ${esc(enrollment.estudiante.correo)}</span></td><td>${esc(enrollment.estudiante.carrera ?? '—')}</td><td>${enrollment.detalle.map((detail) => `<span class="code" title="${esc(detail.asignatura.nombre)}">${esc(detail.asignatura.codigo)}-${esc(detail.codigoSeccion)}</span>`).join(' ') || '—'}</td><td>${enrollment.detalle.length}</td><td>${badgeEstado(enrollment.estado)}</td><td>${esc(fecha(enrollment.fechaConfirmacion, true))}</td></tr>`).join('')
  $('#viewContent').innerHTML = `<div class="view">${pageHead('Matrículas', `Consulta las matrículas de ${esc(response.periodo.nombre)}.`)}
    <section class="card"><div class="toolbar"><label class="search"><input id="enrollmentSearch" type="search" placeholder="Buscar estudiante, cuenta o correo" value="${esc(state.busqueda)}"></label><span class="muted">${response.total} matrículas</span></div>
    <div class="table-wrap">${rows ? `<table><thead><tr><th>Código</th><th>Estudiante</th><th>Carrera</th><th>Asignaturas inscritas</th><th>Total</th><th>Estado</th><th>Confirmada</th></tr></thead><tbody>${rows}</tbody></table>` : tableMessage('No hay matrículas para este período.')}</div></section></div>`
  debounceSearch('#enrollmentSearch', () => { state.busqueda = $('#enrollmentSearch').value.trim(); renderEnrollments().catch(showLoadError) })
}

async function renderReports() {
  if (!state.periodoId) {
    $('#viewContent').innerHTML = `${pageHead('Reportes', 'Indicadores básicos de matrícula y ocupación.')}<section class="card">${tableMessage('Selecciona un período académico para consultar los reportes.')}</section>`
    return
  }
  const [summary, sections] = await Promise.all([
    query('/admin/reports/summary', { periodoId: state.periodoId }),
    sectionsPath()
  ])
  const rows = sections.datos.map((section) => `<tr><td><span class="code">${esc(section.asignatura.codigo)}-${esc(section.codigoSeccion)}</span> ${esc(section.asignatura.nombre)}</td><td><div class="occupancy"><div class="occupancy-top"><span>${section.cuposOcupados} / ${section.cupoMaximo}</span><b>${section.porcentajeOcupacion}%</b></div><div class="bar ${section.porcentajeOcupacion >= 100 ? 'full' : ''}"><span style="width:${Math.min(section.porcentajeOcupacion, 100)}%"></span></div></div></td><td>${section.cuposDisponibles}</td><td>${section.porcentajeOcupacion >= 100 ? '<span class="badge off">Llena</span>' : '<span class="badge ok">Con cupo</span>'}</td></tr>`).join('')
  const ranking = summary.asignaturasMayorDemanda.length
    ? `<div class="demand-list">${summary.asignaturasMayorDemanda.map((item, i) => `<div class="demand-row"><span class="rank">${i + 1}</span><div><strong>${esc(item.codigo)} · ${esc(item.nombre)}</strong><small>Estudiantes inscritos</small></div><b>${item.matriculados}</b></div>`).join('')}</div>`
    : tableMessage('No hay inscripciones activas.')
  $('#viewContent').innerHTML = `<div class="view">${pageHead('Reportes básicos', `Resumen de ${esc(summary.periodo.nombre)}.`)}
    <div class="grid stats">
      <article class="card stat-card"><span class="stat-label">Estudiantes matriculados</span><strong class="stat-value">${summary.matriculados}</strong><small class="stat-foot">Inscripciones activas</small></article>
      <article class="card stat-card"><span class="stat-label">Matrículas</span><strong class="stat-value">${summary.matriculas}</strong><small class="stat-foot">Confirmadas</small></article>
      <article class="card stat-card"><span class="stat-label">Secciones llenas</span><strong class="stat-value">${sections.resumen.seccionesLlenas}</strong><small class="stat-foot">De ${sections.resumen.totalSecciones} secciones</small></article>
      <article class="card stat-card"><span class="stat-label">Ocupación total</span><strong class="stat-value">${sections.resumen.ocupacionGlobal}%</strong><small class="stat-foot">${sections.resumen.totalOcupados} de ${sections.resumen.totalCupos} cupos</small></article>
    </div>
    <div class="grid two-col"><section class="card"><div class="card-title"><div><h3>Asignaturas con mayor demanda</h3><p>Ordenadas por estudiantes inscritos</p></div></div>${ranking}</section>
    <section class="card"><div class="card-title"><div><h3>Secciones llenas</h3><p>${sections.resumen.seccionesLlenas} requieren atención de capacidad</p></div></div>${sections.resumen.seccionesLlenas ? `<div class="demand-list">${sections.datos.filter((s) => s.cuposDisponibles <= 0).map((s) => `<div class="demand-row"><span class="rank">!</span><div><strong>${esc(s.asignatura.codigo)}-${esc(s.codigoSeccion)}</strong><small>${esc(s.asignatura.nombre)}</small></div><b>${s.cuposOcupados}/${s.cupoMaximo}</b></div>`).join('')}</div>` : tableMessage('No hay secciones llenas.')}</section></div>
    <section class="card" style="margin-top:16px"><div class="card-title"><div><h3>Ocupación por sección</h3><p>Disponibilidad actual de cupos</p></div></div><div class="table-wrap">${rows ? `<table><thead><tr><th>Asignatura</th><th>Ocupación</th><th>Disponibles</th><th>Estado</th></tr></thead><tbody>${rows}</tbody></table>` : tableMessage('No hay secciones.')}</div></section></div>`
}

function renderPeriods() {
  const rows = state.periodos.map((period) => {
    const action = period.estado === 'Abierto'
      ? `<button class="btn danger small" data-period-status="${esc(period._id)}" data-status="Cerrado">Cerrar matrícula</button>`
      : period.estado === 'Planificado'
        ? `<button class="btn primary small" data-period-status="${esc(period._id)}" data-status="Abierto">Activar período</button>`
        : '<span class="muted">Período cerrado</span>'
    return `<div class="period-row"><div><strong>${esc(period.nombre)} ${badgeEstado(period.estado)}</strong><small>Período académico: ${esc(fecha(period.fechaInicio))} – ${esc(fecha(period.fechaFin))}<br>Matrícula: ${esc(fecha(period.inicioMatricula))} – ${esc(fecha(period.finMatricula))} · Retiro hasta ${esc(fecha(period.fechaLimiteRetiro))} · Máximo ${period.maxCreditos} UV</small></div><div class="inline-actions">${action}</div></div>`
  }).join('')
  $('#viewContent').innerHTML = `<div class="view">${pageHead('Períodos académicos', 'Activa o cierra la matrícula y prepara períodos futuros.', '<button class="btn primary" data-new-period>＋ Nuevo período</button>')}
    <section class="card"><div class="card-title"><div><h3>Períodos registrados</h3><p>Solo puede existir un período abierto a la vez.</p></div></div>${rows || tableMessage('No hay períodos registrados. Crea uno para empezar.')}</section></div>`
}

let searchTimer
function debounceSearch(selector, action) {
  const input = $(selector)
  if (!input) return
  input.addEventListener('input', () => {
    clearTimeout(searchTimer)
    searchTimer = setTimeout(action, 250)
  })
}

function showLoadError(error) {
  toast(error.message || 'No se pudo actualizar la información.', 'error')
}

function confirmar(mensaje, accion) {
  const dialog = $('#confirmDialog')
  $('#confirmMessage').textContent = mensaje
  $('#confirmAccept').textContent = accion
  dialog.returnValue = ''
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'confirm'), { once: true })
    dialog.showModal()
  })
}

function openEditor(titulo, descripcion, tipo, datos = {}) {
  const form = $('#editorForm')
  $('#editorTitle').textContent = titulo
  $('#editorHint').textContent = descripcion
  form.dataset.type = tipo
  form.dataset.id = datos._id ?? ''
  if (tipo === 'subject') form.innerHTML = subjectForm(datos)
  else if (tipo === 'section') form.innerHTML = sectionForm(datos)
  else form.innerHTML = periodForm()
  $('#editor').showModal()
}

function subjectForm(subject = {}) {
  const careers = state.opciones.carreras.map((career) => `<option value="${esc(career._id)}" ${String(subject.carreraId ?? subject.carrera?._id ?? '') === String(career._id) ? 'selected' : ''}>${esc(career.nombre)}</option>`).join('')
  return `<div class="form-grid">
    <div class="field"><label for="subjectCode">Código</label><input id="subjectCode" name="codigo" maxlength="10" required value="${esc(subject.codigo ?? '')}"></div>
    <div class="field"><label for="subjectCredits">Créditos</label><input id="subjectCredits" name="creditos" type="number" min="0" max="10" step="1" required value="${esc(subject.creditos ?? 0)}"></div>
    <div class="field full"><label for="subjectName">Nombre de la asignatura</label><input id="subjectName" name="nombre" maxlength="120" required value="${esc(subject.nombre ?? '')}"></div>
    <div class="field full"><label for="subjectDescription">Descripción</label><textarea id="subjectDescription" name="descripcion" maxlength="300">${esc(subject.descripcion ?? '')}</textarea></div>
    <div class="field full"><label for="subjectCareer">Carrera</label><select id="subjectCareer" name="carreraId"><option value="">Formación general</option>${careers}</select></div>
    <div class="field"><label for="subjectYear">Año del plan</label><select id="subjectYear" name="anioPlan"><option value="">Sin especificar</option>${[1, 2, 3, 4, 5].map((year) => `<option value="${year}" ${Number(subject.anioPlan) === year ? 'selected' : ''}>Año ${year}</option>`).join('')}</select></div>
    <div class="field"><label for="subjectTerm">Período del plan</label><select id="subjectTerm" name="periodoPlan"><option value="">Sin especificar</option>${[1, 2, 3].map((term) => `<option value="${term}" ${Number(subject.periodoPlan) === term ? 'selected' : ''}>Período ${term}</option>`).join('')}</select></div>
    <div class="field full"><label for="subjectPrerequisites">Prerrequisitos</label><textarea id="subjectPrerequisites" name="prerrequisitos" placeholder="ISC-101, MAT-110">${esc((subject.prerrequisitos ?? []).map((item) => item.codigo ?? item).join(', '))}</textarea><small>Escribe los códigos separados por coma. Déjalo vacío si no tiene prerrequisitos.</small></div>
  </div><p class="form-msg" id="formMessage"></p><div class="form-actions"><button type="button" class="btn ghost" data-cancel-editor>Cancelar</button><button class="btn primary" type="submit">Guardar asignatura</button></div>`
}

function scheduleRows(horarios = [], locked = false) {
  const source = horarios.length ? horarios : [{ dia: 1, horaInicio: '08:00', horaFin: '10:00' }]
  return source.map((slot) => `<div class="schedule-row form-grid" style="grid-column:1/-1;align-items:end">
    <div class="field"><label>Día</label><select name="dia" ${locked ? 'disabled' : ''}>${labelDias.slice(1).map((day, index) => `<option value="${index + 1}" ${slot.dia === index + 1 ? 'selected' : ''}>${day}</option>`).join('')}</select></div>
    <div class="field"><label>Hora de inicio</label><input name="horaInicio" type="time" required value="${esc(slot.horaInicio)}" ${locked ? 'disabled' : ''}></div>
    <div class="field"><label>Hora de fin</label><input name="horaFin" type="time" required value="${esc(slot.horaFin)}" ${locked ? 'disabled' : ''}></div>
    <button class="btn danger small remove-schedule" type="button" ${locked || source.length === 1 ? 'disabled' : ''} aria-label="Quitar horario">Quitar</button>
  </div>`).join('')
}

function sectionForm(section = {}) {
  const editing = Boolean(section._id)
  const subjects = state.opciones.asignaturas.map((subject) => `<option value="${esc(subject._id)}" ${String(section.asignatura?._id ?? '') === String(subject._id) ? 'selected' : ''}>${esc(subject.codigo)} · ${esc(subject.nombre)} (${subject.creditos} UV)</option>`).join('')
  const teachers = state.opciones.docentes.map((teacher) => `<option value="${esc(teacher._id)}" ${String(section.docente?._id ?? '') === String(teacher._id) ? 'selected' : ''}>${esc(teacher.nombre)}</option>`).join('')
  const classrooms = state.opciones.aulas.map((room) => `<option value="${esc(room._id)}" ${String(section.aula?._id ?? '') === String(room._id) ? 'selected' : ''}>${esc(room.edificio)} · ${esc(room.codigo)} (cap. ${room.capacidad})</option>`).join('')
  const occupied = section.cuposOcupados ?? 0
  return `<div class="form-grid">
    ${editing ? `<div class="field full"><label>Asignatura</label><input value="${esc(section.asignatura.codigo)} · ${esc(section.asignatura.nombre)}" disabled></div>` : `<div class="field full"><label for="sectionSubject">Asignatura</label><select id="sectionSubject" name="asignaturaId" required><option value="">Selecciona una asignatura</option>${subjects}</select></div>`}
    ${!editing ? `<div class="field"><label for="sectionCode">Código de sección</label><input id="sectionCode" name="codigoSeccion" maxlength="10" required placeholder="01"></div>` : `<div class="field"><label for="sectionCode">Código de sección</label><input id="sectionCode" name="codigoSeccion" maxlength="10" required value="${esc(section.codigoSeccion)}"></div>`}
    <div class="field"><label for="sectionCapacity">Cupo máximo</label><input id="sectionCapacity" name="cupoMaximo" type="number" min="${Math.max(1, occupied)}" required value="${esc(section.cupoMaximo ?? 30)}"><small>${occupied ? `${occupied} estudiantes ya inscritos. El cupo no puede reducirse por debajo de ese total.` : 'Puedes aumentar el cupo hasta la capacidad del aula.'}</small></div>
    <div class="field"><label for="sectionTeacher">Docente</label><select id="sectionTeacher" name="docenteId"><option value="">Sin asignar</option>${teachers}</select></div>
    <div class="field"><label for="sectionRoom">Aula</label><select id="sectionRoom" name="aulaId"><option value="">Sin asignar</option>${classrooms}</select></div>
    ${editing ? `<div class="field"><label for="sectionStatus">Estado</label><select id="sectionStatus" name="estado"><option ${section.estado === 'Activa' ? 'selected' : ''}>Activa</option><option ${section.estado === 'Inactiva' ? 'selected' : ''}>Inactiva</option></select></div>` : ''}
    <div class="field full"><label>Horario ${occupied ? '· No editable después de la primera matrícula' : ''}</label><div id="scheduleRows">${scheduleRows(section.horarios ?? [], occupied > 0)}</div><button class="btn soft small" type="button" id="addSchedule" ${occupied ? 'disabled' : ''}>＋ Agregar bloque horario</button></div>
    ${!editing ? `<input type="hidden" name="periodoId" value="${esc(state.periodoId)}">` : ''}
  </div><p class="form-msg" id="formMessage"></p><div class="form-actions"><button type="button" class="btn ghost" data-cancel-editor>Cancelar</button><button class="btn primary" type="submit">Guardar sección</button></div>`
}

function periodForm() {
  return `<div class="form-grid">
    <div class="field full"><label for="periodName">Nombre del período</label><input id="periodName" name="nombre" maxlength="20" required placeholder="2026-1"></div>
    <div class="field"><label for="termStart">Inicio del período</label><input id="termStart" name="fechaInicio" type="date" required></div>
    <div class="field"><label for="termEnd">Fin del período</label><input id="termEnd" name="fechaFin" type="date" required></div>
    <div class="field"><label for="enrollStart">Inicio de matrícula</label><input id="enrollStart" name="inicioMatricula" type="date" required></div>
    <div class="field"><label for="enrollEnd">Fin de matrícula</label><input id="enrollEnd" name="finMatricula" type="date" required></div>
    <div class="field"><label for="withdrawEnd">Fecha límite de retiro</label><input id="withdrawEnd" name="fechaLimiteRetiro" type="date" required></div>
    <div class="field"><label for="maxCredits">Máximo de créditos</label><input id="maxCredits" name="maxCreditos" type="number" min="1" max="40" value="20" required></div>
    <div class="field full"><small>El período nuevo queda planificado. Luego puedes activarlo desde la lista.</small></div>
  </div><p class="form-msg" id="formMessage"></p><div class="form-actions"><button type="button" class="btn ghost" data-cancel-editor>Cancelar</button><button class="btn primary" type="submit">Crear período</button></div>`
}

function closeEditor() {
  $('#editor').close()
}

function collectSchedules() {
  return $$('.schedule-row', $('#editorForm')).map((row) => ({
    dia: Number($('[name="dia"]', row).value),
    horaInicio: $('[name="horaInicio"]', row).value,
    horaFin: $('[name="horaFin"]', row).value
  }))
}

async function submitEditor(event) {
  event.preventDefault()
  const form = event.currentTarget
  const data = new FormData(form)
  const type = form.dataset.type
  const id = form.dataset.id
  const button = $('button[type="submit"]', form)
  button.disabled = true
  $('#formMessage').textContent = ''
  try {
    if (type === 'subject') {
      const body = {
        codigo: data.get('codigo'),
        nombre: data.get('nombre'),
        creditos: Number(data.get('creditos')),
        carreraId: data.get('carreraId') || null,
        descripcion: data.get('descripcion'),
        prerrequisitos: data.get('prerrequisitos').split(',').map((code) => code.trim()).filter(Boolean)
      }
      if (data.get('anioPlan')) body.anioPlan = Number(data.get('anioPlan'))
      if (data.get('periodoPlan')) body.periodoPlan = Number(data.get('periodoPlan'))
      await llamar(id ? `/admin/subjects/${id}` : '/admin/subjects', {
        metodo: id ? 'PUT' : 'POST', cuerpo: body
      })
      toast(id ? 'Asignatura actualizada.' : 'Asignatura creada.')
    } else if (type === 'section') {
      const body = {
        codigoSeccion: data.get('codigoSeccion'),
        cupoMaximo: Number(data.get('cupoMaximo')),
        docenteId: data.get('docenteId') || null,
        aulaId: data.get('aulaId') || null
      }
      if (!id) {
        body.periodoId = state.periodoId
        body.asignaturaId = data.get('asignaturaId')
        body.horarios = collectSchedules()
      } else {
        body.estado = data.get('estado')
        const previous = state.secciones.find((section) => section._id === id)
        if (previous?.cuposOcupados === 0) body.horarios = collectSchedules()
      }
      await llamar(id ? `/admin/sections/${id}` : '/admin/sections', {
        metodo: id ? 'PUT' : 'POST', cuerpo: body
      })
      toast(id ? 'Sección actualizada.' : 'Sección creada.')
    } else {
      await llamar('/admin/periods', {
        metodo: 'POST',
        cuerpo: {
          nombre: data.get('nombre'),
          fechaInicio: data.get('fechaInicio'),
          fechaFin: data.get('fechaFin'),
          inicioMatricula: data.get('inicioMatricula'),
          finMatricula: data.get('finMatricula'),
          fechaLimiteRetiro: data.get('fechaLimiteRetiro'),
          maxCreditos: Number(data.get('maxCreditos'))
        }
      })
      toast('Período creado y guardado como planificado.')
    }
    closeEditor()
    await refreshPeriods()
    await loadView(state.vista)
  } catch (error) {
    $('#formMessage').textContent = error.message
  } finally {
    button.disabled = false
  }
}

async function refreshPeriods() {
  const response = await llamar('/admin/periods')
  state.periodos = response.datos
  if (!state.periodos.some((period) => period._id === state.periodoId)) {
    state.periodoId = state.periodos.find((period) => period.estado === 'Abierto')?._id
      ?? state.periodos[0]?._id ?? ''
  }
  fillPeriodSelect()
}

async function handleClick(event) {
  const button = event.target.closest('button')
  if (!button) return
  if (button.hasAttribute('data-new-subject')) {
    if (!state.opciones.carreras.length) {
      const options = await query('/admin/options')
      state.opciones = options
    }
    openEditor('Nueva asignatura', 'Completa los datos académicos de la asignatura.', 'subject')
  } else if (button.dataset.editSubject) {
    const subject = state.asignaturas.find((item) => item._id === button.dataset.editSubject)
    if (subject) openEditor('Editar asignatura', 'Actualiza los datos de esta asignatura.', 'subject', subject)
  } else if (button.dataset.toggleSubject) {
    const subject = state.asignaturas.find((item) => item._id === button.dataset.toggleSubject)
    if (!(await confirmar(`¿Quieres ${button.dataset.status === 'Inactiva' ? 'desactivar' : 'activar'} ${subject?.codigo ?? 'esta asignatura'}?`, button.dataset.status === 'Inactiva' ? 'Desactivar asignatura' : 'Activar asignatura'))) return
    try {
      await llamar(`/admin/subjects/${button.dataset.toggleSubject}/status`, {
        metodo: 'PATCH', cuerpo: { estado: button.dataset.status }
      })
      toast(button.dataset.status === 'Inactiva' ? 'Asignatura desactivada.' : 'Asignatura activada.')
      await loadView('asignaturas')
    } catch (error) { toast(error.message, 'error') }
  } else if (button.hasAttribute('data-new-section')) {
    if (!state.opciones.asignaturas.length) state.opciones = await query('/admin/options')
    openEditor('Nueva sección', `Asigna curso, capacidad, horario y recursos para ${selectedPeriod()?.nombre ?? 'el período'}.`, 'section')
  } else if (button.dataset.editSection) {
    const section = state.secciones.find((item) => item._id === button.dataset.editSection)
    if (section) openEditor('Editar sección y cupos', 'Actualiza la asignación o amplía la capacidad de la sección.', 'section', section)
  } else if (button.hasAttribute('data-new-period')) {
    openEditor('Crear período académico', 'Define las fechas de clases y de matrícula.', 'period')
  } else if (button.dataset.periodStatus) {
    const period = state.periodos.find((item) => item._id === button.dataset.periodStatus)
    const action = button.dataset.status === 'Abierto' ? 'activar' : 'cerrar'
    if (!(await confirmar(`¿Quieres ${action} la matrícula del período ${period?.nombre ?? ''}?`, button.dataset.status === 'Abierto' ? 'Activar matrícula' : 'Cerrar matrícula'))) return
    try {
      await llamar(`/admin/periods/${button.dataset.periodStatus}/status`, {
        metodo: 'PATCH', cuerpo: { estado: button.dataset.status }
      })
      toast(button.dataset.status === 'Abierto' ? 'Matrícula activada.' : 'Período cerrado.')
      await refreshPeriods()
      await loadView('periodos')
    } catch (error) { toast(error.message, 'error') }
  } else if (button.hasAttribute('data-cancel-editor')) closeEditor()
  else if (button.dataset.view) showView(button.dataset.view)
  else if (button.classList.contains('remove-schedule')) {
    const rows = $$('.schedule-row', $('#editorForm'))
    if (rows.length > 1) button.closest('.schedule-row').remove()
  } else if (button.id === 'addSchedule') {
    const holder = $('#scheduleRows')
    holder.insertAdjacentHTML('beforeend', scheduleRows([{ dia: 1, horaInicio: '08:00', horaFin: '10:00' }]))
    const row = holder.lastElementChild
    $('.remove-schedule', row).disabled = false
  }
}

async function changePeriod() {
  state.periodoId = $('#periodFilter').value
  await loadView(state.vista)
}

async function initAdmin() {
  if (!sesion.token()) return
  const signedInUser = sesion.usuario()
  if (signedInUser?.rol === 'ESTUDIANTE') {
    location.replace('index.html')
    return
  }
  if (signedInUser?.rol && signedInUser.rol !== 'ADMINISTRADOR') {
    location.replace('login.html')
    return
  }
  try {
    const [perfil, periods, options] = await Promise.all([
      llamar('/admin/me'),
      llamar('/admin/periods'),
      query('/admin/options')
    ])
    state.perfil = perfil
    if (perfil.rol !== 'ADMINISTRADOR') {
      location.replace(perfil.rol === 'ESTUDIANTE' ? 'index.html' : 'login.html')
      return
    }
    state.periodos = periods.datos
    state.opciones = options
    state.periodoId = state.periodos.find((period) => period.estado === 'Abierto')?._id
      ?? state.periodos[0]?._id ?? ''
    fillPeriodSelect()
    $('#userName').textContent = `${perfil.nombres} ${perfil.apellidos}`
    $('#initials').textContent = `${perfil.nombres[0] ?? ''}${perfil.apellidos[0] ?? ''}`.toUpperCase()
    $('#today').textContent = new Date().toLocaleDateString('es-HN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    await loadView('inicio')
  } catch (error) {
    $('#viewContent').innerHTML = `${pageHead('No se pudo cargar el panel', 'Verifica que la API esté encendida y que tu cuenta tenga rol administrativo.')}${tableMessage(error.message, 'error-box')}`
  }
}

document.addEventListener('click', (event) => {
  handleClick(event).catch(showLoadError)
})
$('#editorForm').addEventListener('submit', submitEditor)
$('#closeEditor').addEventListener('click', closeEditor)
$('#periodFilter').addEventListener('change', () => changePeriod().catch(showLoadError))
$('#logout').addEventListener('click', () => {
  sesion.cerrar()
  location.href = 'login.html'
})
$('#menuToggle').addEventListener('click', () => {
  $('#sidebar').classList.toggle('open')
  $('#backdrop').classList.toggle('show')
})
$('#backdrop').addEventListener('click', () => {
  $('#sidebar').classList.remove('open')
  $('#backdrop').classList.remove('show')
})
initAdmin()
