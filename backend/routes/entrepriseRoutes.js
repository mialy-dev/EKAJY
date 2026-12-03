const router = require('express').Router();
const ctrl   = require('../controllers/entrepriseController');
const requireRole = require('../middleware/requireRole');

router.get('/',  ctrl.obtenirProfil);
router.put('/',  requireRole('editeur'), ctrl.mettreAJourProfil);

module.exports = router;
