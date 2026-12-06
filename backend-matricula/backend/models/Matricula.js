const mongoose = require('mongoose')

/* Encabezado: UNA matrícula por estudiante y período. El total de créditos NO se guarda. */
const matriculaSchema = new mongoose.Schema({
  codigoMatricula: { type: String, required: [true, 'El código de matrícula es obligatorio'], maxlength: 20 },
  estudianteId: { type: mongoose.Schema.Types.ObjectId, ref: 'Estudiante', required: true },
  periodoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Periodo', required: true },
  estado: {
    type: String, required: true, default: 'Confirmada',
    enum: { values: ['Confirmada', 'Cancelada'], message: 'Estado no válido' }
  },
  fechaConfirmacion: { type: Date, required: true, default: Date.now }
}, { collection: 'matriculas', versionKey: false })

matriculaSchema.index({ codigoMatricula: 1 }, { unique: true, name: 'ux_matriculas_codigo' })
matriculaSchema.index({ estudianteId: 1, periodoId: 1 }, { unique: true, name: 'ux_matriculas_est_per' })

module.exports = mongoose.model('Matricula', matriculaSchema)
