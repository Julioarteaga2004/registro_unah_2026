const mongoose = require('mongoose')

const docenteSchema = new mongoose.Schema({
  personaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Persona', required: true },
  tituloAcademico: { type: String, trim: true, maxlength: 80 }
}, { collection: 'docentes', versionKey: false })

docenteSchema.index({ personaId: 1 }, { unique: true, name: 'ux_docentes_persona' })

module.exports = mongoose.model('Docente', docenteSchema)
