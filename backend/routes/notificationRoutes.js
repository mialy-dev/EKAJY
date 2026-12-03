const router = require('express').Router();
const auth   = require('../middleware/auth');
const ctrl   = require('../controllers/notificationController');

router.use(auth);

router.get('/non-lues-count', ctrl.compterNonLues);
router.get('/',              ctrl.obtenirMesNotifications);
router.patch('/lire-tout',   ctrl.marquerTousLus);
router.patch('/:id/lu',      ctrl.marquerLu);
router.delete('/tout',       ctrl.supprimerTout);
router.delete('/selection',  ctrl.supprimerSelection);
router.delete('/:id',        ctrl.supprimer);

module.exports = router;
