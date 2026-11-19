/**
 * Supabase Storage Bucket Initialization Script for Proof of Delivery Documents & Media
 * Feature: 020-fulfillment-shipment-management
 */

import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

const BUCKET_NAME = 'pod-documents';

export async function ensureFulfillmentStorageBucket() {
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.warn('Supabase credentials not found in environment; skipping bucket check.');
    return { initialized: false, bucket: BUCKET_NAME };
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  const { data: buckets, error: listError } = await supabase.storage.listBuckets();
  if (listError) {
    console.warn(`Could not list Supabase storage buckets: ${listError.message}`);
    return { initialized: false, bucket: BUCKET_NAME, error: listError.message };
  }

  const exists = buckets?.some((b) => b.name === BUCKET_NAME || b.id === BUCKET_NAME);
  if (!exists) {
    const { error: createError } = await supabase.storage.createBucket(BUCKET_NAME, {
      public: false, // Strictly private for customer signature & photo protection
      fileSizeLimit: 15 * 1024 * 1024, // 15 MB limit
      allowedMimeTypes: [
        'image/png',
        'image/jpeg',
        'image/webp',
        'application/pdf',
      ],
    });
    if (createError) {
      console.warn(`Could not create bucket ${BUCKET_NAME}: ${createError.message}`);
      return { initialized: false, bucket: BUCKET_NAME, error: createError.message };
    }
    console.log(`✓ Created private Supabase Storage bucket: ${BUCKET_NAME}`);
  } else {
    console.log(`✓ Private Supabase Storage bucket '${BUCKET_NAME}' already exists`);
  }

  return { initialized: true, bucket: BUCKET_NAME };
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}`) {
  ensureFulfillmentStorageBucket()
    .then((res) => {
      console.log('Fulfillment storage initialization result:', res);
    })
    .catch((err) => {
      console.error('Fulfillment storage initialization error:', err);
      process.exit(1);
    });
}
