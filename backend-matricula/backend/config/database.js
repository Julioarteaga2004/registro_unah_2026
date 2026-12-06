const mongoose = require('mongoose')
const ListaEspera = require('../models/ListaEspera')

async function conectarDB() {
  const uri = process.env.MONGO_URI || 'mongodb://localhost:27017'
  const nombreDb = process.env.MONGO_DB || 'matricula_universitaria'

  try {
    // autoIndex desactivado: los índices del resto de colecciones ya los crea el script matricula_mongodb.js
    await mongoose.connect(uri, { dbName: nombreDb, autoIndex: false })
    console.log(`Conexión exitosa a MongoDB (${nombreDb})`)
  } catch (error) {
    console.error('Error al conectar MongoDB:', error.message)
    process.exit(1)
  }
}

async function prepararBD() {
  const existentes = await mongoose.connection.db.listCollections({ name: 'lista_espera' }).toArray()
  if (!existentes.length) {
    await ListaEspera.createCollection({
      validationLevel: 'strict',
      validationAction: 'error',
      validator: { $jsonSchema: {
        bsonType: 'object',
        required: ['seccionId', 'estudianteId', 'estado', 'fechaSolicitud'],
        additionalProperties: false,
        properties: {
          _id: { bsonType: 'objectId' },
          seccionId: { bsonType: 'objectId' },
          estudianteId: { bsonType: 'objectId' },
          estado: { enum: ['En espera', 'Procesando', 'Matriculado', 'Cancelada'] },
          fechaSolicitud: { bsonType: 'date' },
          fechaResolucion: { bsonType: 'date' },
          motivo: { bsonType: 'string', maxLength: 250 }
        }
      } }
    })
    console.log('Colección lista_espera creada')
  }

  await ListaEspera.createIndexes()
}

module.exports = { conectarDB, prepararBD }
