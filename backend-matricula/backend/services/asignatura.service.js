const Asignatura = require('../models/Asignatura')
const Carrera = require('../models/Carrera')
const Seccion = require('../models/Seccion')
const DetalleMatricula = require('../models/DetalleMatricula')
const { ErrorHttp, aObjectId, texto, numero, paginar } = require('../utils/http')
const { periodoAbierto } = require('./periodo.service')

async function listarAsignaturas(q, { admin = false } = {}) {
  const filtro = {}
  if (typeof q.search === 'string' && q.search.trim()) filtro.$text = { $search: q.search.trim() }
  if (q.carreraId) filtro.carreraId = aObjectId(q.carreraId, 'carreraId')
  if (q.anioPlan) filtro.anioPlan = numero(q.anioPlan, 'anioPlan', { min: 1, max: 5 })
  if (q.periodoPlan) filtro.periodoPlan = numero(q.periodoPlan, 'periodoPlan', { min: 1, max: 3 })

  if (admin && q.estado) {
    if (!['Activa', 'Inactiva'].includes(q.estado)) throw new ErrorHttp(400, 'estado debe ser Activa o Inactiva')
    filtro.estado = q.estado
  } else if (!admin) {
    filtro.estado = 'Activa'
  }

  const { pagina, limite, salto } = paginar(q)
  const total = await Asignatura.countDocuments(filtro)
  const datos = await Asignatura
    .aggregate([
      { $match: filtro },
      { $sort: { anioPlan: 1, periodoPlan: 1, codigo: 1 } },
      { $skip: salto },
      { $limit: limite },
      { $lookup: {                       // prerrequisitos: de ids a { codigo, nombre }
          from: 'asignaturas', localField: 'prerrequisitos', foreignField: '_id', as: 'prerrequisitos',
          pipeline: [{ $project: { codigo: 1, nombre: 1 } }]
      } }
    ])

  return { datos, pagina, limite, total }
}

/* ---------- Administración ---------- */

async function resolverPrerrequisitos(lista, propioId) {
  if (!Array.isArray(lista)) throw new ErrorHttp(400, 'prerrequisitos debe ser un arreglo')
  const ids = []
  for (const x of lista) {
    if (typeof x !== 'string') throw new ErrorHttp(400, 'Cada prerrequisito debe ser un id o un código')
    const filtro = /^[a-f\d]{24}$/i.test(x) ? { _id: aObjectId(x) } : { codigo: x.trim().toUpperCase() }
    const a = await Asignatura.findOne(filtro).select('_id').lean()
    if (!a) throw new ErrorHttp(400, `El prerrequisito ${x} no existe`)
    if (propioId && a._id.equals(propioId))
      throw new ErrorHttp(400, 'Una asignatura no puede ser prerrequisito de sí misma')
    if (!ids.some((i) => i.equals(a._id))) ids.push(a._id)
  }
  if (propioId) await verificarSinCiclos(propioId, ids)
  return ids
}


async function verificarSinCiclos(propioId, nuevos) {
  const todas = await Asignatura.find({}).select('prerrequisitos').lean()
  const mapa = new Map(todas.map((a) => [a._id.toString(), a.prerrequisitos.map(String)]))
  const pila = nuevos.map(String)
  const visitados = new Set()
  while (pila.length) {
    const actual = pila.pop()
    if (actual === propioId.toString())
      throw new ErrorHttp(409, 'Esos prerrequisitos crearían un ciclo entre asignaturas')
    if (visitados.has(actual)) continue
    visitados.add(actual)
    pila.push(...(mapa.get(actual) ?? []))
  }
}

async function validarCarrera(valor) {
  if (valor === null) return null      
  const id = aObjectId(valor, 'carreraId')
  if (!(await Carrera.findOne({ _id: id }).select('_id').lean()))
    throw new ErrorHttp(400, 'La carrera no existe')
  return id
}

async function crearAsignatura(b) {
  const doc = {
    codigo: texto(b.codigo, 'codigo', { max: 10 }).toUpperCase(),
    nombre: texto(b.nombre, 'nombre', { max: 120 }),
    creditos: numero(b.creditos, 'creditos', { min: 0, max: 10 }),
    carreraId: b.carreraId === undefined ? null : await validarCarrera(b.carreraId),
    prerrequisitos: b.prerrequisitos === undefined ? [] : await resolverPrerrequisitos(b.prerrequisitos),
    estado: 'Activa'
  }
  const descripcion = texto(b.descripcion, 'descripcion', { max: 300, requerido: false })
  if (descripcion) doc.descripcion = descripcion
  const anio = numero(b.anioPlan, 'anioPlan', { min: 1, max: 5, requerido: false })
  if (anio !== undefined) doc.anioPlan = anio
  const periodo = numero(b.periodoPlan, 'periodoPlan', { min: 1, max: 3, requerido: false })
  if (periodo !== undefined) doc.periodoPlan = periodo

  try {
    const creada = await Asignatura.create(doc)
    return creada.toObject()
  } catch (e) {
    if (e.code === 11000) throw new ErrorHttp(409, `Ya existe una asignatura con el código ${doc.codigo}`)
    throw e
  }
}

async function actualizarAsignatura(idCrudo, b) {
  const id = aObjectId(idCrudo)
  const cambios = {}
  if (b.codigo !== undefined) cambios.codigo = texto(b.codigo, 'codigo', { max: 10 }).toUpperCase()
  if (b.nombre !== undefined) cambios.nombre = texto(b.nombre, 'nombre', { max: 120 })
  if (b.descripcion !== undefined) cambios.descripcion = texto(b.descripcion, 'descripcion', { max: 300 })
  if (b.creditos !== undefined) cambios.creditos = numero(b.creditos, 'creditos', { min: 0, max: 10 })
  if (b.anioPlan !== undefined) cambios.anioPlan = numero(b.anioPlan, 'anioPlan', { min: 1, max: 5 })
  if (b.periodoPlan !== undefined) cambios.periodoPlan = numero(b.periodoPlan, 'periodoPlan', { min: 1, max: 3 })
  if (b.carreraId !== undefined) cambios.carreraId = await validarCarrera(b.carreraId)
  if (b.prerrequisitos !== undefined) cambios.prerrequisitos = await resolverPrerrequisitos(b.prerrequisitos, id)

  if (!Object.keys(cambios).length) throw new ErrorHttp(400, 'No enviaste ningún campo para actualizar')

  try {
    const r = await Asignatura.findOneAndUpdate(
      { _id: id }, { $set: cambios }, { new: true, runValidators: true }
    ).lean()
    if (!r) throw new ErrorHttp(404, 'La asignatura no existe')
    return r
  } catch (e) {
    if (e.code === 11000) throw new ErrorHttp(409, 'Ya existe una asignatura con ese código')
    throw e
  }
}

async function cambiarEstadoAsignatura(idCrudo, estado) {
  const id = aObjectId(idCrudo)
  if (!['Activa', 'Inactiva'].includes(estado)) throw new ErrorHttp(400, 'estado debe ser Activa o Inactiva')

  const asignatura = await Asignatura.findOne({ _id: id }).lean()
  if (!asignatura) throw new ErrorHttp(404, 'La asignatura no existe')


  if (estado === 'Inactiva') {
    const periodo = await periodoAbierto()
    if (periodo) {
      const secciones = await Seccion
        .find({ asignaturaId: id, periodoId: periodo._id })
        .select('_id')
        .lean()
      const matriculados = await DetalleMatricula.countDocuments({
        seccionId: { $in: secciones.map((s) => s._id) }, estado: 'Activa'
      })
      if (matriculados > 0)
        throw new ErrorHttp(409, `No se puede desactivar: hay ${matriculados} matrícula(s) activa(s) en el período abierto`)
    }
  }

  await Asignatura.updateOne({ _id: id }, { $set: { estado } })
  return { ...asignatura, estado }
}

module.exports = { listarAsignaturas, crearAsignatura, actualizarAsignatura, cambiarEstadoAsignatura }
