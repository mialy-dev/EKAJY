const express = require('express');
const router = express.Router();
const descriptionCtrl = require('../controllers/descriptionController');
const auth = require('../middleware/auth');

router.use(auth);

// ── Grille de réception pour une annotation ──────────────────────────
router.get('/annotation/:annoId', descriptionCtrl.getDescriptionsPourAnnotation);
router.put('/annotation/:annoId', descriptionCtrl.sauvegarderDescriptionsAnnotation);
router.post('/annotation/:annoId', descriptionCtrl.sauvegarderDescriptionsAnnotation);


router.patch('/:id/statut', descriptionCtrl.updateDescriptionStatut);

module.exports = router;
