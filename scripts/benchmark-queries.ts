import 'dotenv/config'
import pg from 'pg'

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL
const pool = new pg.Pool({ connectionString })

async function runBenchmarks() {
  console.log('--- PostgreSQL Performance Benchmarks (EXPLAIN ANALYZE BUFFERS) ---')

  const benchmarks = [
    {
      name: 'Query 1: Point-in-time Currency Exchange Rate Retrieval',
      sql: `
        EXPLAIN (ANALYZE, BUFFERS)
        SELECT id, rate, effective_from, effective_to 
        FROM currency_rates
        WHERE from_currency_id = 1 
          AND to_currency_id = 2 
          AND rate_type = 'SPOT'
          AND effective_from <= '2025-06-15'::DATE
          AND (effective_to IS NULL OR effective_to > '2025-06-15'::DATE)
        ORDER BY effective_from DESC
        LIMIT 1;
      `,
    },
    {
      name: 'Query 2: Point-in-time Tax Rate Retrieval',
      sql: `
        EXPLAIN (ANALYZE, BUFFERS)
        SELECT id, rate, effective_from, effective_to
        FROM tax_rates
        WHERE tax_id = 1
          AND effective_from <= '2025-06-15'::DATE
          AND (effective_to IS NULL OR effective_to > '2025-06-15'::DATE)
        ORDER BY effective_from DESC
        LIMIT 1;
      `,
    },
    {
      name: 'Query 3: Warehouse Location Tree with Parent-Warehouse Composite Index',
      sql: `
        EXPLAIN (ANALYZE, BUFFERS)
        WITH RECURSIVE location_tree AS (
          SELECT id, warehouse_id, parent_location_id, location_code, 1 AS depth
          FROM warehouse_locations
          WHERE warehouse_id = 1 AND parent_location_id IS NULL
          UNION ALL
          SELECT child.id, child.warehouse_id, child.parent_location_id, child.location_code, parent.depth + 1
          FROM warehouse_locations child
          JOIN location_tree parent 
            ON child.parent_location_id = parent.id 
           AND child.warehouse_id = parent.warehouse_id
        )
        SELECT * FROM location_tree;
      `,
    },
    {
      name: 'Query 4: Category Base Unit Lookup via Partial Unique Index',
      sql: `
        EXPLAIN (ANALYZE, BUFFERS)
        SELECT id, code, factor_to_base
        FROM units_of_measure
        WHERE category_id = 2 AND is_base_unit = true;
      `,
    },
    {
      name: 'Query 5: Branch Hierarchy Lookup for Company',
      sql: `
        EXPLAIN (ANALYZE, BUFFERS)
        SELECT id, company_id, branch_code, name, parent_branch_id
        FROM branches
        WHERE company_id = 1
        ORDER BY name ASC;
      `,
    },
  ]

  for (const b of benchmarks) {
    console.log(`\n==================================================`)
    console.log(b.name)
    console.log(`==================================================`)
    try {
      const res = await pool.query(b.sql)
      res.rows.forEach((r) => console.log(r['QUERY PLAN']))
    } catch (err: any) {
      console.error(`Error executing ${b.name}:`, err.message)
    }
  }

  await pool.end()
  console.log('\n✅ All query performance benchmarks completed!')
}

runBenchmarks()

