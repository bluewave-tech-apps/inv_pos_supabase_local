import 'dotenv/config'
import fs from 'node:fs'
import pg from 'pg'

const sql = fs.readFileSync('prisma/migrations/20261101000000_foundation_phases_a_to_e/migration.sql', 'utf8')
const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL
const pool = new pg.Pool({ connectionString })

async function run() {
  try {
    console.log('Running migration...')
    await pool.query(sql)
    console.log('Migration SQL executed successfully!')
    
    const res = await pool.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      ORDER BY table_name;
    `)
    console.log(`Verified ${res.rows.length} public tables created:`)
    res.rows.forEach((r, idx) => {
      console.log(`  ${idx + 1}. ${r.table_name}`)
    })
  } catch (err) {
    console.error('Migration error:', err)
    process.exit(1)
  } finally {
    await pool.end()
  }
}

run()

