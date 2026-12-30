-- Reusable, idempotent, tenant-parameterized Foundation UoM seed script
-- Usage:
--   psql -U postgres -d inventory -v target_schema=tenant_messi_trade_ec57cf_659d3737 -f prisma/seeds/seed-tenant-units-of-measure.sql
--   (Docker)
--   docker cp prisma/seeds/seed-tenant-units-of-measure.sql supabase-inventory-db:/tmp/seed-tenant-units-of-measure.sql
--   docker exec supabase-inventory-db psql -U postgres -d inventory -v target_schema=tenant_messi_trade_ec57cf_659d3737 -f /tmp/seed-tenant-units-of-measure.sql
--
-- Behavior:
--   - Inserts the 6 Foundation unit categories and 19 units (English names, matching scripts/seed-foundation.ts).
--   - Never modifies or deletes existing rows (ON CONFLICT DO NOTHING).
--   - If 'KG' already belongs to a different category (e.g. legacy 'WEIGHT'), inserts the MASS base unit using UN/CEFACT code 'KGM'.

\set ON_ERROR_STOP on

\if :{?target_schema}
\else
  \echo 'ERROR: Missing required psql variable -v target_schema=<schema_name>'
  \quit 1
\endif

BEGIN;

SELECT set_config('app.target_schema', :'target_schema', true);

DO $$
DECLARE
  v_schema text := current_setting('app.target_schema');
  v_kg_category_code text;
  v_mass_base_code text := 'KG';
  v_cats_before bigint;
  v_cats_after bigint;
  v_uoms_before bigint;
  v_uoms_after bigint;
  v_cat record;
  v_unit record;
BEGIN
  -- 1. Validate target schema and required tables
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.schemata WHERE schema_name = v_schema
  ) THEN
    RAISE EXCEPTION 'Target schema "%" does not exist', v_schema;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = v_schema AND table_name = 'unit_categories'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = v_schema AND table_name = 'units_of_measure'
  ) THEN
    RAISE EXCEPTION 'Schema "%" is missing unit_categories or units_of_measure table', v_schema;
  END IF;

  -- Scope search_path locally to the target schema only for this transaction
  PERFORM set_config('search_path', format('%I', v_schema), true);

  SELECT count(*) INTO v_cats_before FROM unit_categories;
  SELECT count(*) INTO v_uoms_before FROM units_of_measure;

  -- 2. Seed the 6 Foundation unit categories (skip existing codes)
  FOR v_cat IN
    SELECT * FROM (VALUES
      ('COUNT',  'Item Discrete Count'),
      ('MASS',   'Mass & Weight'),
      ('LENGTH', 'Length & Distance'),
      ('VOLUME', 'Liquid & Solid Volume'),
      ('AREA',   'Surface Area'),
      ('TIME',   'Time Duration')
    ) AS t(code, name)
  LOOP
    INSERT INTO unit_categories (code, name, is_active)
    VALUES (v_cat.code, v_cat.name, true)
    ON CONFLICT (code) DO NOTHING;
  END LOOP;

  -- 3. Resolve MASS base unit code: use 'KGM' only if 'KG' already belongs to a non-MASS category
  SELECT c.code INTO v_kg_category_code
  FROM units_of_measure u
  JOIN unit_categories c ON c.id = u.category_id
  WHERE u.code = 'KG';

  IF v_kg_category_code IS NOT NULL AND v_kg_category_code <> 'MASS' THEN
    v_mass_base_code := 'KGM';
    RAISE NOTICE 'Existing code KG belongs to category "%" — using UN/CEFACT code KGM for MASS base unit.', v_kg_category_code;
  END IF;

  -- 4. Seed the 19 Foundation units of measure (base units first, skip any code or base-unit conflict)
  FOR v_unit IN
    SELECT * FROM (VALUES
      -- COUNT
      ('COUNT',  'PCS',            'Piece',             'pcs', true,  1.000000000000::numeric(24,12), 0::smallint),
      ('COUNT',  'DOZEN',          'Dozen (12 pcs)',    'dz',  false, 12.000000000000::numeric(24,12), 0::smallint),
      -- MASS
      ('MASS',   v_mass_base_code, 'Kilogram',          'kg',  true,  1.000000000000::numeric(24,12), 3::smallint),
      ('MASS',   'G',              'Gram',              'g',   false, 0.001000000000::numeric(24,12), 3::smallint),
      ('MASS',   'MG',             'Milligram',         'mg',  false, 0.000001000000::numeric(24,12), 3::smallint),
      ('MASS',   'TON',            'Metric Ton',        't',   false, 1000.000000000000::numeric(24,12), 3::smallint),
      -- LENGTH
      ('LENGTH', 'M',              'Meter',             'm',   true,  1.000000000000::numeric(24,12), 3::smallint),
      ('LENGTH', 'CM',             'Centimeter',        'cm',  false, 0.010000000000::numeric(24,12), 2::smallint),
      ('LENGTH', 'MM',             'Millimeter',        'mm',  false, 0.001000000000::numeric(24,12), 2::smallint),
      ('LENGTH', 'KM',             'Kilometer',         'km',  false, 1000.000000000000::numeric(24,12), 3::smallint),
      -- VOLUME
      ('VOLUME', 'L',              'Liter',             'L',   true,  1.000000000000::numeric(24,12), 3::smallint),
      ('VOLUME', 'ML',             'Milliliter',        'mL',  false, 0.001000000000::numeric(24,12), 3::smallint),
      ('VOLUME', 'M3',             'Cubic Meter',       'm³',  false, 1000.000000000000::numeric(24,12), 3::smallint),
      -- AREA
      ('AREA',   'M2',             'Square Meter',      'm²',  true,  1.000000000000::numeric(24,12), 2::smallint),
      ('AREA',   'CM2',            'Square Centimeter', 'cm²', false, 0.000100000000::numeric(24,12), 2::smallint),
      -- TIME
      ('TIME',   'SEC',            'Second',            's',   true,  1.000000000000::numeric(24,12), 0::smallint),
      ('TIME',   'MIN',            'Minute',            'min', false, 60.000000000000::numeric(24,12), 0::smallint),
      ('TIME',   'HR',             'Hour',              'h',   false, 3600.000000000000::numeric(24,12), 0::smallint),
      ('TIME',   'DAY',            'Day',               'd',   false, 86400.000000000000::numeric(24,12), 0::smallint)
    ) AS t(category_code, code, name, symbol, is_base_unit, factor_to_base, decimal_places)
  LOOP
    INSERT INTO units_of_measure (
      category_id, code, name, symbol, is_base_unit, factor_to_base, decimal_places, is_active
    )
    SELECT
      c.id, v_unit.code, v_unit.name, v_unit.symbol, v_unit.is_base_unit, v_unit.factor_to_base, v_unit.decimal_places, true
    FROM unit_categories c
    WHERE c.code = v_unit.category_code
    ON CONFLICT DO NOTHING;
  END LOOP;

  SELECT count(*) INTO v_cats_after FROM unit_categories;
  SELECT count(*) INTO v_uoms_after FROM units_of_measure;

  RAISE NOTICE 'Schema "%": unit_categories % -> % (+%), units_of_measure % -> % (+%)',
    v_schema, v_cats_before, v_cats_after, v_cats_after - v_cats_before,
    v_uoms_before, v_uoms_after, v_uoms_after - v_uoms_before;
END $$;

COMMIT;
