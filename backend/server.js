const express = require('express');
const cors = require('cors');
const path = require('path');
const compression = require('compression');
const pool = require('./config/database');
require('dotenv').config();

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

// Routes
app.use('/api/auth',          require('./routes/authRoutes'));

// Route photos publique (chargée via <img src=...>, pas de token possible)
app.get('/api/photos/:id', require('./controllers/remarquesController').getPhoto);

// Bloquer les écritures pour le rôle testeur
const authenticateToken = require('./middleware/auth');
const blockerDemo       = require('./middleware/blockerDemo');
app.use('/api', (req, res, next) => {
  if (req.path.startsWith('/auth/')) return next();
  authenticateToken(req, res, () => blockerDemo(req, res, next));
});
app.use('/api/projets',       require('./routes/projetRoutes'));
app.use('/api/constats',      require('./routes/constatRoutes'));
app.use('/api/entreprise',    require('./routes/entrepriseRoutes'));
app.use('/api/admin/entreprises', require('./routes/adminEntrepriseRoutes'));
app.use('/api/utilisateurs',  require('./routes/utilisateurRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use('/api/reserves',      require('./routes/reserveRoutes'));
app.use('/api/stats',         require('./routes/statsRoutes'));
app.use('/api',               require('./routes/remarquesRoutes'));
app.use('/api',               require('./routes/documentRoutes'));
app.use('/api/test-email',    require('./routes/testEmailRoutes'));
app.use('/api/demandes',      require('./routes/demandeRoutes'));
app.use('/api/rapports-entretien', require('./routes/rapportEntretienRoutes'));
app.use('/api/temps-tache',   require('./routes/tempsTache'));
app.use('/api/descriptions',  require('./routes/descriptionRoutes'));

// Sert le frontend buildé
app.use(express.static(path.join(__dirname, '../frontend/dist'), {
  maxAge: '1y',
  immutable: true,
  setHeaders(res, filePath) {
    // index.html ne doit pas être mis en cache
    if (filePath.endsWith('index.html')) {
      res.setHeader('Cache-Control', 'no-cache');
    }
  }
}));
app.get('*splat', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/dist', 'index.html'));
});

// Job notifications deadlines réserves
require('./jobs/notifDeadlines');

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Serveur démarré sur le port ${PORT}`);
});