const { Pool, types } = require('pg');

// Retourner les colonnes DATE comme string 'YYYY-MM-DD' sans conversion UTC
types.setTypeParser(1082, val => val);

const pool = new Pool(
  process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } }
    : {
        host: process.env.DB_HOST || 'localhost',
        port: process.env.DB_PORT || 5432,
        database: process.env.DB_NAME || 'ekajy',
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD || 'postgres',
      }
);

pool.on('connect', (client) => {
  client.query("SET client_encoding = 'UTF8'");
  console.log('PostgreSQL connecté avec succès');
});

// Normalise les statuts NULL au démarrage
pool.query(`
  UPDATE projets  SET statut = 'remarques_localisation' WHERE statut IS NULL;
  UPDATE constats SET statut = 'Prêt'    WHERE statut IS NULL;
`).catch(() => {});

pool.on('error', (err) => {
  console.error('Erreur PostgreSQL:', err);
});

module.exports = pool;
