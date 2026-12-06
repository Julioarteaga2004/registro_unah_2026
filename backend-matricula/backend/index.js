require('dotenv').config({ path: require('path').resolve(__dirname, '.env') })
const express = require('express')
const cors = require('cors')
const { conectarDB, prepararBD } = require('./config/database')
const { noEncontrada, manejarErrores } = require('./middlewares/errores.middleware')

const authRoutes = require('./routes/auth.routes')
const asignaturaRoutes = require('./routes/asignatura.routes')
const seccionRoutes = require('./routes/seccion.routes')
const matriculaRoutes = require('./routes/matricula.routes')
const historialRoutes = require('./routes/historial.routes')
const adminRoutes = require('./routes/admin.routes')

const app = express()


if (process.env.TRUST_PROXY) app.set('trust proxy', 1)

app.use(cors({ origin: ['http://127.0.0.1:5500', 'http://localhost:5500'] }))
app.use(express.json())


app.use('/api', authRoutes)                   
app.use('/api/subjects', asignaturaRoutes)
app.use('/api/sections', seccionRoutes)
app.use('/api/enrollments', matriculaRoutes)
app.use('/api/academic-history', historialRoutes)
app.use('/api/admin', adminRoutes)

app.use(noEncontrada)
app.use(manejarErrores)

async function iniciar() {
  if (!process.env.JWT_SECRET) throw new Error('Falta JWT_SECRET en el archivo .env')
  await conectarDB()
  await prepararBD()
  const puerto = process.env.PORT || 3000
  app.listen(puerto, () => console.log(`Servidor corriendo en el puerto ${puerto}`))
}

iniciar().catch((err) => {
  console.error('No se pudo iniciar el servidor:', err.message)
  process.exit(1)
})
  