
require('dotenv').config();

const express = require('express');
const path = require('path');
const fs = require('fs');
const compression = require('compression');

const app = express();

// ========================================
// 1. MIDDLEWARES GLOBAUX
// ========================================

app.use(compression({ level: 6, threshold: 1024 }));

// Autorisation CORS
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header(
    'Access-Control-Allow-Methods',
    'GET,POST,PUT,PATCH,DELETE,OPTIONS'
  );
  res.header(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, ngrok-skip-browser-warning'
  );

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }

  next();
});

// Lecture des données JSON et formulaires
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({
  limit: '50mb',
  extended: true
}));

// ========================================
// 2. ROUTE DE VÉRIFICATION
// ========================================

app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    message: 'EKAJY API fonctionne correctement'
  });
});

// ========================================
// 3. ROUTES PUBLIQUES
// ========================================

app.use('/api/auth', require('./routes/authRoutes'));

// Licence : activation accessible sans connexion
app.use('/api/licences', require('./routes/licenceRoutes'));

// Photos publiques
app.get(
  '/api/photos/:id',
  require('./controllers/remarquesController').getPhoto
);

// ========================================
// 4. ROUTES PROTÉGÉES
// ========================================

const authenticateToken = require('./middleware/auth');
const blockerDemo = require('./middleware/blockerDemo');

app.use('/api', (req, res, next) => {
  authenticateToken(req, res, () => {
    blockerDemo(req, res, next);
  });
});

app.use('/api/projets', require('./routes/projetRoutes'));
app.use('/api/constats', require('./routes/constatRoutes'));
app.use('/api/entreprise', require('./routes/entrepriseRoutes'));
app.use('/api/admin/entreprises', require('./routes/adminEntrepriseRoutes'));
app.use('/api/utilisateurs', require('./routes/utilisateurRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use('/api/reserves', require('./routes/reserveRoutes'));
app.use('/api/stats', require('./routes/statsRoutes'));
app.use('/api', require('./routes/remarquesRoutes'));
app.use('/api', require('./routes/documentRoutes'));
app.use('/api/test-email', require('./routes/testEmailRoutes'));
app.use('/api/demandes', require('./routes/demandeRoutes'));
app.use('/api/rapports-entretien', require('./routes/rapportEntretienRoutes'));
app.use('/api/temps-tache', require('./routes/tempsTache'));
app.use('/api/descriptions', require('./routes/descriptionRoutes'));

// ========================================
// 5. GESTION DES ROUTES API INCONNUES
// ========================================

app.use('/api', (req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route API introuvable'
  });
});

// ========================================
// 6. FRONTEND SI DISPONIBLE
// ========================================

const distPath = path.join(__dirname, '../frontend/dist');
const indexPath = path.join(distPath, 'index.html');

if (fs.existsSync(indexPath)) {

  app.use(express.static(distPath, {
    maxAge: '1y',
    immutable: true,

    setHeaders(res, filePath) {
      if (filePath.endsWith('index.html')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    }
  }));

  app.get('*splat', (req, res) => {
    res.sendFile(indexPath);
  });

} else {

  app.get('/', (req, res) => {
    res.json({
      service: 'E-KAJY API',
      status: 'ok'
    });
  });

  app.use((req, res) => {
    res.status(404).json({
      message: 'Route introuvable'
    });
  });
}

// ========================================
// 7. GESTION GLOBALE DES ERREURS
// ========================================

app.use((err, req, res, next) => {
  console.error('[Erreur]', err);

  res.status(err.status || 500).json({
    success: false,
    message: 'Erreur serveur'
  });
});

// ========================================
// 8. DÉMARRAGE DU SERVEUR
// ========================================

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Serveur démarré sur le port ${PORT}`);

  // Démarrage des notifications automatiques
  require('./jobs/notifDeadlines');
});
