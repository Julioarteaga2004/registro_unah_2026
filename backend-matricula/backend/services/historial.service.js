const Estudiante = require('../models/Estudiante')
const HistorialAcademico = require('../models/HistorialAcademico')
const Asignatura = require('../models/Asignatura')
const { ErrorHttp } = require('../utils/http')

const redondear = (n) => Math.round(n * 10) / 10

/* Índice = promedio de notas ponderado por créditos (UV), solo de asignaturas
   ya calificadas (Aprobada o Reprobada) y con créditos. */
function indice(filas) {
  const validas = filas.filter((f) => f.estado !== 'Cursando' && f.nota != null && f.asignatura.creditos > 0)
  const uv = validas.reduce((t, f) => t + f.asignatura.creditos, 0)
  if (!uv) return null
  return redondear(validas.reduce((t, f) => t + f.nota * f.asignatura.creditos, 0) / uv)
}

/* ---------- GET /academic-history ---------- */
async function historialAcademico(personaId) {
  const est = await Estudiante.findOne({ personaId }).lean()
  if (!est) throw new ErrorHttp(403, 'Tu cuenta no tiene perfil de estudiante')

  const filas = await HistorialAcademico
    .aggregate([
      { $match: { estudianteId: est._id } },
      { $lookup: {
          from: 'asignaturas', localField: 'asignaturaId', foreignField: '_id', as: 'asignatura',
          pipeline: [{ $project: { codigo: 1, nombre: 1, creditos: 1 } }]
      } },
      { $unwind: '$asignatura' },
      { $lookup: {
          from: 'periodos', localField: 'periodoId', foreignField: '_id', as: 'periodo',
          pipeline: [{ $project: { nombre: 1, fechaInicio: 1 } }]
      } },
      { $unwind: '$periodo' },
      { $sort: { 'periodo.fechaInicio': 1, 'asignatura.codigo': 1 } }
    ])

  // Agrupar por período (en orden cronológico)
  const grupos = new Map()
  for (const f of filas) {
    const k = f.periodo._id.toString()
    if (!grupos.has(k)) grupos.set(k, { periodo: { id: f.periodo._id, nombre: f.periodo.nombre }, filas: [] })
    grupos.get(k).filas.push(f)
  }
  const periodos = [...grupos.values()].map((g) => ({
    periodo: g.periodo,
    indice: indice(g.filas),
    creditosAprobados: g.filas.filter((f) => f.estado === 'Aprobada').reduce((t, f) => t + f.asignatura.creditos, 0),
    asignaturas: g.filas.map((f) => ({
      codigo: f.asignatura.codigo, nombre: f.asignatura.nombre, creditos: f.asignatura.creditos,
      nota: f.nota ?? null, estado: f.estado
    }))
  }))

  // Avance en el plan de la carrera
  const plan = await Asignatura
    .find({ carreraId: est.carreraId, estado: 'Activa' })
    .select('creditos')
    .lean()
  const aprobadas = new Set(filas.filter((f) => f.estado === 'Aprobada').map((f) => f.asignaturaId.toString()))
  const delPlanAprobadas = plan.filter((p) => aprobadas.has(p._id.toString()))

  // Último período con índice y su diferencia con el anterior
  const conIndice = periodos.filter((p) => p.indice != null)
  const ultimo = conIndice.at(-1)
  const anterior = conIndice.at(-2)

  return {
    resumen: {
      indiceGlobal: indice(filas),
      creditosAprobados: delPlanAprobadas.reduce((t, p) => t + p.creditos, 0),
      creditosPlan: plan.reduce((t, p) => t + p.creditos, 0),
      asignaturasAprobadas: delPlanAprobadas.length,
      asignaturasPlan: plan.length,
      porcentajeAvance: plan.length ? redondear((delPlanAprobadas.length / plan.length) * 100) : 0,
      ultimoPeriodo: ultimo ? { nombre: ultimo.periodo.nombre, indice: ultimo.indice } : null,
      variacion: ultimo && anterior ? redondear(ultimo.indice - anterior.indice) : null
    },
    periodos
  }
}

module.exports = { historialAcademico }
