const svc = require('../services/asignatura.service')

const listar = async (req, res) => {
  res.json(await svc.listarAsignaturas(req.query))
}

const listarAdmin = async (req, res) => {
  res.json(await svc.listarAsignaturas(req.query, { admin: true }))
}

const crear = async (req, res) => {
  res.status(201).json(await svc.crearAsignatura(req.body ?? {}))
}

const actualizar = async (req, res) => {
  res.json(await svc.actualizarAsignatura(req.params.id, req.body ?? {}))
}

const cambiarEstado = async (req, res) => {
  res.json(await svc.cambiarEstadoAsignatura(req.params.id, req.body?.estado))
}

module.exports = { listar, listarAdmin, crear, actualizar, cambiarEstado }
