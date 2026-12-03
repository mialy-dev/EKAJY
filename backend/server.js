// ── Frontend buildé (seulement s'il existe sur ce serveur) ──
const fs = require('fs');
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