const svc = require('../services/seccion.service')

const listar = async (req, res) => {
  res.json(await svc.listarSecciones(req.query))
}

const crear = async (req, res) => {
  res.status(201).json(await svc.crearSeccion(req.body ?? {}))
}

const actualizar = async (req, res) => {
  res.json(await svc.actualizarSeccion(req.params.id, req.body ?? {}))
}

const reporte = async (req, res) => {
  res.json(await svc.reporteSecciones(req.query))
}

module.exports = { listar, crear, actualizar, reporte }
