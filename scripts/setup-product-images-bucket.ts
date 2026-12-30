/**
 * Supabase Storage Bucket Initialization Script for Product Images
 * Public bucket with strict 1 MB per-image limit and JPEG/PNG/WebP formats.
 */

import 'dotenv/config'
import { pathToFileURL } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const BUCKET_NAME = 'product-images'
const MAX_BYTES = 1024 * 1024 // 1 MB
const ALLOWED_MIMES = ['image/jpeg', 'image/png', 'image/webp']

export async function ensureProductImagesStorageBucket() {
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY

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
      public: true,
      fileSizeLimit: MAX_BYTES,
      allowedMimeTypes: ALLOWED_MIMES,
    })
    if (createError) {
      console.warn(`Could not create bucket ${BUCKET_NAME}: ${createError.message}`)
      return { initialized: false, bucket: BUCKET_NAME, error: createError.message }
    }
    console.log(`✓ Created public Supabase Storage bucket: ${BUCKET_NAME}`)
  } else {
    await supabase.storage.updateBucket(BUCKET_NAME, {
      public: true,
      fileSizeLimit: MAX_BYTES,
      allowedMimeTypes: ALLOWED_MIMES,
    })
    console.log(`✓ Public Supabase Storage bucket '${BUCKET_NAME}' already exists`)
  }

  return { initialized: true, bucket: BUCKET_NAME }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  ensureProductImagesStorageBucket()
    .then((res) => {
      console.log('Storage initialization result:', res)
    })
    .catch((err) => {
      console.error('Storage initialization error:', err)
      process.exit(1)
    })
}
