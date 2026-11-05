import 'dotenv/config'
import fs from 'node:fs'
import pg from 'pg'

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL
const pool = new pg.Pool({ connectionString })

async function run() {
  try {
    const files = process.argv.slice(2).length > 0
      ? process.argv.slice(2)
      : [
          'prisma/migrations/20261105000000_inventory_items_tracking_foundation/migration.sql',
          'prisma/migrations/20261105000001_inventory_items_rls/migration.sql',
        ]

    for (const file of files) {
      console.log(`Running migration: ${file}...`)
      const sql = fs.readFileSync(file, 'utf8')
      await pool.query(sql)
      console.log(`✓ Executed ${file}`)
    }

    const res = await pool.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
        AND table_name LIKE 'inventory_%'
      ORDER BY table_name;
    `)
    console.log(`Verified ${res.rows.length} inventory tables created:`)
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
