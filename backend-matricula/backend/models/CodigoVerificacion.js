const mongoose = require('mongoose')


const codigoVerificacionSchema = new mongoose.Schema({
  personaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Persona', required: true },
  codigoHash: { type: String, required: true, minlength: 64, maxlength: 64 },
  proposito: {
    type: String, required: true,
    enum: { values: ['LOGIN', 'REGISTRO'], message: 'Propósito no válido' }
  },
  fechaCreacion: { type: Date, required: true, default: Date.now },
  fechaExpiracion: { type: Date, required: true },
  intentos: { type: Number, required: true, min: 0, default: 0 },
  maxIntentos: { type: Number, required: true, min: 1 },
  usado: { type: Boolean, required: true, default: false },
  fechaUso: { type: Date },
  ipSolicitud: { type: String, maxlength: 45 }
}, { collection: 'codigos_verificacion', versionKey: false })

codigoVerificacionSchema.index(
  { personaId: 1, proposito: 1, usado: 1, fechaExpiracion: -1 }, { name: 'ix_codigos_vigentes' })

codigoVerificacionSchema.index(
  { fechaExpiracion: 1 }, { expireAfterSeconds: 86400, name: 'ttl_codigos_expirados' })

module.exports = mongoose.model('CodigoVerificacion', codigoVerificacionSchema)
