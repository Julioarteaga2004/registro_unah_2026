const { ErrorHttp } = require('../utils/http')

function noEncontrada(req, res) {
  res.status(404).json({ mensaje: 'Ruta no encontrada' })
}


function manejarErrores(err, req, res, next) {
  if (err instanceof ErrorHttp) return res.status(err.status).json({ mensaje: err.message, ...err.extra })
  if (err.type === 'entity.parse.failed') return res.status(400).json({ mensaje: 'El JSON enviado no es válido' })

  // Errores de Mongoose (validaciones del modelo)
  if (err.name === 'ValidationError')
    return res.status(400).json({ mensaje: Object.values(err.errors).map((e) => e.message).join('. ') })
  if (err.name === 'CastError') return res.status(400).json({ mensaje: 'Id o valor con formato inválido' })


  if (err.code === 11000) return res.status(409).json({ mensaje: 'Ya existe un registro con esos datos' })
  if (err.code === 121) return res.status(400).json({ mensaje: 'Los datos no cumplen las reglas de validación' })

  console.error(err)
  res.status(500).json({ mensaje: 'Error interno del servidor' })
}

module.exports = { noEncontrada, manejarErrores }
