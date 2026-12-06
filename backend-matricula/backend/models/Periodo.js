const mongoose = require('mongoose')

const periodoSchema = new mongoose.Schema({
  nombre: { type: String, required: [true, 'El nombre es obligatorio'], trim: true, maxlength: 20 },
  fechaInicio: { type: Date, required: true },
  fechaFin: { type: Date, required: true },
  inicioMatricula: { type: Date, required: true },
  finMatricula: { type: Date, required: true },
  fechaLimiteRetiro: { type: Date, required: true },
  maxCreditos: { type: Number, required: true, min: 1, max: 40 },
  estado: {
    type: String, required: true, default: 'Planificado',
    enum: { values: ['Planificado', 'Abierto', 'Cerrado'], message: 'Estado no válido' }
  }
}, { collection: 'periodos', versionKey: false })

periodoSchema.index({ nombre: 1 }, { unique: true, name: 'ux_periodos_nombre' })
// Solo UN período "Abierto" a la vez
periodoSchema.index({ estado: 1 },
  { unique: true, partialFilterExpression: { estado: 'Abierto' }, name: 'ux_periodos_un_abierto' })

module.exports = mongoose.model('Periodo', periodoSchema)
