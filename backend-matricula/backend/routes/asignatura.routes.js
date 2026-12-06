const { Router } = require('express')
const c = require('../controllers/asignatura.controller')
const { autenticado } = require('../middlewares/auth.middleware')

const router = Router()


router.get('/', autenticado, c.listar)

module.exports = router
