const crypto = require('crypto')
const jwt = require('jsonwebtoken')
const Persona = require('../models/Persona')
const Estudiante = require('../models/Estudiante')
const Carrera = require('../models/Carrera')
const CodigoVerificacion = require('../models/CodigoVerificacion')
const { ErrorHttp, REGEX_CORREO, aObjectId, texto } = require('../utils/http')
const { enviarCodigo } = require('./correo.service')

const MINUTOS_VIGENCIA = 10
const MAX_INTENTOS = 5
const SEGUNDOS_ENTRE_CODIGOS = 60

const hash = (codigo) => crypto.createHash('sha256').update(String(codigo)).digest('hex')
const normalizarCorreo = (c) => String(c ?? '').trim().toLowerCase()

function validarCorreo(valor) {
  const correo = normalizarCorreo(valor)
  if (!REGEX_CORREO.test(correo) || correo.length > 150)
    throw new ErrorHttp(400, 'El correo electrónico no es válido')
  return correo
}

/* =====================================================================
   CÓDIGOS DE VERIFICACIÓN (colección codigos_verificacion)
   ===================================================================== */

/* Genera un código de 6 dígitos, guarda SOLO su hash y lo envía por correo.
   Devuelve false si se pidió otro código hace menos de 60 segundos. */
async function crearYEnviarCodigo(persona, proposito, ip) {
  const ultimo = await CodigoVerificacion.findOne({ personaId: persona._id, proposito })
    .sort({ fechaCreacion: -1 })
    .lean()
  if (ultimo && Date.now() - ultimo.fechaCreacion.getTime() < SEGUNDOS_ENTRE_CODIGOS * 1000)
    return false

  // Invalida los códigos anteriores sin usar
  await CodigoVerificacion.updateMany(
    { personaId: persona._id, proposito, usado: false },
    { $set: { usado: true, fechaUso: new Date() } }
  )

  const codigo = crypto.randomInt(0, 1000000).toString().padStart(6, '0')
  const ahora = new Date()
  const doc = {
    personaId: persona._id,
    codigoHash: hash(codigo),
    proposito,
    fechaCreacion: ahora,
    fechaExpiracion: new Date(ahora.getTime() + MINUTOS_VIGENCIA * 60000),
    intentos: 0,
    maxIntentos: MAX_INTENTOS,
    usado: false
  }
  if (ip && ip.length <= 45) doc.ipSolicitud = ip
  const { _id: insertedId } = await CodigoVerificacion.create(doc)

  try {
    await enviarCodigo(persona.correo, codigo, proposito)
  } catch (err) {
    console.error('Error al enviar el correo:', err.message)
    await CodigoVerificacion.deleteOne({ _id: insertedId })
    throw new ErrorHttp(502, 'No pudimos enviar el correo. Solicita un nuevo código en unos minutos.')
  }
  return true
}

/* Valida el código: vigente, de un solo uso y con intentos limitados. */
async function validarCodigo(personaId, proposito, codigo) {
  if (!/^\d{6}$/.test(String(codigo ?? ''))) return false
  const vigente = await CodigoVerificacion
    .findOne({ personaId, proposito, usado: false, fechaExpiracion: { $gt: new Date() } })
    .sort({ fechaCreacion: -1 })
    .lean()
  if (!vigente || vigente.intentos >= vigente.maxIntentos) return false

  const esperado = Buffer.from(vigente.codigoHash, 'hex')
  const recibido = Buffer.from(hash(codigo), 'hex')
  if (!crypto.timingSafeEqual(esperado, recibido)) {
    await CodigoVerificacion.updateOne(
      { _id: vigente._id, intentos: { $lt: vigente.maxIntentos } },
      { $inc: { intentos: 1 } }
    )
    return false
  }

  // Marcado atómico: si dos peticiones llegan a la vez, solo una lo consume
  const r = await CodigoVerificacion.updateOne(
    { _id: vigente._id, usado: false },
    { $set: { usado: true, fechaUso: new Date() } }
  )
  return r.modifiedCount === 1
}

/* =====================================================================
   REGISTRO (solo estudiantes)
   ===================================================================== */

/* Número de cuenta: año actual + 7 dígitos aleatorios (ej. 20260481923) */
const generarNumeroCuenta = () =>
  `${new Date().getFullYear()}${crypto.randomInt(0, 10000000).toString().padStart(7, '0')}`

async function registrarEstudiante(datos, ip) {
  const nombres = texto(datos.nombres, 'nombres', { max: 80 })
  const apellidos = texto(datos.apellidos, 'apellidos', { max: 80 })
  const correo = validarCorreo(datos.correo)
  const telefono = texto(datos.telefono, 'telefono', { max: 20, requerido: false })
  const carreraId = aObjectId(datos.carreraId, 'carreraId')

  let fechaNacimiento
  if (datos.fechaNacimiento) {
    fechaNacimiento = new Date(datos.fechaNacimiento)
    if (isNaN(fechaNacimiento) || fechaNacimiento >= new Date())
      throw new ErrorHttp(400, 'fechaNacimiento no es válida')
  }

  const carrera = await Carrera.findOne({ _id: carreraId, estado: 'Activa' }).lean()
  if (!carrera) throw new ErrorHttp(400, 'La carrera no existe o está inactiva')

  // El rol lo fija el servidor: jamás se lee del cuerpo de la petición
  const datosPersona = {
    rol: 'ESTUDIANTE',
    nombres,
    apellidos,
    correo,
    correoVerificado: false,
    estado: 'Pendiente',
    fechaCreacion: new Date()
  }
  if (telefono) datosPersona.telefono = telefono
  if (fechaNacimiento) datosPersona.fechaNacimiento = fechaNacimiento

  let persona
  try {
    persona = (await Persona.create(datosPersona)).toObject()
  } catch (e) {
    if (e.code === 11000)
      throw new ErrorHttp(409, 'El correo ya está registrado. Si no confirmaste tu cuenta, solicita un nuevo código.')
    throw e
  }

  // Perfil de estudiante; si el número de cuenta se repite, se genera otro
  let numeroCuenta
  try {
    for (let intento = 0; ; intento++) {
      numeroCuenta = generarNumeroCuenta()
      try {
        await Estudiante.create({
          personaId: persona._id, numeroCuenta, carreraId, fechaIngreso: new Date()
        })
        break
      } catch (e) {
        if (e.code === 11000 && e.keyPattern?.numeroCuenta && intento < 9) continue
        throw e
      }
    }
  } catch (e) {
    await Persona.deleteOne({ _id: persona._id })   // no deja personas a medias
    throw e
  }

  await crearYEnviarCodigo(persona, 'REGISTRO', ip)
  return numeroCuenta
}

async function confirmarRegistro(correoCrudo, codigo) {
  const correo = validarCorreo(correoCrudo)
  const persona = await Persona.findOne({ correo, rol: 'ESTUDIANTE', estado: 'Pendiente' }).lean()
  if (!persona || !(await validarCodigo(persona._id, 'REGISTRO', codigo)))
    throw new ErrorHttp(400, 'Código inválido o vencido')

  await Persona.updateOne(
    { _id: persona._id },
    { $set: { correoVerificado: true, estado: 'Activo' } }
  )
}

/* =====================================================================
   LOGIN: correo + código
   ===================================================================== */

const buscarActiva = (correo) =>
  Persona.findOne({ correo, estado: 'Activo', correoVerificado: true }).lean()

/* Siempre responde igual, exista o no el correo (no revela cuentas). */
async function iniciarLogin(correoCrudo, ip) {
  const correo = validarCorreo(correoCrudo)
  const persona = await buscarActiva(correo)
  if (persona) await crearYEnviarCodigo(persona, 'LOGIN', ip)
  else if (process.env.NODE_ENV !== 'production')
    // La respuesta al cliente es la misma (no revela cuentas), pero aquí sí puedes ver el motivo
    console.log(`[DEV] No se envió código: no existe una cuenta Activa y verificada con el correo ${correo}`)
}

/* Reenvío: REGISTRO si la cuenta sigue pendiente, LOGIN si ya está activa. */
async function reenviarCodigo(correoCrudo, ip) {
  const correo = validarCorreo(correoCrudo)
  const persona = await Persona.findOne({ correo }).lean()
  if (!persona) return
  if (persona.estado === 'Pendiente' && persona.rol === 'ESTUDIANTE')
    await crearYEnviarCodigo(persona, 'REGISTRO', ip)
  else if (persona.estado === 'Activo' && persona.correoVerificado)
    await crearYEnviarCodigo(persona, 'LOGIN', ip)
}

async function confirmarLogin(correoCrudo, codigo) {
  const persona = await buscarActiva(validarCorreo(correoCrudo))
  if (!persona || !(await validarCodigo(persona._id, 'LOGIN', codigo)))
    throw new ErrorHttp(401, 'Código inválido o vencido')

  await Persona.updateOne({ _id: persona._id }, { $set: { ultimoAcceso: new Date() } })

  const token = jwt.sign({ sub: persona._id.toString(), rol: persona.rol }, process.env.JWT_SECRET, {
    expiresIn: '2h'
  })
  return {
    token,
    usuario: { id: persona._id, nombres: persona.nombres, apellidos: persona.apellidos, rol: persona.rol }
  }
}

/* =====================================================================
   PERFIL Y CARRERAS
   ===================================================================== */

async function perfil(personaId) {
  const persona = await Persona.findOne({ _id: personaId }).lean()
  if (!persona) throw new ErrorHttp(404, 'Usuario no encontrado')

  const resultado = {
    id: persona._id,
    rol: persona.rol,
    nombres: persona.nombres,
    apellidos: persona.apellidos,
    correo: persona.correo,
    telefono: persona.telefono ?? null,
    fechaNacimiento: persona.fechaNacimiento ?? null,
    estado: persona.estado,
    ultimoAcceso: persona.ultimoAcceso ?? null
  }

  if (persona.rol === 'ESTUDIANTE') {
    const est = await Estudiante.findOne({ personaId }).lean()
    if (est) {
      const carrera = await Carrera.findOne({ _id: est.carreraId }).lean()
      resultado.estudiante = {
        numeroCuenta: est.numeroCuenta,
        fechaIngreso: est.fechaIngreso,
        carrera: carrera ? { id: carrera._id, codigo: carrera.codigo, nombre: carrera.nombre } : null
      }
    }
  }
  return resultado
}

const listarCarreras = () =>
  Carrera
    .find({ estado: 'Activa' })
    .select('codigo nombre')
    .sort({ nombre: 1 })
    .lean()

module.exports = {
  registrarEstudiante, confirmarRegistro, iniciarLogin,
  reenviarCodigo, confirmarLogin, perfil, listarCarreras
}
