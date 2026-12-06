const Administrador = require('../models/Administrador')
const Asignatura = require('../models/Asignatura')
const Aula = require('../models/Aula')
const Carrera = require('../models/Carrera')
const DetalleMatricula = require('../models/DetalleMatricula')
const Docente = require('../models/Docente')
const Estudiante = require('../models/Estudiante')
const Matricula = require('../models/Matricula')
const Persona = require('../models/Persona')
const Periodo = require('../models/Periodo')
const { ErrorHttp, aObjectId, numero, paginar, texto } = require('../utils/http')
const { resolverPeriodo } = require('./periodo.service')

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

async function perfilAdministrador(personaId) {
  const [persona, administrador] = await Promise.all([
    Persona.findById(personaId).select('rol nombres apellidos correo').lean(),
    Administrador.findOne({ personaId }).select('cargo').lean()
  ])
  return { persona, administrador }
}

async function listarPeriodos() {
  return Periodo.find({}).sort({ fechaInicio: -1 }).lean()
}

async function crearPeriodo(body) {
  const fechaInicio = new Date(body.fechaInicio)
  const fechaFin = new Date(body.fechaFin)
  const inicioMatricula = new Date(body.inicioMatricula)
  const finMatricula = new Date(body.finMatricula)
  const fechaLimiteRetiro = new Date(body.fechaLimiteRetiro)
  if ([fechaInicio, fechaFin, inicioMatricula, finMatricula, fechaLimiteRetiro].some((d) => Number.isNaN(d.getTime())))
    throw new ErrorHttp(400, 'Todas las fechas del período son obligatorias y deben ser válidas')
  if (fechaFin < fechaInicio || finMatricula < inicioMatricula || fechaLimiteRetiro < inicioMatricula)
    throw new ErrorHttp(400, 'Revisa el orden de las fechas del período y de matrícula')

  const doc = {
    nombre: texto(body.nombre, 'nombre', { max: 20 }),
    fechaInicio, fechaFin, inicioMatricula, finMatricula, fechaLimiteRetiro,
    maxCreditos: numero(body.maxCreditos, 'maxCreditos', { min: 1, max: 40 }),
    estado: 'Planificado'
  }
  try {
    return (await Periodo.create(doc)).toObject()
  } catch (error) {
    if (error.code === 11000) throw new ErrorHttp(409, `Ya existe el período ${doc.nombre}`)
    throw error
  }
}

async function cambiarEstadoPeriodo(idCrudo, estado) {
  const id = aObjectId(idCrudo, 'periodoId')
  if (!['Abierto', 'Cerrado'].includes(estado))
    throw new ErrorHttp(400, 'estado debe ser Abierto o Cerrado')
  const actual = await Periodo.findById(id).lean()
  if (!actual) throw new ErrorHttp(404, 'El período no existe')
  const permitido = estado === 'Abierto'
    ? actual.estado === 'Planificado'
    : actual.estado === 'Abierto'
  if (!permitido)
    throw new ErrorHttp(409, estado === 'Abierto'
      ? 'Solo se pueden activar períodos planificados'
      : 'Solo se puede cerrar un período abierto')
  if (estado === 'Abierto' && await Periodo.exists({ estado: 'Abierto' }))
    throw new ErrorHttp(409, 'Ya existe otro período de matrícula abierto')
  try {
    const periodo = await Periodo.findOneAndUpdate(
      { _id: id, estado: actual.estado }, { $set: { estado } }, { new: true, runValidators: true }
    ).lean()
    if (!periodo) throw new ErrorHttp(409, 'El estado del período cambió. Actualiza la página.')
    return periodo
  } catch (error) {
    if (error.code === 11000) throw new ErrorHttp(409, 'Ya existe otro período de matrícula abierto')
    throw error
  }
}

async function opcionesSeccion() {
  const [asignaturas, docentes, aulas, carreras] = await Promise.all([
    Asignatura.find({ estado: 'Activa' }).select('codigo nombre creditos').sort({ codigo: 1 }).lean(),
    Docente.aggregate([
      { $lookup: { from: 'personas', localField: 'personaId', foreignField: '_id', as: 'persona' } },
      { $unwind: '$persona' },
      { $match: { 'persona.estado': 'Activo' } },
      { $project: { nombre: { $concat: ['$persona.nombres', ' ', '$persona.apellidos'] } } },
      { $sort: { nombre: 1 } }
    ]),
    Aula.find({}).select('codigo edificio capacidad').sort({ edificio: 1, codigo: 1 }).lean(),
    Carrera.find({ estado: 'Activa' }).select('codigo nombre').sort({ nombre: 1 }).lean()
  ])
  return { asignaturas, docentes, aulas, carreras }
}

async function listarEstudiantes(q) {
  const { pagina, limite, salto } = paginar(q)
  const match = {}
  if (q.search?.trim()) {
    const term = new RegExp(escapeRegex(q.search.trim()), 'i')
    match.$or = [
      { numeroCuenta: term }, { 'persona.nombres': term },
      { 'persona.apellidos': term }, { 'persona.correo': term }
    ]
  }
  const [resultado] = await Estudiante.aggregate([
    { $lookup: { from: 'personas', localField: 'personaId', foreignField: '_id', as: 'persona' } },
    { $unwind: '$persona' },
    { $lookup: { from: 'carreras', localField: 'carreraId', foreignField: '_id', as: 'carrera' } },
    { $unwind: { path: '$carrera', preserveNullAndEmptyArrays: true } },
    { $match: match },
    { $sort: { numeroCuenta: 1 } },
    { $facet: {
      datos: [
        { $skip: salto }, { $limit: limite },
        { $project: {
          numeroCuenta: 1, fechaIngreso: 1,
          persona: { nombres: '$persona.nombres', apellidos: '$persona.apellidos', correo: '$persona.correo', estado: '$persona.estado' },
          carrera: { codigo: '$carrera.codigo', nombre: '$carrera.nombre' }
        } }
      ],
      total: [{ $count: 'n' }]
    } }
  ])
  return { datos: resultado?.datos ?? [], pagina, limite, total: resultado?.total[0]?.n ?? 0 }
}

async function listarMatriculas(q) {
  const periodo = await resolverPeriodo(q.periodoId)
  const { pagina, limite, salto } = paginar(q)
  const match = { periodoId: periodo._id }
  if (q.search?.trim()) {
    const term = new RegExp(escapeRegex(q.search.trim()), 'i')
    const estudiantes = await Estudiante.aggregate([
      { $lookup: { from: 'personas', localField: 'personaId', foreignField: '_id', as: 'persona' } },
      { $unwind: '$persona' },
      { $match: { $or: [{ numeroCuenta: term }, { 'persona.nombres': term }, { 'persona.apellidos': term }, { 'persona.correo': term }] } },
      { $project: { _id: 1 } }
    ])
    match.estudianteId = { $in: estudiantes.map((e) => e._id) }
  }
  const [resultado] = await Matricula.aggregate([
    { $match: match },
    { $lookup: { from: 'estudiantes', localField: 'estudianteId', foreignField: '_id', as: 'estudiante' } },
    { $unwind: '$estudiante' },
    { $lookup: { from: 'personas', localField: 'estudiante.personaId', foreignField: '_id', as: 'persona' } },
    { $unwind: '$persona' },
    { $lookup: { from: 'carreras', localField: 'estudiante.carreraId', foreignField: '_id', as: 'carrera' } },
    { $unwind: { path: '$carrera', preserveNullAndEmptyArrays: true } },
    { $lookup: {
      from: 'detalle_matriculas', localField: '_id', foreignField: 'matriculaId', as: 'detalle',
      pipeline: [
        { $match: { estado: 'Activa' } },
        { $lookup: { from: 'secciones', localField: 'seccionId', foreignField: '_id', as: 'seccion' } },
        { $unwind: '$seccion' },
        { $lookup: { from: 'asignaturas', localField: 'seccion.asignaturaId', foreignField: '_id', as: 'asignatura' } },
        { $unwind: '$asignatura' },
        { $project: {
          codigoSeccion: '$seccion.codigoSeccion',
          asignatura: { codigo: '$asignatura.codigo', nombre: '$asignatura.nombre', creditos: '$asignatura.creditos' }
        } }
      ]
    } },
    { $sort: { fechaConfirmacion: -1 } },
    { $facet: {
      datos: [
        { $skip: salto }, { $limit: limite },
        { $project: {
          codigoMatricula: 1, estado: 1, fechaConfirmacion: 1, detalle: 1,
          estudiante: {
            numeroCuenta: '$estudiante.numeroCuenta',
            nombres: '$persona.nombres',
            apellidos: '$persona.apellidos',
            correo: '$persona.correo',
            carrera: '$carrera.nombre'
          }
        } }
      ],
      total: [{ $count: 'n' }]
    } }
  ])
  return { periodo: { id: periodo._id, nombre: periodo.nombre }, datos: resultado?.datos ?? [], pagina, limite, total: resultado?.total[0]?.n ?? 0 }
}

async function reporteResumen(q) {
  const periodo = await resolverPeriodo(q.periodoId)
  const filtroPeriodo = { periodoId: periodo._id }
  const [matriculas, estudiantes, detalles, demanda] = await Promise.all([
    Matricula.countDocuments({ ...filtroPeriodo, estado: 'Confirmada' }),
    Estudiante.countDocuments(),
    DetalleMatricula.aggregate([
      { $match: { estado: 'Activa' } },
      { $lookup: { from: 'secciones', localField: 'seccionId', foreignField: '_id', as: 'seccion' } },
      { $unwind: '$seccion' },
      { $match: { 'seccion.periodoId': periodo._id } },
      { $group: { _id: '$matriculaId' } },
      { $count: 'total' }
    ]),
    DetalleMatricula.aggregate([
      { $match: { estado: 'Activa' } },
      { $lookup: { from: 'secciones', localField: 'seccionId', foreignField: '_id', as: 'seccion' } },
      { $unwind: '$seccion' },
      { $match: { 'seccion.periodoId': periodo._id } },
      { $group: { _id: '$seccion.asignaturaId', matriculados: { $sum: 1 } } },
      { $sort: { matriculados: -1 } },
      { $limit: 5 },
      { $lookup: { from: 'asignaturas', localField: '_id', foreignField: '_id', as: 'asignatura' } },
      { $unwind: '$asignatura' },
      { $project: { _id: 0, codigo: '$asignatura.codigo', nombre: '$asignatura.nombre', matriculados: 1 } }
    ])
  ])
  return {
    periodo: { id: periodo._id, nombre: periodo.nombre },
    estudiantes,
    matriculas,
    matriculados: detalles[0]?.total ?? 0,
    asignaturasMayorDemanda: demanda
  }
}

module.exports = {
  perfilAdministrador, listarPeriodos, crearPeriodo, cambiarEstadoPeriodo,
  opcionesSeccion, listarEstudiantes, listarMatriculas, reporteResumen
}
