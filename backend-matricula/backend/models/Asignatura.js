const mongoose = require('mongoose')

const asignaturaSchema = new mongoose.Schema({
  codigo: { type: String, required: [true, 'El código es obligatorio'], trim: true, maxlength: 10 },
  nombre: { type: String, required: [true, 'El nombre es obligatorio'], trim: true, maxlength: 120 },
  descripcion: { type: String, trim: true, maxlength: 300 },
  creditos: { type: Number, required: [true, 'Los créditos son obligatorios'], min: 0, max: 10 },   // 0 = práctica profesional
  anioPlan: { type: Number, min: 1, max: 5 },
  periodoPlan: { type: Number, min: 1, max: 3 },
  carreraId: { type: mongoose.Schema.Types.ObjectId, ref: 'Carrera', default: null },              // null = formación general
  prerrequisitos: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Asignatura' }],
  estado: {
    type: String, required: true, default: 'Activa',
    enum: { values: ['Activa', 'Inactiva'], message: 'Estado no válido' }
  }
}, { collection: 'asignaturas', versionKey: false })

asignaturaSchema.index({ codigo: 1 }, { unique: true, name: 'ux_asignaturas_codigo' })
asignaturaSchema.index({ nombre: 'text', codigo: 'text' },
  { name: 'tx_asignaturas_busqueda', default_language: 'spanish' })
asignaturaSchema.index({ carreraId: 1 })

module.exports = mongoose.model('Asignatura', asignaturaSchema)
