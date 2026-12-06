const mongoose = require('mongoose')

const aulaSchema = new mongoose.Schema({
  codigo: { type: String, required: [true, 'El código es obligatorio'], trim: true, maxlength: 15 },
  edificio: { type: String, required: [true, 'El edificio es obligatorio'], trim: true, maxlength: 40 },
  capacidad: { type: Number, required: [true, 'La capacidad es obligatoria'], min: 1 }
}, { collection: 'aulas', versionKey: false })

aulaSchema.index({ codigo: 1 }, { unique: true, name: 'ux_aulas_codigo' })

module.exports = mongoose.model('Aula', aulaSchema)
