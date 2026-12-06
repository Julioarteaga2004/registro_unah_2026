const { Router } = require('express')
const c = require('../controllers/historial.controller')
const { autenticado, permitirRoles } = require('../middlewares/auth.middleware')

const router = Router()


router.get('/', autenticado, permitirRoles('ESTUDIANTE'), c.ver)

module.exports = router
