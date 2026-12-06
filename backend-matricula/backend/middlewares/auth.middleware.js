const jwt = require('jsonwebtoken')
const { Types: { ObjectId } } = require('mongoose')
const Persona = require('../models/Persona')
const { ErrorHttp } = require('../utils/http')


async function autenticado(req, res, next) {
  const [tipo, token] = (req.headers.authorization || '').split(' ')
  if (tipo !== 'Bearer' || !token) throw new ErrorHttp(401, 'Falta el token de autenticación')

  let payload
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET)
  } catch {
    throw new ErrorHttp(401, 'Token inválido o vencido')
  }
  if (!ObjectId.isValid(payload.sub)) throw new ErrorHttp(401, 'Token inválido')

  const persona = await Persona.findOne({ _id: new ObjectId(payload.sub), estado: 'Activo' })
    .select('rol nombres apellidos correo')
    .lean()
  if (!persona) throw new ErrorHttp(401, 'La sesión ya no es válida')

  req.usuario = persona
  next()
}


const permitirRoles = (...roles) => (req, res, next) => {
  if (!roles.includes(req.usuario.rol))
    throw new ErrorHttp(403, 'No tienes permiso para realizar esta acción')
  next()
}

module.exports = { autenticado, permitirRoles }
