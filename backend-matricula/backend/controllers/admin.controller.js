const svc = require('../services/admin.service')

const perfil = async (req, res) => {
  const { persona, administrador } = await svc.perfilAdministrador(req.usuario._id)
  if (!persona || !administrador) return res.status(404).json({ mensaje: 'Perfil administrativo no encontrado' })
  res.json({
    rol: persona.rol,
    nombres: persona.nombres,
    apellidos: persona.apellidos,
    correo: persona.correo,
    cargo: administrador.cargo
  })
}

const periodos = async (req, res) => res.json({ datos: await svc.listarPeriodos() })
const crearPeriodo = async (req, res) => res.status(201).json(await svc.crearPeriodo(req.body ?? {}))
const cambiarEstadoPeriodo = async (req, res) => res.json(await svc.cambiarEstadoPeriodo(req.params.id, req.body?.estado))
const opciones = async (req, res) => res.json(await svc.opcionesSeccion())
const estudiantes = async (req, res) => res.json(await svc.listarEstudiantes(req.query))
const matriculas = async (req, res) => res.json(await svc.listarMatriculas(req.query))
const resumen = async (req, res) => res.json(await svc.reporteResumen(req.query))

module.exports = { perfil, periodos, crearPeriodo, cambiarEstadoPeriodo, opciones, estudiantes, matriculas, resumen }
