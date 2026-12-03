require('dotenv').config();

const express = require('express');
const path = require('path');
const fs = require('fs');
const compression = require('compression');
const app = express();

app.use(compression({ level: 6, threshold: 1024 }));

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, ngrok-skip-browser-warning');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

// ── Routes publiques (avant le middleware d'authentification) ──
app.use('/api/auth',     require('./routes/authRoutes'));
app.use('/api/licences', require('./routes/licenceRoutes'));

// Photos publiques (chargées via <img src=...>, pas de token possible)
app.get('/api/photos/:id', require('./controllers/remarquesController').getPhoto);

// ── Routes protégées ──
const authenticateToken = require('./middleware/auth');
const blockerDemo       = require('./middleware/blockerDemo');
app.use('/api', (req, res, next) => {
  authenticateToken(req, res, () => blockerDemo(req, res, next));
});

app.use('/api/projets',            require('./routes/projetRoutes'));
app.use('/api/constats',           require('./routes/constatRoutes'));
app.use('/api/entreprise',         require('./routes/entrepriseRoutes'));
app.use('/api/admin/entreprises',  require('./routes/adminEntrepriseRoutes'));
app.use('/api/utilisateurs',       require('./routes/utilisateurRoutes'));
app.use('/api/notifications',      require('./routes/notificationRoutes'));
app.use('/api/reserves',           require('./routes/reserveRoutes'));
app.use('/api/stats',              require('./routes/statsRoutes'));
app.use('/api',                    require('./routes/remarquesRoutes'));
app.use('/api',                    require('./routes/documentRoutes'));
app.use('/api/test-email',         require('./routes/testEmailRoutes'));
app.use('/api/demandes',           require('./routes/demandeRoutes'));
app.use('/api/rapports-entretien', require('./routes/rapportEntretienRoutes'));
app.use('/api/temps-tache',        require('./routes/tempsTache'));
app.use('/api/descriptions',       require('./routes/descriptionRoutes'));

// Une route /api inconnue renvoie du JSON, pas index.html
app.use('/api', (req, res) => {
  res.status(404).json({ message: 'Route introuvable' });
});

// ── Frontend buildé (seulement s'il existe sur ce serveur) ──
// Ce bloc doit rester APRÈS toutes les routes /api
const distPath  = path.join(__dirname, '../frontend/dist');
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
  app.get('*splat', (req, res) => res.sendFile(indexPath));
} else {
  // Mode API seule : le frontend est hébergé ailleurs (Vercel)
  app.get('/', (req, res) => res.json({ service: 'E-KAJY API', status: 'ok' }));
  app.use((req, res) => res.status(404).json({ message: 'Route introuvable' }));
}

// Gestionnaire d'erreurs global
app.use((err, req, res, next) => {
  console.error('[Erreur]', err);
  res.status(err.status || 500).json({ message: 'Erreur serveur' });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Serveur démarré sur le port ${PORT}`);
  // Le job démarre après l'écoute, pour ne pas ouvrir une connexion en même temps que le reste
  require('./jobs/notifDeadlines');
});