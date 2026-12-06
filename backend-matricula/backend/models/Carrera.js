const mongoose = require('mongoose')

const carreraSchema = new mongoose.Schema({
  codigo: { type: String, required: [true, 'El código es obligatorio'], trim: true, maxlength: 10 },
  nombre: { type: String, required: [true, 'El nombre es obligatorio'], trim: true, maxlength: 120 },
  descripcion: { type: String, trim: true, maxlength: 300 },
  estado: {
    type: String, required: true, default: 'Activa',
    enum: { values: ['Activa', 'Inactiva'], message: 'Estado no válido' }
  }
}, { collection: 'carreras', versionKey: false })

carreraSchema.index({ codigo: 1 }, { unique: true, name: 'ux_carreras_codigo' })
carreraSchema.index({ nombre: 1 }, { unique: true, name: 'ux_carreras_nombre' })

module.exports = mongoose.model('Carrera', carreraSchema)
