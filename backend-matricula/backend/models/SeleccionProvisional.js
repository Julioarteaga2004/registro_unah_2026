const mongoose = require('mongoose')

const seleccionProvisionalSchema = new mongoose.Schema({
  estudianteId: { type: mongoose.Schema.Types.ObjectId, ref: 'Estudiante', required: true },
  seccionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Seccion', required: true },
  fechaAgregado: { type: Date, required: true, default: Date.now }
}, { collection: 'selecciones_provisionales', versionKey: false })

seleccionProvisionalSchema.index({ estudianteId: 1, seccionId: 1 }, { unique: true, name: 'ux_selprov' })

module.exports = mongoose.model('SeleccionProvisional', seleccionProvisionalSchema)
