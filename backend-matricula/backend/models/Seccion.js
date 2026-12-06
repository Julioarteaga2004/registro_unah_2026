const mongoose = require('mongoose')
const { REGEX_HORA } = require('../utils/http')

const horarioSchema = new mongoose.Schema({
  dia: { type: Number, required: true, min: 1, max: 7 },
  horaInicio: { type: String, required: true, match: [REGEX_HORA, 'La hora debe tener formato HH:MM'] },
  horaFin: { type: String, required: true, match: [REGEX_HORA, 'La hora debe tener formato HH:MM'] }
}, { _id: false })

const seccionSchema = new mongoose.Schema({
  asignaturaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Asignatura', required: true },
  periodoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Periodo', required: true },
  codigoSeccion: { type: String, required: [true, 'El código de sección es obligatorio'], trim: true, maxlength: 10 },
  docenteId: { type: mongoose.Schema.Types.ObjectId, ref: 'Docente', default: null },
  aulaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Aula', default: null },
  cupoMaximo: { type: Number, required: [true, 'El cupo máximo es obligatorio'], min: 1 },
  cuposOcupados: { type: Number, required: true, min: 0, default: 0 },   // la BD impide que supere cupoMaximo
  horarios: {
    type: [horarioSchema],
    validate: { validator: (v) => Array.isArray(v) && v.length > 0, message: 'La sección necesita al menos un horario' }
  },
  estado: {
    type: String, required: true, default: 'Activa',
    enum: { values: ['Activa', 'Inactiva'], message: 'Estado no válido' }
  }
}, { collection: 'secciones', versionKey: false })

seccionSchema.index({ asignaturaId: 1, periodoId: 1, codigoSeccion: 1 }, { unique: true, name: 'ux_secciones_unica' })
seccionSchema.index({ periodoId: 1, estado: 1 })

module.exports = mongoose.model('Seccion', seccionSchema)
