/**
 * Supabase Storage Bucket Initialization Script for Inventory Compliance Documents
 * Feature: 006-inventory-items-tracking
 */

import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'

const BUCKET_NAME = 'inventory-documents'

export async function ensureInventoryStorageBucket() {
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    console.warn('Supabase credentials not found in environment; skipping bucket check.')
    return { initialized: false, bucket: BUCKET_NAME }
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  })

  const { data: buckets, error: listError } = await supabase.storage.listBuckets()
  if (listError) {
    console.warn(`Could not list Supabase storage buckets: ${listError.message}`)
    return { initialized: false, bucket: BUCKET_NAME, error: listError.message }
  }

  const exists = buckets?.some((b) => b.name === BUCKET_NAME || b.id === BUCKET_NAME)
  if (!exists) {
    const { error: createError } = await supabase.storage.createBucket(BUCKET_NAME, {
      public: false,
      fileSizeLimit: 25 * 1024 * 1024, // 25 MB limit
      allowedMimeTypes: [
        'application/pdf',
        'image/png',
        'image/jpeg',
        'image/webp',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ],
    })
    if (createError) {
      console.warn(`Could not create bucket ${BUCKET_NAME}: ${createError.message}`)
      return { initialized: false, bucket: BUCKET_NAME, error: createError.message }
    }
    console.log(`✓ Created private Supabase Storage bucket: ${BUCKET_NAME}`)
  } else {
    console.log(`✓ Private Supabase Storage bucket '${BUCKET_NAME}' already exists`)
  }

  return { initialized: true, bucket: BUCKET_NAME }
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}`) {
  ensureInventoryStorageBucket()
    .then((res) => {
      console.log('Storage initialization result:', res)
    })
    .catch((err) => {
      console.error('Storage initialization error:', err)
      process.exit(1)
    })
}

