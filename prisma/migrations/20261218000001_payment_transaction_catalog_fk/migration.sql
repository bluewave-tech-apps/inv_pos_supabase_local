DO $$
DECLARE
  rec RECORD;
  has_pm_table BOOLEAN;
  has_company_id BOOLEAN;
  fk_exists BOOLEAN;
BEGIN
  FOR rec IN
    SELECT table_schema
    FROM information_schema.tables
    WHERE table_name = 'payment_transactions'
      AND table_type = 'BASE TABLE'
      AND (table_schema = 'public' OR table_schema LIKE 'tenant_%')
    ORDER BY table_schema
  LOOP
    SELECT EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = rec.table_schema
        AND table_name = 'payment_transactions'
        AND column_name = 'company_id'
    ) INTO has_company_id;

    CONTINUE WHEN NOT has_company_id;

    EXECUTE format(
      'ALTER TABLE %I.payment_transactions ADD COLUMN IF NOT EXISTS payment_method_id UUID NULL',
      rec.table_schema
    );

    SELECT EXISTS (
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = rec.table_schema
        AND table_name = 'payment_methods'
        AND table_type = 'BASE TABLE'
    ) INTO has_pm_table;

    IF has_pm_table THEN
      SELECT EXISTS (
        SELECT 1
        FROM pg_constraint c
        JOIN pg_namespace n ON n.oid = c.connamespace
        WHERE n.nspname = rec.table_schema
          AND c.conname = 'payment_transactions_payment_method_id_fkey'
      ) INTO fk_exists;

      IF NOT fk_exists THEN
        EXECUTE format(
          'ALTER TABLE %I.payment_transactions ADD CONSTRAINT payment_transactions_payment_method_id_fkey FOREIGN KEY (payment_method_id) REFERENCES %I.payment_methods(id) ON DELETE SET NULL ON UPDATE CASCADE',
          rec.table_schema,
          rec.table_schema
        );
      END IF;
    END IF;

    EXECUTE format(
      'CREATE INDEX IF NOT EXISTS payment_transactions_company_id_payment_method_id_idx ON %I.payment_transactions (company_id, payment_method_id)',
      rec.table_schema
    );
  END LOOP;
END $$;
