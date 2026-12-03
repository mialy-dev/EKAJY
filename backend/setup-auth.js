require('dotenv').config();
const bcrypt = require('bcrypt');
const pool   = require('./config/database');

async function setup() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS utilisateurs (
        id SERIAL PRIMARY KEY,
        nom VARCHAR(100) NOT NULL,
        email VARCHAR(150) UNIQUE NOT NULL,
        mot_de_passe TEXT NOT NULL,
        role VARCHAR(50) NOT NULL DEFAULT 'intervenant',
        actif BOOLEAN DEFAULT true,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      )
    `);
    console.log('Table utilisateurs OK');

    await pool.query(`
      ALTER TABLE intervenants ADD COLUMN IF NOT EXISTS utilisateur_id INTEGER REFERENCES utilisateurs(id) ON DELETE SET NULL
    `);
    console.log('Colonne utilisateur_id dans intervenants OK');

    const hash = await bcrypt.hash('Admin1234!', 10);
    await pool.query(`
      INSERT INTO utilisateurs (nom, email, mot_de_passe, role)
      VALUES ('Administrateur', 'admin@ekajy.fr', $1, 'editeur')
      ON CONFLICT (email) DO NOTHING
    `, [hash]);
    console.log('Compte admin cree : admin@ekajy.fr / Admin1234!');

    process.exit(0);
  } catch (err) {
    console.error('Erreur:', err.message);
    process.exit(1);
  }
}

setup();
