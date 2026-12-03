const router = require('express').Router();
const auth   = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const ctrl   = require('../controllers/demandeAffectationController');

router.use(auth);

// Tous les authentifiés : soumettre / voir ses demandes / liste projets
router.post('/',                    ctrl.soumettre);
router.get('/miennes',              ctrl.mesDemandes);
router.get('/projets-disponibles',  ctrl.projetsDispo);

// Admin (éditeur) : voir toutes les demandes + traiter
router.get('/',        requireRole('editeur'), ctrl.obtenirToutes);
router.patch('/:id',   requireRole('editeur'), ctrl.traiter);

module.exports = router;
