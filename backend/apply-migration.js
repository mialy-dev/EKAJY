const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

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

const migrationFile = process.argv[2] || 'migration-maitre-ouvrage-statut.sql';
const migrationPath = path.resolve(__dirname, 'config', migrationFile);
if (!fs.existsSync(migrationPath)) {
  console.error(`Migration introuvable : ${migrationPath}`);
  process.exit(1);
}
const migrationSQL = fs.readFileSync(migrationPath, 'utf8');

(async () => {
  try {
    console.log('🔄 Testing database connection...');
    const testResult = await pool.query('SELECT NOW()');
    console.log('✅ Connection successful!');
    console.log('   Server time:', testResult.rows[0].now);
    
    console.log('\n📝 Executing migration...');
    console.log('━'.repeat(50));
    
    // Split by semicolon and execute each statement
    const statements = migrationSQL
      .split(';')
      .map(stmt => stmt.trim())
      .filter(stmt => stmt.length > 0);
    
    for (const statement of statements) {
      console.log(`\n→ ${statement.substring(0, 80)}${statement.length > 80 ? '...' : ''}`);
      await pool.query(statement);
      console.log('  ✓ Executed');
    }
    
    console.log('\n' + '━'.repeat(50));
    console.log('✅ Migration applied successfully!');
    
  } catch (err) {
    console.error('\n❌ Migration failed:');
    console.error('   Error:', err.message);
    if (err.detail) console.error('   Detail:', err.detail);
    if (err.hint) console.error('   Hint:', err.hint);
    process.exit(1);
  } finally {
    await pool.end();
  }
})();
