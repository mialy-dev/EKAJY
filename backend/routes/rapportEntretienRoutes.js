const express = require('express');
const router  = express.Router();
const auth    = require('../middleware/auth');
const ctrl    = require('../controllers/rapportEntretienController');

router.use(auth);

router.get('/',          ctrl.obtenirTous);
router.get('/suivi',     ctrl.obtenirSuivi);
router.post('/',         ctrl.creer);
router.put('/:id',       ctrl.modifier);
router.patch('/:id/suivi', ctrl.toggleSuivi);
router.delete('/:id',    ctrl.supprimer);

module.exports = router;
