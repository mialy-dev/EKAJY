const router         = require('express').Router();
const authMiddleware = require('../middleware/auth');
const { login, me, activerCompte, motDePasseOublie, resetPassword } = require('../controllers/authController');

router.post('/login',               login);
router.post('/activer-compte',      activerCompte);
router.post('/mot-de-passe-oublie', motDePasseOublie);
router.post('/reset-password',      resetPassword);
router.get('/me', authMiddleware, me);

module.exports = router;

