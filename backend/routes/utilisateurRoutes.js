const router      = require('express').Router();
const auth        = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const ctrl        = require('../controllers/utilisateurController');

router.get('/suggestions', auth, ctrl.suggestions);
router.get('/', auth, ctrl.obtenirTous);
router.post('/masse',    auth, requireRole('editeur'), ctrl.creerMasse);
router.post('/',     auth, requireRole('editeur'), ctrl.creer);
router.patch('/:id', auth, requireRole('editeur'), ctrl.modifier);
router.delete('/:id',auth, requireRole('editeur'), ctrl.supprimer);

module.exports = router;
