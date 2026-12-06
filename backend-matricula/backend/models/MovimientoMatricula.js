const mongoose = require('mongoose')


const movimientoMatriculaSchema = new mongoose.Schema({
  matriculaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Matricula', required: true },
  seccionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Seccion', default: null },
  accion: {
    type: String, required: true,
    enum: { values: ['MATRICULA', 'RETIRO', 'CANCELACION'], message: 'Acción no válida' }
  },
  motivo: { type: String, maxlength: 250 },
  fecha: { type: Date, required: true, default: Date.now },
  realizadoPor: { type: mongoose.Schema.Types.ObjectId, ref: 'Persona', required: true }
}, { collection: 'movimientos_matricula', versionKey: false })

movimientoMatriculaSchema.index({ matriculaId: 1, fecha: 1 })

module.exports = mongoose.model('MovimientoMatricula', movimientoMatriculaSchema)
