export interface SeoMetaProps {
  title?: string
  description?: string
  keywords?: string[]
  canonical?: string
  ogImage?: string
  noIndex?: boolean
}

const DEFAULT_TITLE = 'Inventory & POS Operations Platform'
const DEFAULT_DESCRIPTION =
  'High-density, real-time inventory management and point-of-sale platform with event-driven architecture and operations scheduling.'
const DEFAULT_OG_IMAGE = '/og-image.png'

export function generateSeoMeta({
  title,
  description = DEFAULT_DESCRIPTION,
  keywords = ['inventory', 'pos', 'restaurant', 'supabase', 'retail', 'management'],
  canonical,
  ogImage = DEFAULT_OG_IMAGE,
  noIndex = false,
}: SeoMetaProps = {}) {
  const fullTitle = title ? `${title} | Inventory & POS` : DEFAULT_TITLE

  return [
    { title: fullTitle },
    { name: 'description', content: description },
    { name: 'keywords', content: keywords.join(', ') },
    { property: 'og:title', content: fullTitle },
    { property: 'og:description', content: description },
    { property: 'og:type', content: 'website' },
    { property: 'og:image', content: ogImage },
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: fullTitle },
    { name: 'twitter:description', content: description },
    { name: 'twitter:image', content: ogImage },
    ...(canonical ? [{ rel: 'canonical', href: canonical }] : []),
    ...(noIndex ? [{ name: 'robots', content: 'noindex, nofollow' }] : []),
  ]
}
