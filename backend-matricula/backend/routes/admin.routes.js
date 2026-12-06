const { Router } = require('express')
const admin = require('../controllers/admin.controller')
const asig = require('../controllers/asignatura.controller')
const sec = require('../controllers/seccion.controller')
const { autenticado, permitirRoles } = require('../middlewares/auth.middleware')

const router = Router()
router.use(autenticado, permitirRoles('ADMINISTRADOR'))   

router.get('/me', admin.perfil)
router.get('/periods', admin.periodos)
router.post('/periods', admin.crearPeriodo)
router.patch('/periods/:id/status', admin.cambiarEstadoPeriodo)
router.get('/options', admin.opciones)
router.get('/students', admin.estudiantes)
router.get('/enrollments', admin.matriculas)
router.get('/reports/summary', admin.resumen)

router.get('/subjects', asig.listarAdmin)
router.post('/subjects', asig.crear)
router.put('/subjects/:id', asig.actualizar)
router.patch('/subjects/:id/status', asig.cambiarEstado)

router.post('/sections', sec.crear)
router.put('/sections/:id', sec.actualizar)

router.get('/reports/sections', sec.reporte)

module.exports = router
