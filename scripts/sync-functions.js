import fs from 'node:fs'
import path from 'node:path'

const sourceDir = path.resolve(process.cwd(), 'supabase/functions')
const targetDir =
  process.env.SUPABASE_FUNCTIONS_TARGET_DIR ||
  'E:/docker-self-host/supabase-docker/projects/inventory/volumes/functions'

if (!fs.existsSync(sourceDir)) {
  console.error(`Source directory does not exist: ${sourceDir}`)
  process.exit(1)
}

if (!fs.existsSync(targetDir)) {
  console.error(`Target directory does not exist: ${targetDir}`)
  process.exit(1)
}

console.log(`Syncing edge functions from ${sourceDir} to ${targetDir}...`)

fs.cpSync(sourceDir, targetDir, { recursive: true, force: true })

console.log('Edge functions synced successfully!')

