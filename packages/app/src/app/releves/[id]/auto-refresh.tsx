'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

/**
 * Re-reads the relevé every couple of seconds, which is how the progression
 * advances: the crawl writes where it is, and this page comes back to look. The
 * component is only rendered while the relevé is en attente or en cours, so the
 * polling stops of its own accord when the rapport appears.
 */
const EVERY = 2000

export function AutoRefresh() {
  const router = useRouter()

  useEffect(() => {
    const timer = setInterval(() => router.refresh(), EVERY)
    return () => clearInterval(timer)
  }, [router])

  return null
}
