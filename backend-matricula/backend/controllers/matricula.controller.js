const svc = require('../services/matricula.service')

const mia = async (req, res) => {
  res.json(await svc.miMatricula(req.usuario._id, req.query))
}

const confirmar = async (req, res) => {
  const matricula = await svc.confirmarMatricula(req.usuario._id, req.body ?? {})
  res.status(201).json({ mensaje: 'Matrícula confirmada', matricula })
}

const retirar = async (req, res) => {
  const matricula = await svc.retirarSeccion(req.usuario._id, req.params.id, req.body ?? {})
  res.json({ mensaje: 'Sección retirada', matricula })
}

const comprobante = async (req, res) => {
  res.json(await svc.comprobante(req.usuario._id, req.params.id))
}

/* ---------- Lista de espera ---------- */
const unirseEspera = async (req, res) => {
  const r = await svc.unirseListaEspera(req.usuario._id, req.body ?? {})
  res.status(201).json(r.matriculado
    ? r
    : { mensaje: `Quedaste en la lista de espera (posición ${r.posicion} de ${r.enEspera})`, ...r })
}

const miEspera = async (req, res) => {
  res.json(await svc.miListaEspera(req.usuario._id))
}

const cancelarEspera = async (req, res) => {
  await svc.cancelarEspera(req.usuario._id, req.params.id)
  res.json({ mensaje: 'Saliste de la lista de espera' })
}

module.exports = { mia, confirmar, retirar, comprobante, unirseEspera, miEspera, cancelarEspera }
