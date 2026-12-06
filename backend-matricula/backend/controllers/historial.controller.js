const svc = require('../services/historial.service')

const ver = async (req, res) => {
  res.json(await svc.historialAcademico(req.usuario._id))
}

module.exports = { ver }
