const mongoose = require('mongoose')

const estudianteSchema = new mongoose.Schema({
  personaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Persona', required: true },
  numeroCuenta: { type: String, required: [true, 'El número de cuenta es obligatorio'], maxlength: 15 },
  carreraId: { type: mongoose.Schema.Types.ObjectId, ref: 'Carrera', required: true },
  fechaIngreso: { type: Date, required: true, default: Date.now }
}, { collection: 'estudiantes', versionKey: false })

estudianteSchema.index({ personaId: 1 }, { unique: true, name: 'ux_estudiantes_persona' })
estudianteSchema.index({ numeroCuenta: 1 }, { unique: true, name: 'ux_estudiantes_cuenta' })
estudianteSchema.index({ carreraId: 1 })

module.exports = mongoose.model('Estudiante', estudianteSchema)
