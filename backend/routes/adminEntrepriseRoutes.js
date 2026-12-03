const router         = require('express').Router();
const ctrl           = require('../controllers/adminEntrepriseController');
const requireSuperAdmin = require('../middleware/requireSuperAdmin');

router.use(requireSuperAdmin);

router.get('/',     ctrl.listerEntreprises);
router.get('/:id',  ctrl.obtenirEntreprise);
router.post('/',    ctrl.creerEntreprise);
router.put('/:id',  ctrl.modifierEntreprise);
router.delete('/:id', ctrl.supprimerEntreprise);

module.exports = router;
