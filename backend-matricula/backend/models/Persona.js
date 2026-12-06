const mongoose = require('mongoose')
const { REGEX_CORREO } = require('../utils/http')


const personaSchema = new mongoose.Schema({
  rol: {
    type: String,
    required: [true, 'El rol es obligatorio'],
    enum: { values: ['ADMINISTRADOR', 'ESTUDIANTE', 'DOCENTE'], message: 'Rol no válido' }
  },
  nombres: {
    type: String, required: [true, 'Los nombres son obligatorios'],
    trim: true, minlength: 1, maxlength: [80, 'Los nombres no pueden pasar de 80 caracteres']
  },
  apellidos: {
    type: String, required: [true, 'Los apellidos son obligatorios'],
    trim: true, minlength: 1, maxlength: [80, 'Los apellidos no pueden pasar de 80 caracteres']
  },
  correo: {
    type: String, required: [true, 'El correo es obligatorio'],
    trim: true, lowercase: true, maxlength: 150,
    match: [REGEX_CORREO, 'El correo electrónico no es válido']
  },
  telefono: { type: String, trim: true, maxlength: 20 },
  fechaNacimiento: { type: Date },
  correoVerificado: { type: Boolean, required: true, default: false },
  estado: {
    type: String, required: true, default: 'Pendiente',
    enum: { values: ['Pendiente', 'Activo', 'Inactivo', 'Bloqueado'], message: 'Estado no válido' }
  },
  fechaCreacion: { type: Date, required: true, default: Date.now },
  ultimoAcceso: { type: Date }
}, { collection: 'personas', versionKey: false })


personaSchema.index({ correo: 1 }, { unique: true, name: 'ux_personas_correo' })
personaSchema.index({ rol: 1 }, { name: 'ix_personas_rol' })

module.exports = mongoose.model('Persona', personaSchema)
