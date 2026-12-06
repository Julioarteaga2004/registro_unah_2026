const mongoose = require('mongoose')

const administradorSchema = new mongoose.Schema({
  personaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Persona', required: true },
  cargo: { type: String, required: [true, 'El cargo es obligatorio'], trim: true, maxlength: 80 }
}, { collection: 'administradores', versionKey: false })

administradorSchema.index({ personaId: 1 }, { unique: true, name: 'ux_admin_persona' })

module.exports = mongoose.model('Administrador', administradorSchema)
