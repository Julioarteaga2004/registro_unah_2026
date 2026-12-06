const Estudiante = require('../models/Estudiante')
const Persona = require('../models/Persona')
const Carrera = require('../models/Carrera')
const Periodo = require('../models/Periodo')
const Asignatura = require('../models/Asignatura')
const Seccion = require('../models/Seccion')
const HistorialAcademico = require('../models/HistorialAcademico')
const SeleccionProvisional = require('../models/SeleccionProvisional')
const Matricula = require('../models/Matricula')
const DetalleMatricula = require('../models/DetalleMatricula')
const MovimientoMatricula = require('../models/MovimientoMatricula')
const ListaEspera = require('../models/ListaEspera')
const { ErrorHttp, aObjectId, texto, chocan } = require('../utils/http')
const { lookupAsignatura, lookupAula, lookupDocente } = require('../utils/pipelines')
const { periodoAbierto, resolverPeriodo } = require('./periodo.service')


const CODIGO_PRACTICA = 'ISC-PPS'

async function estudianteDe(personaId) {
  const est = await Estudiante.findOne({ personaId }).lean()
  if (!est) throw new ErrorHttp(403, 'Tu cuenta no tiene perfil de estudiante')
  return est
}


const detallesDe = (matriculaId) =>
  DetalleMatricula
    .aggregate([
      { $match: { matriculaId } },
      { $lookup: { from: 'secciones', localField: 'seccionId', foreignField: '_id', as: 'seccion' } },
      { $unwind: '$seccion' },
      ...lookupAsignatura('seccion.asignaturaId'),
      ...lookupAula('seccion.aulaId'),
      ...lookupDocente('seccion.docenteId'),
      { $project: {
          seccionId: 1, estado: 1, fechaInscripcion: 1, fechaRetiro: 1,
          codigoSeccion: '$seccion.codigoSeccion', horarios: '$seccion.horarios',
          asignatura: 1, aula: 1, docente: 1
      } },
      { $sort: { 'asignatura.codigo': 1 } }
    ])

/* El total de créditos no se guarda: se calcula con las secciones activas */
async function armarMatricula(m) {
  const detalle = await detallesDe(m._id)
  const activas = detalle.filter((d) => d.estado === 'Activa')
  return {
    id: m._id,
    codigoMatricula: m.codigoMatricula,
    estado: m.estado,
    fechaConfirmacion: m.fechaConfirmacion,
    totalAsignaturas: activas.length,
    totalCreditos: activas.reduce((t, d) => t + d.asignatura.creditos, 0),
    detalle
  }
}

/* ---------- GET /enrollments/me ---------- */
async function miMatricula(personaId, q) {
  const est = await estudianteDe(personaId)
  const periodo = await resolverPeriodo(q.periodoId)
  const m = await Matricula.findOne({ estudianteId: est._id, periodoId: periodo._id }).lean()
  return {
    periodo: {
      id: periodo._id, nombre: periodo.nombre, estado: periodo.estado, maxCreditos: periodo.maxCreditos,
      inicioMatricula: periodo.inicioMatricula, finMatricula: periodo.finMatricula,
      fechaLimiteRetiro: periodo.fechaLimiteRetiro
    },
    matricula: m ? await armarMatricula(m) : null
  }
}

/* =====================================================================
   NÚCLEO: validar e inscribir (lo usan confirmar matrícula y la lista de espera)
   ===================================================================== */

/* El período debe estar abierto y dentro de las fechas de matrícula */
async function exigirMatriculaAbierta() {
  const periodo = await periodoAbierto()
  if (!periodo) throw new ErrorHttp(409, 'No hay un período con matrícula abierta')
  const ahora = new Date()
  if (ahora < periodo.inicioMatricula || ahora > periodo.finMatricula)
    throw new ErrorHttp(409, 'Estás fuera de las fechas de matrícula del período')
  return periodo
}

/* Todas las reglas EXCEPTO el cupo: período, carrera, una sección por asignatura,
   historial, prerrequisitos, práctica, créditos máximos y choques de horario. */
async function validarInscripcion(est, periodo, nuevas) {
  const existente = await Matricula.findOne({ estudianteId: est._id, periodoId: periodo._id }).lean()
  const previos = existente ? await DetalleMatricula.find({ matriculaId: existente._id }).lean() : []
  const previoPorSeccion = new Map(previos.map((d) => [d.seccionId.toString(), d]))
  const idsActivas = previos.filter((d) => d.estado === 'Activa').map((d) => d.seccionId)
  const activas = idsActivas.length ? await Seccion.find({ _id: { $in: idsActivas } }).lean() : []

  const asignaturas = await Asignatura
    .find({ _id: { $in: [...nuevas, ...activas].map((s) => s.asignaturaId) } })
    .lean()
  const asig = new Map(asignaturas.map((a) => [a._id.toString(), a]))
  const de = (s) => asig.get(s.asignaturaId.toString())
  const nombre = (s) => `${de(s).codigo}-${s.codigoSeccion}`

  // Cada sección: del período abierto, activa y de la carrera del estudiante
  for (const s of nuevas) {
    const a = de(s)
    if (!s.periodoId.equals(periodo._id))
      throw new ErrorHttp(409, `La sección ${nombre(s)} no pertenece al período abierto`)
    if (s.estado !== 'Activa' || a.estado !== 'Activa')
      throw new ErrorHttp(409, `La sección ${nombre(s)} no está disponible`)
    if (a.carreraId && !a.carreraId.equals(est.carreraId))
      throw new ErrorHttp(403, `${a.codigo} no pertenece a tu carrera`)
  }

  // Una sola sección por asignatura
  const yaInscritas = new Set(activas.map((s) => s.asignaturaId.toString()))
  const vistas = new Set()
  for (const s of nuevas) {
    const k = s.asignaturaId.toString()
    if (yaInscritas.has(k) || vistas.has(k))
      throw new ErrorHttp(409, `${de(s).codigo} ya está en tu matrícula o repetida en la solicitud`)
    vistas.add(k)
  }

  // Historial: no repetir aprobadas, prerrequisitos y requisito de la práctica
  const historial = await HistorialAcademico
    .find({ estudianteId: est._id, estado: 'Aprobada' })
    .select('asignaturaId')
    .lean()
  const aprobadas = new Set(historial.map((h) => h.asignaturaId.toString()))

  for (const s of nuevas) {
    const a = de(s)
    if (aprobadas.has(a._id.toString())) throw new ErrorHttp(409, `Ya aprobaste ${a.codigo}`)

    const faltan = a.prerrequisitos.filter((p) => !aprobadas.has(p.toString()))
    if (faltan.length) {
      const reqs = await Asignatura.find({ _id: { $in: faltan } }).select('codigo').lean()
      throw new ErrorHttp(409, `Para cursar ${a.codigo} debes aprobar antes: ${reqs.map((r) => r.codigo).join(', ')}`)
    }

    if (a.codigo === CODIGO_PRACTICA) {
      const plan = await Asignatura
        .find({ carreraId: est.carreraId, estado: 'Activa', creditos: { $gt: 0 } })
        .select('_id')
        .lean()
      const pendientes = plan.filter((p) => !aprobadas.has(p._id.toString())).length
      if (pendientes)
        throw new ErrorHttp(409, `La práctica profesional requiere completar el plan de estudios (te faltan ${pendientes} asignaturas)`)
    }
  }

  // Máximo de créditos del período
  const total = [...activas, ...nuevas].reduce((t, s) => t + de(s).creditos, 0)
  if (total > periodo.maxCreditos)
    throw new ErrorHttp(409, `Superas el máximo de ${periodo.maxCreditos} créditos del período (serían ${total})`)

  // Choques de horario (entre las nuevas y contra las que ya tiene)
  for (const s of nuevas) {
    for (const o of [...activas, ...nuevas]) {
      if (o._id.equals(s._id)) continue
      if (chocan(s.horarios, o.horarios))
        throw new ErrorHttp(409, `Choque de horario entre ${nombre(s)} y ${nombre(o)}`)
    }
  }

  return { existente, previoPorSeccion, nombre }
}

/* MAT-2027I-000001 (consecutivo por período) */
async function siguienteCodigo(periodo) {
  const prefijo = `MAT-${periodo.nombre.replace('-', '')}-`
  const ultima = await Matricula
    .findOne({ codigoMatricula: { $regex: `^${prefijo}` } })
    .sort({ codigoMatricula: -1 })
    .lean()
  const n = ultima ? parseInt(ultima.codigoMatricula.slice(prefijo.length), 10) + 1 : 1
  return prefijo + String(n).padStart(6, '0')
}

async function crearMatricula(est, periodo, ahora) {
  for (let i = 0; i < 5; i++) {
    const datos = {
      codigoMatricula: await siguienteCodigo(periodo),
      estudianteId: est._id,
      periodoId: periodo._id,
      estado: 'Confirmada',
      fechaConfirmacion: ahora
    }
    try {
      const creada = await Matricula.create(datos)
      return creada.toObject()
    } catch (e) {
      if (e.code !== 11000) throw e
      if (e.keyPattern?.codigoMatricula) continue     
      throw new ErrorHttp(409, 'Ya hay una matrícula en proceso para este período, intenta de nuevo')
    }
  }
  throw new ErrorHttp(500, 'No se pudo generar el código de matrícula')
}


async function inscribir(est, periodo, personaId, nuevas, { existente, previoPorSeccion, nombre }, motivoMov) {
  const ahora = new Date()
  const deshacer = []
  try {
    let matricula = existente
    if (!existente) {
      matricula = await crearMatricula(est, periodo, ahora)
      deshacer.push(() => Matricula.deleteOne({ _id: matricula._id }))
    } else if (existente.estado !== 'Confirmada') {
      await Matricula.updateOne(
        { _id: existente._id }, { $set: { estado: 'Confirmada', fechaConfirmacion: ahora } })
      deshacer.push(() => Matricula.updateOne(
        { _id: existente._id }, { $set: { estado: existente.estado, fechaConfirmacion: existente.fechaConfirmacion } }))
    }

    for (const s of nuevas) {
      // Reserva ATÓMICA del cupo: solo uno gana el último lugar
      const r = await Seccion.updateOne(
        { _id: s._id, estado: 'Activa', $expr: { $lt: ['$cuposOcupados', '$cupoMaximo'] } },
        { $inc: { cuposOcupados: 1 } }
      )
      if (r.modifiedCount === 0)
        throw new ErrorHttp(409,
          `La sección ${nombre(s)} no tiene cupos disponibles. Puedes unirte a la lista de espera.`,
          { codigo: 'SIN_CUPO', seccionId: s._id })
      deshacer.push(() => Seccion.updateOne({ _id: s._id }, { $inc: { cuposOcupados: -1 } }))

      const previo = previoPorSeccion.get(s._id.toString())   // retirada antes: se reactiva
      if (previo) {
        await DetalleMatricula.updateOne(
          { _id: previo._id },
          { $set: { estado: 'Activa', fechaInscripcion: ahora }, $unset: { fechaRetiro: '' } })
        deshacer.push(() => DetalleMatricula.updateOne(
          { _id: previo._id },
          { $set: { estado: 'Retirada', fechaInscripcion: previo.fechaInscripcion, fechaRetiro: previo.fechaRetiro } }))
      } else {
        const ins = await DetalleMatricula.create({
          matriculaId: matricula._id, seccionId: s._id, estado: 'Activa', fechaInscripcion: ahora })
        deshacer.push(() => DetalleMatricula.deleteOne({ _id: ins._id }))
      }
    }

    const mov = await MovimientoMatricula.insertMany(nuevas.map((s) => ({
      matriculaId: matricula._id, seccionId: s._id, accion: 'MATRICULA',
      motivo: motivoMov ?? (existente ? 'Sección agregada a la matrícula' : 'Matrícula confirmada'),
      fecha: ahora, realizadoPor: personaId
    })))
    deshacer.push(() => MovimientoMatricula.deleteMany({ _id: { $in: mov.map((m) => m._id) } }))

    return matricula._id
  } catch (err) {
    for (const paso of deshacer.reverse()) {
      try { await paso() } catch (e) { console.error('No se pudo revertir un paso de la matrícula:', e.message) }
    }
    throw err
  }
}

/* ---------- POST /enrollments ---------- */
/* Body: { seccionIds: [...] }. Si no viene, usa la selección provisional del estudiante.
   Si ya existe matrícula en el período, las secciones se agregan a ella. */
async function confirmarMatricula(personaId, body) {
  const est = await estudianteDe(personaId)
  const periodo = await exigirMatriculaAbierta()

  if (body.seccionIds !== undefined && !Array.isArray(body.seccionIds))
    throw new ErrorHttp(400, 'seccionIds debe ser un arreglo')
  let ids
  if (body.seccionIds?.length) {
    ids = body.seccionIds.map((x) => aObjectId(x, 'seccionIds'))
  } else {
    const prov = await SeleccionProvisional.find({ estudianteId: est._id }).lean()
    ids = prov.map((p) => p.seccionId)
  }
  ids = [...new Map(ids.map((i) => [i.toString(), i])).values()]
  if (!ids.length)
    throw new ErrorHttp(400, 'Indica seccionIds o agrega secciones a tu selección provisional')

  const nuevas = await Seccion.find({ _id: { $in: ids } }).lean()
  if (nuevas.length !== ids.length) throw new ErrorHttp(404, 'Alguna de las secciones no existe')

  const ctx = await validarInscripcion(est, periodo, nuevas)
  const matriculaId = await inscribir(est, periodo, personaId, nuevas, ctx)

  // La selección provisional y la espera de esas secciones ya cumplieron su función
  await SeleccionProvisional.deleteMany({ estudianteId: est._id, seccionId: { $in: ids } })
  await ListaEspera.updateMany(
    { estudianteId: est._id, seccionId: { $in: ids }, estado: 'En espera' },
    { $set: { estado: 'Matriculado', fechaResolucion: new Date(), motivo: 'Se matriculó directamente' } })

  return armarMatricula(await Matricula.findOne({ _id: matriculaId }).lean())
}

/* =====================================================================
   LISTA DE ESPERA
   ===================================================================== */

/* Posición (1 = primero) y total de personas esperando en esa sección */
async function posicionEn(e) {
  const [posicion, total] = await Promise.all([
    ListaEspera.countDocuments({
      seccionId: e.seccionId, estado: 'En espera',
      $or: [{ fechaSolicitud: { $lt: e.fechaSolicitud } }, { fechaSolicitud: e.fechaSolicitud, _id: { $lte: e._id } }]
    }),
    ListaEspera.countDocuments({ seccionId: e.seccionId, estado: 'En espera' })
  ])
  return { posicion, enEspera: total }
}

/* ---------- POST /enrollments/waitlist ---------- Body: { seccionId } */
async function unirseListaEspera(personaId, body) {
  const est = await estudianteDe(personaId)
  const periodo = await exigirMatriculaAbierta()

  const s = await Seccion.findOne({ _id: aObjectId(body.seccionId, 'seccionId') }).lean()
  if (!s) throw new ErrorHttp(404, 'La sección no existe')
  if (s.cuposOcupados < s.cupoMaximo)
    throw new ErrorHttp(409, 'Esa sección todavía tiene cupos: matricúlate directamente', { codigo: 'HAY_CUPO' })

  // Debe cumplir las mismas reglas que una matrícula normal (prerrequisitos, horario, créditos...)
  await validarInscripcion(est, periodo, [s])

  // Una sola espera por asignatura
  const espera = await ListaEspera.find({ estudianteId: est._id, estado: 'En espera' }).lean()
  if (espera.length) {
    const otras = await Seccion
      .find({ _id: { $in: espera.map((e) => e.seccionId) } }).select('asignaturaId').lean()
    if (otras.some((o) => o.asignaturaId.equals(s.asignaturaId)))
      throw new ErrorHttp(409, 'Ya estás en la lista de espera de esa asignatura')
  }

  let doc
  try {
    doc = await ListaEspera.create({ seccionId: s._id, estudianteId: est._id, estado: 'En espera', fechaSolicitud: new Date() })
  } catch (e) {
    if (e.code === 11000) throw new ErrorHttp(409, 'Ya estás en la lista de espera de esa sección')
    throw e
  }

  // Si justo se liberó un cupo mientras tanto, la cola avanza y puede tocarte de inmediato
  await promoverSeguro(s._id)
  const actual = await ListaEspera.findOne({ _id: doc._id }).lean()
  if (actual.estado === 'Matriculado')
    return { matriculado: true, mensaje: 'Se liberó un cupo y quedaste matriculado en la sección' }
  return { matriculado: false, id: doc._id, ...(await posicionEn(actual)) }
}

/* ---------- GET /enrollments/waitlist/me ---------- */
async function miListaEspera(personaId) {
  const est = await estudianteDe(personaId)
  const filas = await ListaEspera
    .aggregate([
      { $match: { estudianteId: est._id, estado: { $in: ['En espera', 'Matriculado', 'Cancelada'] } } },
      { $sort: { fechaSolicitud: -1 } },
      { $limit: 30 },
      { $lookup: { from: 'secciones', localField: 'seccionId', foreignField: '_id', as: 'seccion' } },
      { $unwind: '$seccion' },
      ...lookupAsignatura('seccion.asignaturaId'),
      { $project: {
          seccionId: 1, estado: 1, fechaSolicitud: 1, fechaResolucion: 1, motivo: 1,
          codigoSeccion: '$seccion.codigoSeccion', horarios: '$seccion.horarios', asignatura: 1
      } }
    ])

  const enEspera = await Promise.all(
    filas.filter((f) => f.estado === 'En espera').map(async (f) => ({ ...f, ...(await posicionEn(f)) })))
  const resueltas = filas.filter((f) => f.estado !== 'En espera').slice(0, 10)
  return { enEspera, resueltas }
}

/* ---------- DELETE /enrollments/waitlist/:id ---------- */
async function cancelarEspera(personaId, idCrudo) {
  const est = await estudianteDe(personaId)
  const r = await ListaEspera.findOneAndUpdate(
    { _id: aObjectId(idCrudo), estudianteId: est._id, estado: 'En espera' },
    { $set: { estado: 'Cancelada', fechaResolucion: new Date(), motivo: 'Cancelada por el estudiante' } },
    { new: true }
  ).lean()
  if (!r) throw new ErrorHttp(404, 'No tienes esa solicitud en espera')
}

/* Cuando se libera un cupo, matricula en orden de llegada a quienes esperan.
   A cada candidato se le revalidan todas las reglas: si ya no cumple (por ejemplo ahora
   tiene choque de horario) sale de la lista y se pasa al siguiente. */
async function promoverListaEspera(seccionId) {
  const periodo = await periodoAbierto()
  if (!periodo) return []
  const promovidos = []

  for (;;) {
    const s = await Seccion.findOne({ _id: seccionId }).lean()
    if (!s || s.estado !== 'Activa' || !s.periodoId.equals(periodo._id) || s.cuposOcupados >= s.cupoMaximo) break

    // Se "reclama" el primero de la cola de forma atómica para que dos procesos no lo repitan
    const sig = await ListaEspera.findOneAndUpdate(
      { seccionId, estado: 'En espera' },
      { $set: { estado: 'Procesando' } },
      { sort: { fechaSolicitud: 1, _id: 1 }, new: true }
    ).lean()
    if (!sig) break

    const cerrar = (estado, motivo) => ListaEspera.updateOne(
      { _id: sig._id },
      { $set: { estado, fechaResolucion: new Date(), motivo: motivo.slice(0, 250) } })
    const devolver = () => ListaEspera.updateOne({ _id: sig._id }, { $set: { estado: 'En espera' } })
      .catch(() => {})

    try {
      const est = await Estudiante.findOne({ _id: sig.estudianteId }).lean()
      const ctx = await validarInscripcion(est, periodo, [s])
      await inscribir(est, periodo, est.personaId, [s], ctx, 'Matriculado desde la lista de espera')
      await cerrar('Matriculado', 'Cupo asignado automáticamente')
      promovidos.push(sig.estudianteId)
    } catch (err) {
      if (!(err instanceof ErrorHttp)) { await devolver(); throw err }
      if (err.extra?.codigo === 'SIN_CUPO') { await devolver(); break }   // otro se quedó con el cupo
      await cerrar('Cancelada', `Ya no cumple los requisitos: ${err.message}`)
    }
  }
  return promovidos
}

/* La promoción nunca debe hacer fallar la operación que liberó el cupo */
async function promoverSeguro(seccionId) {
  try { return await promoverListaEspera(seccionId) }
  catch (e) { console.error('Error al promover la lista de espera:', e.message); return [] }
}

/* ---------- POST /enrollments/:id/withdraw ---------- */
/* Body: { seccionId | asignaturaId, motivo? } */
async function retirarSeccion(personaId, matriculaIdCrudo, body) {
  const est = await estudianteDe(personaId)
  const matriculaId = aObjectId(matriculaIdCrudo)

  // Se busca con estudianteId: nadie puede retirar secciones de otra matrícula
  const matricula = await Matricula.findOne({ _id: matriculaId, estudianteId: est._id }).lean()
  if (!matricula) throw new ErrorHttp(404, 'La matrícula no existe')
  if (matricula.estado !== 'Confirmada') throw new ErrorHttp(409, 'La matrícula está cancelada')

  const periodo = await Periodo.findOne({ _id: matricula.periodoId }).lean()
  if (periodo.estado === 'Cerrado' || new Date() > periodo.fechaLimiteRetiro)
    throw new ErrorHttp(409, 'Ya venció la fecha límite de retiro del período')

  const motivo = texto(body.motivo, 'motivo', { max: 250, requerido: false })

  let filtroDetalle
  if (body.seccionId) {
    filtroDetalle = { matriculaId, seccionId: aObjectId(body.seccionId, 'seccionId'), estado: 'Activa' }
  } else if (body.asignaturaId) {
    const secciones = await Seccion
      .find({ asignaturaId: aObjectId(body.asignaturaId, 'asignaturaId'), periodoId: periodo._id })
      .select('_id')
      .lean()
    filtroDetalle = { matriculaId, seccionId: { $in: secciones.map((s) => s._id) }, estado: 'Activa' }
  } else {
    throw new ErrorHttp(400, 'Indica seccionId o asignaturaId')
  }

  const detalle = await DetalleMatricula.findOne(filtroDetalle).lean()
  if (!detalle) throw new ErrorHttp(404, 'No tienes esa sección activa en tu matrícula')

  const ahora = new Date()
  const r = await DetalleMatricula.updateOne(
    { _id: detalle._id, estado: 'Activa' },
    { $set: { estado: 'Retirada', fechaRetiro: ahora } }
  )
  if (r.modifiedCount === 0) throw new ErrorHttp(409, 'Esa sección ya fue retirada')

  await Seccion.updateOne(
    { _id: detalle.seccionId, cuposOcupados: { $gt: 0 } }, { $inc: { cuposOcupados: -1 } })

  await MovimientoMatricula.create({
    matriculaId, seccionId: detalle.seccionId, accion: 'RETIRO', fecha: ahora, realizadoPor: personaId,
    motivo: motivo ?? 'Retiro solicitado por el estudiante' })

  // Si no queda ninguna sección activa, la matrícula se cancela
  if ((await DetalleMatricula.countDocuments({ matriculaId, estado: 'Activa' })) === 0) {
    await Matricula.updateOne({ _id: matriculaId }, { $set: { estado: 'Cancelada' } })
    await MovimientoMatricula.create({
      matriculaId, seccionId: null, accion: 'CANCELACION', fecha: ahora, realizadoPor: personaId,
      motivo: 'Se retiraron todas las secciones' })
  }

  // El cupo liberado pasa al primero de la lista de espera
  await promoverSeguro(detalle.seccionId)

  return armarMatricula(await Matricula.findOne({ _id: matriculaId }).lean())
}

/* ---------- GET /enrollments/:id/receipt ---------- */
async function comprobante(personaId, matriculaIdCrudo) {
  const est = await estudianteDe(personaId)
  const matricula = await Matricula.findOne({ _id: aObjectId(matriculaIdCrudo), estudianteId: est._id }).lean()
  if (!matricula) throw new ErrorHttp(404, 'La matrícula no existe')

  const [persona, carrera, periodo, completa] = await Promise.all([
    Persona.findOne({ _id: personaId }).lean(),
    Carrera.findOne({ _id: est.carreraId }).lean(),
    Periodo.findOne({ _id: matricula.periodoId }).lean(),
    armarMatricula(matricula)
  ])

  return {
    codigoMatricula: completa.codigoMatricula,
    estado: completa.estado,
    fechaConfirmacion: completa.fechaConfirmacion,
    fechaEmision: new Date(),
    estudiante: {
      numeroCuenta: est.numeroCuenta,
      nombre: `${persona.nombres} ${persona.apellidos}`,
      correo: persona.correo,
      carrera: carrera ? { codigo: carrera.codigo, nombre: carrera.nombre } : null
    },
    periodo: { nombre: periodo.nombre, fechaInicio: periodo.fechaInicio, fechaFin: periodo.fechaFin },
    asignaturas: completa.detalle
      .filter((d) => d.estado === 'Activa')
      .map((d) => ({
        codigo: d.asignatura.codigo,
        nombre: d.asignatura.nombre,
        creditos: d.asignatura.creditos,
        seccion: d.codigoSeccion,
        docente: d.docente?.nombre ?? null,
        aula: d.aula ? `${d.aula.edificio} ${d.aula.codigo}` : null,
        horarios: d.horarios
      })),
    totalAsignaturas: completa.totalAsignaturas,
    totalCreditos: completa.totalCreditos
  }
}

module.exports = {
  miMatricula, confirmarMatricula, retirarSeccion, comprobante,
  unirseListaEspera, miListaEspera, cancelarEspera, promoverListaEspera: promoverSeguro
}
