require('dotenv').config();
const pool = require('./config/database');
let bcrypt;
try { bcrypt = require('bcrypt'); } catch { bcrypt = require('bcryptjs'); }
const API = 'https://ekajy-skfw.onrender.com/api';

(async () => {
  try {
    await pool.query(`ALTER TABLE entreprises
      ADD COLUMN IF NOT EXISTS nom   VARCHAR(255),
      ADD COLUMN IF NOT EXISTS slug  VARCHAR(100),
      ADD COLUMN IF NOT EXISTS email VARCHAR(255),
      ADD COLUMN IF NOT EXISTS actif BOOLEAN DEFAULT true`);
    await pool.query(`ALTER TABLE utilisateurs
      ADD COLUMN IF NOT EXISTS nom           VARCHAR(100),
      ADD COLUMN IF NOT EXISTS mot_de_passe  TEXT,
      ADD COLUMN IF NOT EXISTS role          VARCHAR(50) DEFAULT 'intervenant',
      ADD COLUMN IF NOT EXISTS actif         BOOLEAN DEFAULT true,
      ADD COLUMN IF NOT EXISTS compte_actif  BOOLEAN NOT NULL DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS entreprise_id INTEGER`);

    let ent = await pool.query('SELECT id FROM entreprises ORDER BY id LIMIT 1');
    if (!ent.rows[0]) {
      ent = await pool.query(
        "INSERT INTO entreprises (nom, slug, email) VALUES ('Entreprise par défaut','default','admin@ekajy.fr') RETURNING id"
      );
    }
    await pool.query("UPDATE entreprises SET slug = 'entreprise-' || id WHERE slug IS NULL");
    const entId = ent.rows[0].id;

    const hash = await bcrypt.hash('Demo1234!', 10);
    const maj = await pool.query(
      "UPDATE utilisateurs SET mot_de_passe=$1, role='testeur', actif=true, compte_actif=true, entreprise_id=$2 WHERE email='demo@ekajy.fr'",
      [hash, entId]
    );
    if (maj.rowCount === 0) {
      await pool.query(
        "INSERT INTO utilisateurs (nom,email,mot_de_passe,role,actif,compte_actif,entreprise_id) VALUES ('Démo','demo@ekajy.fr',$1,'testeur',true,true,$2)",
        [hash, entId]
      );
      console.log('COMPTE DÉMO : CRÉÉ');
    } else {
      console.log('COMPTE DÉMO : MIS À JOUR');
    }

    for (const t of ['entreprises', 'utilisateurs']) {
      const c = await pool.query(
        "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position", [t]);
      console.log(t.toUpperCase(), ':', c.rows.map(r => r.column_name).join(', '));
    }

    const r = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo@ekajy.fr', mot_de_passe: 'Demo1234!' }),
    });
    const txt = await r.text();
    console.log('TEST LOGIN RENDER :', r.status, txt.slice(0, 300));
  } catch (e) {
    console.error('ERREUR :', e.message || e.code || e, e.errors ? e.errors.map(x => x.code + ' ' + x.address) : '');
  } finally {
    process.exit(0);
  }
})();

