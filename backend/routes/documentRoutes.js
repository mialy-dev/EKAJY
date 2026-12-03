const express = require('express');
const router  = express.Router();
const multer  = require('multer');
const pool    = require('../config/database');
const auth    = require('../middleware/auth');

router.use(auth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 Mo
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') cb(null, true);
    else cb(new Error('Seuls les fichiers PDF sont acceptés'));
  },
});

// ── Liste des documents d'un constat ─────────────────────────────
router.get('/constats/:id/documents', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, nom, mime_type, taille, created_at
       FROM documents_constat
       WHERE constat_id = $1
       ORDER BY created_at DESC`,
      [req.params.id]
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Upload d'un document ──────────────────────────────────────────
router.post('/constats/:id/documents', upload.single('fichier'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'Aucun fichier reçu' });

    const result = await pool.query(
      `INSERT INTO documents_constat (constat_id, nom, mime_type, taille, donnees)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, nom, mime_type, taille, created_at`,
      [req.params.id, req.file.originalname, req.file.mimetype, req.file.size, req.file.buffer]
    );
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Télécharger / streamer un document ───────────────────────────
router.get('/documents/:id/fichier', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT nom, mime_type, donnees FROM documents_constat WHERE id = $1',
      [req.params.id]
    );
    if (result.rows.length === 0)
      return res.status(404).json({ success: false, message: 'Document non trouvé' });

    const { nom, mime_type, donnees } = result.rows[0];
    res.set({
      'Content-Type':        mime_type,
      'Content-Disposition': `inline; filename="${encodeURIComponent(nom)}"`,
    });
    res.end(donnees);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Supprimer un document ─────────────────────────────────────────
router.delete('/documents/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM documents_constat WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
