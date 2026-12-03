const express = require('express');
const router  = express.Router();
const auth    = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { envoyerEmail, envoyerEmailMultiple } = require('../helpers/emailService');

// POST /api/test-email  — éditeur seulement
router.post('/', auth, requireRole('editeur'), async (req, res) => {
  const { type, destinataires } = req.body;

  const CONTEXTES = {
    pv_finalise:         { auteur: 'Jean Dupont', titre_constat: 'PV fumigène Bât A', projet_nom: 'Résidence Les Flamboyants' },
    responsable_designe: { auteur: 'Marie Martin', projet_nom: 'Résidence Les Flamboyants' },
    constat_cree:        { auteur: 'Paul Durand', titre_constat: "PV d'autocontrôle", projet_nom: 'Résidence Les Flamboyants' },
    deadline_reserve:    { numero: '12', projet_nom: 'Résidence Les Flamboyants', titre_constat: 'Levée des réserves', label: 'dans 3 jours', date_limite: '25/07/2025' },
  };

  const types = type ? [type] : Object.keys(CONTEXTES);
  const dests = destinataires || [];

  if (!dests.length)
    return res.status(400).json({ success: false, message: 'Fournir au moins un destinataire dans "destinataires": []' });

  const resultats = [];
  for (const t of types) {
    const ctx = CONTEXTES[t];
    if (!ctx) { resultats.push({ type: t, statut: 'type inconnu' }); continue; }
    try {
      await envoyerEmailMultiple(dests, t, ctx);
      resultats.push({ type: t, statut: 'envoyé', destinataires: dests });
    } catch (err) {
      resultats.push({ type: t, statut: 'erreur', detail: err.message });
    }
  }

  res.json({ success: true, resultats });
});

module.exports = router;
