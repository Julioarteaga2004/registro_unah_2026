const mongoose = require('mongoose')

const listaEsperaSchema = new mongoose.Schema({
  seccionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Seccion', required: true },
  estudianteId: { type: mongoose.Schema.Types.ObjectId, ref: 'Estudiante', required: true },
  estado: {
    type: String, required: true, default: 'En espera',
    enum: { values: ['En espera', 'Procesando', 'Matriculado', 'Cancelada'], message: 'Estado no válido' }
  },
  fechaSolicitud: { type: Date, required: true, default: Date.now },
  fechaResolucion: { type: Date },
  motivo: { type: String, maxlength: 250 }
}, { collection: 'lista_espera', versionKey: false })


listaEsperaSchema.index({ seccionId: 1, estudianteId: 1 },
  { unique: true, name: 'ux_espera_activa', partialFilterExpression: { estado: 'En espera' } })
listaEsperaSchema.index({ seccionId: 1, estado: 1, fechaSolicitud: 1 }, { name: 'ix_espera_cola' })
listaEsperaSchema.index({ estudianteId: 1, fechaSolicitud: -1 }, { name: 'ix_espera_estudiante' })

module.exports = mongoose.model('ListaEspera', listaEsperaSchema)
