const express      = require('express');
const router       = express.Router();
const projetController = require('../controllers/projetController');
const auth         = require('../middleware/auth');
const requireRole  = require('../middleware/requireRole');

router.use(auth);

router.get('/',        projetController.obtenirProjets);
router.get('/suivi',   projetController.obtenirSuivi);
router.get('/:id',     projetController.obtenirProjetParId);

// Éditeur seulement
router.post('/',              requireRole('editeur'), projetController.creerProjet);
router.put('/:id',            requireRole('editeur'), projetController.mettreAJourProjet);
router.patch('/:id/statut',   requireRole('editeur'), projetController.changerStatut);
router.delete('/:id',         requireRole('editeur'), projetController.supprimerProjet);
router.post('/:id/plans',     requireRole('editeur'), projetController.ajouterPlan);

module.exports = router;
