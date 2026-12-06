const { Router } = require('express')
const c = require('../controllers/matricula.controller')
const { autenticado, permitirRoles } = require('../middlewares/auth.middleware')

const router = Router()
router.use(autenticado, permitirRoles('ESTUDIANTE'))

router.get('/me', c.mia)            
router.post('/', c.confirmar)           


router.get('/waitlist/me', c.miEspera)        
router.post('/waitlist', c.unirseEspera)       
router.delete('/waitlist/:id', c.cancelarEspera)

router.post('/:id/withdraw', c.retirar)        
router.get('/:id/receipt', c.comprobante)     

module.exports = router
