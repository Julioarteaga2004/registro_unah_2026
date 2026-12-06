const mongoose = require('mongoose')


const detalleMatriculaSchema = new mongoose.Schema({
  matriculaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Matricula', required: true },
  seccionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Seccion', required: true },
  estado: {
    type: String, required: true, default: 'Activa',
    enum: { values: ['Activa', 'Retirada'], message: 'Estado no válido' }
  },
  fechaInscripcion: { type: Date, required: true, default: Date.now },
  fechaRetiro: { type: Date }
}, { collection: 'detalle_matriculas', versionKey: false })

detalleMatriculaSchema.index({ matriculaId: 1, seccionId: 1 }, { unique: true, name: 'ux_detalle_unico' })
detalleMatriculaSchema.index({ seccionId: 1, estado: 1 })

module.exports = mongoose.model('DetalleMatricula', detalleMatriculaSchema)
