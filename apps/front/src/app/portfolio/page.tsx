import type { Metadata } from 'next'
import { PublicPortfolio } from '@/components/PublicPortfolio'

export const metadata: Metadata = {
  title: 'Bajour · Basler Rasterfilm – Portfolio',
  // Visible without sign-in, but not meant for search engines.
  robots: { index: false, follow: false }
}

// Server component: the public portfolio, no sign-in. Everything below runs in the browser.
export default function PortfolioPage() {
  return <PublicPortfolio />
}
