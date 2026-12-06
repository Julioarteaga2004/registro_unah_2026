const auth = require('../services/auth.service')

const registrar = async (req, res) => {
  const numeroCuenta = await auth.registrarEstudiante(req.body ?? {}, req.ip)
  res.status(201).json({ mensaje: 'Registro creado. Revisa tu correo para confirmar tu cuenta.', numeroCuenta })
}

const verificarRegistro = async (req, res) => {
  const { correo, codigo } = req.body ?? {}
  await auth.confirmarRegistro(correo, codigo)
  res.json({ mensaje: 'Cuenta verificada. Ya puedes iniciar sesión.' })
}

const login = async (req, res) => {
  await auth.iniciarLogin(req.body?.correo, req.ip)
  res.json({ mensaje: 'Si el correo está registrado, te enviamos un código.' })
}

const verificarLogin = async (req, res) => {
  const { correo, codigo } = req.body ?? {}
  res.json(await auth.confirmarLogin(correo, codigo))
}

const reenviarCodigo = async (req, res) => {
  await auth.reenviarCodigo(req.body?.correo, req.ip)
  res.json({ mensaje: 'Si el correo está registrado, te enviamos un nuevo código.' })
}

const me = async (req, res) => {
  res.json(await auth.perfil(req.usuario._id))
}

const carreras = async (req, res) => {
  res.json(await auth.listarCarreras())
}

module.exports = { registrar, verificarRegistro, login, verificarLogin, reenviarCodigo, me, carreras }
