const { Router } = require('express')
const c = require('../controllers/auth.controller')
const { autenticado } = require('../middlewares/auth.middleware')

const router = Router()


router.post('/auth/register', c.registrar)               
router.post('/auth/verify-register', c.verificarRegistro) 
router.post('/auth/login', c.login)                      
router.post('/auth/verify-login', c.verificarLogin)     
router.post('/auth/resend-code', c.reenviarCodigo)
router.get('/careers', c.carreras)                       

// Autenticada
router.get('/auth/me', autenticado, c.me)

module.exports = router
