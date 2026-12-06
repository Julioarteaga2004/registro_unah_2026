const Seccion = require('../models/Seccion')
const Asignatura = require('../models/Asignatura')
const Aula = require('../models/Aula')
const Docente = require('../models/Docente')
const { ErrorHttp, aObjectId, texto, numero, validarHorarios, chocan } = require('../utils/http')
const { lookupAsignatura, lookupAula, lookupDocente } = require('../utils/pipelines')
const { resolverPeriodo } = require('./periodo.service')
const { promoverListaEspera } = require('./matricula.service')

/* Sección + asignatura + docente + aula, con cupos disponibles calculados */
const pipelineSecciones = (filtro) => [
  { $match: filtro },
  ...lookupAsignatura('asignaturaId'),
  ...lookupDocente('docenteId'),
  ...lookupAula('aulaId'),
  { $addFields: { cuposDisponibles: { $subtract: ['$cupoMaximo', '$cuposOcupados'] } } },
  { $lookup: {                       // cuántos estudiantes esperan cupo en esta sección
      from: 'lista_espera', localField: '_id', foreignField: 'seccionId', as: '_esp',
      pipeline: [{ $match: { estado: 'En espera' } }, { $count: 'n' }]
  } },
  { $addFields: { enEspera: { $ifNull: [{ $first: '$_esp.n' }, 0] } } },
  { $project: { asignaturaId: 0, docenteId: 0, aulaId: 0, _esp: 0 } },
  { $sort: { 'asignatura.codigo': 1, codigoSeccion: 1 } }
]

/* ---------- GET /sections ---------- */
/* Filtros: periodoId (por defecto el abierto), asignaturaId, disponibles=true */
async function listarSecciones(q) {
  const periodo = await resolverPeriodo(q.periodoId)
  const filtro = { periodoId: periodo._id, estado: 'Activa' }
  if (q.asignaturaId) filtro.asignaturaId = aObjectId(q.asignaturaId, 'asignaturaId')
  if (q.disponibles === 'true') filtro.$expr = { $lt: ['$cuposOcupados', '$cupoMaximo'] }

  const secciones = await Seccion.aggregate(pipelineSecciones(filtro))
  return {
    periodo: { id: periodo._id, nombre: periodo.nombre, estado: periodo.estado },
    total: secciones.length,
    datos: secciones
  }
}

/* ---------- Reglas de administración ---------- */

/* Una aula o un docente no pueden tener dos secciones solapadas en el mismo período */
async function verificarChoques({ periodoId, aulaId, docenteId, horarios, excluirId }) {
  const or = []
  if (aulaId) or.push({ aulaId })
  if (docenteId) or.push({ docenteId })
  if (!or.length) return

  const filtro = { periodoId, estado: 'Activa', $or: or }
  if (excluirId) filtro._id = { $ne: excluirId }

  const otras = await Seccion.find(filtro).lean()
  for (const o of otras) {
    if (!chocan(horarios, o.horarios)) continue
    const esAula = aulaId && o.aulaId && o.aulaId.equals(aulaId)
    throw new ErrorHttp(409, `${esAula ? 'El aula' : 'El docente'} ya tiene otra sección en ese horario`)
  }
}

async function validarAula(aulaId, cupoMaximo) {
  const aula = await Aula.findOne({ _id: aulaId }).lean()
  if (!aula) throw new ErrorHttp(400, 'El aula no existe')
  if (cupoMaximo > aula.capacidad)
    throw new ErrorHttp(400, `El cupo (${cupoMaximo}) supera la capacidad del aula ${aula.codigo} (${aula.capacidad})`)
}

async function validarDocente(docenteId) {
  if (!(await Docente.findOne({ _id: docenteId }).select('_id').lean()))
    throw new ErrorHttp(400, 'El docente no existe')
}

const idOpcional = (valor, campo) =>
  valor === undefined || valor === null ? null : aObjectId(valor, campo)

/* ---------- POST /admin/sections ---------- */
async function crearSeccion(b) {
  const asignaturaId = aObjectId(b.asignaturaId, 'asignaturaId')
  const asignatura = await Asignatura.findOne({ _id: asignaturaId }).lean()
  if (!asignatura) throw new ErrorHttp(400, 'La asignatura no existe')
  if (asignatura.estado !== 'Activa') throw new ErrorHttp(409, 'La asignatura está inactiva')

  const periodo = await resolverPeriodo(b.periodoId)
  if (periodo.estado === 'Cerrado') throw new ErrorHttp(409, 'El período está cerrado')

  const cupoMaximo = numero(b.cupoMaximo, 'cupoMaximo', { min: 1 })
  const horarios = validarHorarios(b.horarios)
  const docenteId = idOpcional(b.docenteId, 'docenteId')
  const aulaId = idOpcional(b.aulaId, 'aulaId')
  if (docenteId) await validarDocente(docenteId)
  if (aulaId) await validarAula(aulaId, cupoMaximo)
  await verificarChoques({ periodoId: periodo._id, aulaId, docenteId, horarios })

  const doc = {
    asignaturaId,
    periodoId: periodo._id,
    codigoSeccion: texto(b.codigoSeccion, 'codigoSeccion', { max: 10 }).toUpperCase(),
    docenteId,
    aulaId,
    cupoMaximo,
    cuposOcupados: 0,
    horarios,
    estado: 'Activa'
  }
  try {
    const creada = await Seccion.create(doc)
    return creada.toObject()
  } catch (e) {
    if (e.code === 11000)
      throw new ErrorHttp(409, `Ya existe la sección ${doc.codigoSeccion} de esa asignatura en el período`)
    throw e
  }
}

/* ---------- PUT /admin/sections/:id ---------- */
async function actualizarSeccion(idCrudo, b) {
  const id = aObjectId(idCrudo)
  const actual = await Seccion.findOne({ _id: id }).lean()
  if (!actual) throw new ErrorHttp(404, 'La sección no existe')

  const cambios = {}
  if (b.codigoSeccion !== undefined)
    cambios.codigoSeccion = texto(b.codigoSeccion, 'codigoSeccion', { max: 10 }).toUpperCase()
  if (b.cupoMaximo !== undefined) {
    cambios.cupoMaximo = numero(b.cupoMaximo, 'cupoMaximo', { min: 1 })
    if (cambios.cupoMaximo < actual.cuposOcupados)
      throw new ErrorHttp(409, `El cupo no puede ser menor a los ${actual.cuposOcupados} estudiantes matriculados`)
  }
  if (b.docenteId !== undefined) cambios.docenteId = idOpcional(b.docenteId, 'docenteId')
  if (b.aulaId !== undefined) cambios.aulaId = idOpcional(b.aulaId, 'aulaId')
  if (b.horarios !== undefined) {
    if (actual.cuposOcupados > 0)
      throw new ErrorHttp(409, 'No se puede cambiar el horario: ya hay estudiantes matriculados')
    cambios.horarios = validarHorarios(b.horarios)
  }
  if (b.estado !== undefined) {
    if (!['Activa', 'Inactiva'].includes(b.estado)) throw new ErrorHttp(400, 'estado debe ser Activa o Inactiva')
    if (b.estado === 'Inactiva' && actual.cuposOcupados > 0)
      throw new ErrorHttp(409, 'No se puede desactivar: ya hay estudiantes matriculados')
    cambios.estado = b.estado
  }
  if (!Object.keys(cambios).length) throw new ErrorHttp(400, 'No enviaste ningún campo para actualizar')

  const final = { ...actual, ...cambios }
  if (cambios.docenteId) await validarDocente(cambios.docenteId)
  if (final.aulaId && (cambios.aulaId || cambios.cupoMaximo)) await validarAula(final.aulaId, final.cupoMaximo)
  if (final.estado === 'Activa' && (cambios.docenteId || cambios.aulaId || cambios.horarios || cambios.estado)) {
    await verificarChoques({
      periodoId: actual.periodoId, aulaId: final.aulaId, docenteId: final.docenteId,
      horarios: final.horarios, excluirId: id
    })
  }

  try {
    const actualizada = await Seccion.findOneAndUpdate({ _id: id }, { $set: cambios }, { new: true, runValidators: true }).lean()
    // Más cupos (o sección reactivada): quienes esperan pasan a matricularse
    if ((cambios.cupoMaximo > actual.cupoMaximo) || (cambios.estado === 'Activa' && actual.estado !== 'Activa'))
      await promoverListaEspera(id)
    return actualizada
  } catch (e) {
    if (e.code === 11000) throw new ErrorHttp(409, 'Ya existe una sección con ese código en la asignatura y período')
    throw e
  }
}

/* ---------- GET /admin/reports/sections ---------- */
/* Ocupación por sección. Filtros: periodoId, asignaturaId, soloLlenas=true */
async function reporteSecciones(q) {
  const periodo = await resolverPeriodo(q.periodoId)
  const filtro = { periodoId: periodo._id }
  if (q.asignaturaId) filtro.asignaturaId = aObjectId(q.asignaturaId, 'asignaturaId')
  if (q.soloLlenas === 'true') filtro.$expr = { $gte: ['$cuposOcupados', '$cupoMaximo'] }

  const secciones = await Seccion
    .aggregate([
      ...pipelineSecciones(filtro).slice(0, -1),            // sin el $sort final
      { $addFields: { porcentajeOcupacion: { $round: [{ $multiply: [{ $divide: ['$cuposOcupados', '$cupoMaximo'] }, 100] }, 1] } } },
      { $sort: { porcentajeOcupacion: -1, 'asignatura.codigo': 1, codigoSeccion: 1 } }
    ])

  const totalCupos = secciones.reduce((t, s) => t + s.cupoMaximo, 0)
  const totalOcupados = secciones.reduce((t, s) => t + s.cuposOcupados, 0)
  return {
    periodo: { id: periodo._id, nombre: periodo.nombre },
    resumen: {
      totalSecciones: secciones.length,
      seccionesLlenas: secciones.filter((s) => s.cuposOcupados >= s.cupoMaximo).length,
      totalCupos,
      totalOcupados,
      totalEnEspera: secciones.reduce((t, s) => t + s.enEspera, 0),
      ocupacionGlobal: totalCupos ? Math.round((totalOcupados / totalCupos) * 1000) / 10 : 0
    },
    datos: secciones
  }
}

module.exports = { listarSecciones, crearSeccion, actualizarSeccion, reporteSecciones }
