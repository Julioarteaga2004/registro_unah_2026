const mongoose = require('mongoose')

const historialAcademicoSchema = new mongoose.Schema({
  estudianteId: { type: mongoose.Schema.Types.ObjectId, ref: 'Estudiante', required: true },
  asignaturaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Asignatura', required: true },
  periodoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Periodo', required: true },
  nota: { type: Number, min: 0, max: 100, default: null },
  estado: {
    type: String, required: true,
    enum: { values: ['Aprobada', 'Reprobada', 'Cursando'], message: 'Estado no válido' }
  }
}, { collection: 'historial_academico', versionKey: false })

historialAcademicoSchema.index(
  { estudianteId: 1, asignaturaId: 1, periodoId: 1 }, { unique: true, name: 'ux_historial_unico' })

module.exports = mongoose.model('HistorialAcademico', historialAcademicoSchema)
