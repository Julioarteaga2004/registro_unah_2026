const Periodo = require('../models/Periodo')
const { ErrorHttp, aObjectId } = require('../utils/http')

/* Solo puede haber un período "Abierto" (índice único parcial en la BD). */
const periodoAbierto = () => Periodo.findOne({ estado: 'Abierto' }).lean()

/* Período pedido por id, o el abierto si no se indica. */
async function resolverPeriodo(periodoId) {
  if (periodoId) {
    const p = await Periodo.findOne({ _id: aObjectId(periodoId, 'periodoId') }).lean()
    if (!p) throw new ErrorHttp(404, 'El período no existe')
    return p
  }
  const p = await periodoAbierto()
  if (!p) throw new ErrorHttp(404, 'No hay un período abierto')
  return p
}

module.exports = { periodoAbierto, resolverPeriodo }
