const { Pool } = require('pg');

const databaseUrl = process.env.DATABASE_URL || 'postgresql://ekajy_user:5iCOVXkZm3tDBAFyE9ijovRFqd9yoh4B@dpg-d9m582r7uimc739kh8q0-a.oregon-postgres.render.com/ekajy';

const pool = new Pool({
  connectionString: databaseUrl,
  ssl: {
    rejectUnauthorized: false
  }
});

(async () => {
  try {
    console.log('🔍 Checking zones table structure and data...\n');
    
    // Check table structure
    const columnsResult = await pool.query(`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_name = 'zones'
      ORDER BY ordinal_position
    `);
    
    console.log('📋 Table structure:');
    columnsResult.rows.forEach(col => {
      const nullable = col.is_nullable === 'YES' ? '(nullable)' : '(NOT NULL)';
      console.log(`   • ${col.column_name}: ${col.data_type} ${nullable}`);
    });
    
    // Check data
    console.log('\n📊 Data summary:');
    const dataResult = await pool.query(`
      SELECT 
        COUNT(*) as total_zones,
        COUNT(numero_lot) as zones_with_numero_lot,
        COUNT(CASE WHEN numero_lot IS NULL THEN 1 END) as zones_with_null_numero_lot
      FROM zones
    `);
    
    const { total_zones, zones_with_numero_lot, zones_with_null_numero_lot } = dataResult.rows[0];
    console.log(`   • Total zones: ${total_zones}`);
    console.log(`   • Zones with numero_lot: ${zones_with_numero_lot}`);
    console.log(`   • Zones with NULL numero_lot: ${zones_with_null_numero_lot}`);
    
    // Show sample data
    if (total_zones > 0) {
      console.log('\n📄 Sample zones (first 5):');
      const sampleResult = await pool.query(`
        SELECT id, numero, numero_lot, typologie, plan_id
        FROM zones
        LIMIT 5
      `);
      
      sampleResult.rows.forEach((row, idx) => {
        console.log(`   ${idx + 1}. ID:${row.id} | numero:${row.numero} | numero_lot:${row.numero_lot} | type:${row.typologie}`);
      });
    }
    
    console.log('\n✅ Database check complete!');
    
  } catch (err) {
    console.error('❌ Check failed:', err.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
})();
