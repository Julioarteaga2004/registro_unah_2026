/* Fragmentos de aggregate reutilizados al armar secciones y matrículas.
   Requieren MongoDB 5.0+ ($lookup con localField + pipeline). */

const lookupAsignatura = (campo) => [
  { $lookup: {
      from: 'asignaturas', localField: campo, foreignField: '_id', as: 'asignatura',
      pipeline: [{ $project: { codigo: 1, nombre: 1, creditos: 1 } }]
  } },
  { $unwind: '$asignatura' }
]

const lookupAula = (campo) => [
  { $lookup: {
      from: 'aulas', localField: campo, foreignField: '_id', as: 'aula',
      pipeline: [{ $project: { codigo: 1, edificio: 1, capacidad: 1 } }]
  } },
  { $unwind: { path: '$aula', preserveNullAndEmptyArrays: true } }
]

/* docentes -> personas: devuelve { _id, nombre } */
const lookupDocente = (campo) => [
  { $lookup: {
      from: 'docentes', localField: campo, foreignField: '_id', as: 'docente',
      pipeline: [
        { $lookup: { from: 'personas', localField: 'personaId', foreignField: '_id', as: 'p' } },
        { $unwind: '$p' },
        { $project: { nombre: { $concat: ['$p.nombres', ' ', '$p.apellidos'] } } }
      ]
  } },
  { $unwind: { path: '$docente', preserveNullAndEmptyArrays: true } }
]

module.exports = { lookupAsignatura, lookupAula, lookupDocente }
