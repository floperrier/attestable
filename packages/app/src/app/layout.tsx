import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { IBM_Plex_Mono, Instrument_Sans } from 'next/font/google'
import Link from 'next/link'
import '../globals.css'

const sans = Instrument_Sans({ subsets: ['latin'], variable: '--font-instrument-sans' })
const mono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-plex-mono',
})

export const metadata: Metadata = {
  title: 'Attestable — analyse RGAA gratuite',
  description:
    'Le relevé automatisé des non-conformités RGAA de votre site, rattachées aux critères numérotés du référentiel.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" className={`${sans.variable} ${mono.variable}`}>
      <body className="flex min-h-dvh flex-col bg-surface font-sans text-text antialiased">
        <header className="border-b border-line bg-white">
          <div className="mx-auto flex max-w-3xl items-center px-6 py-4">
            <Link href="/" className="flex items-center gap-2.5 rounded-sm">
              <span
                aria-hidden="true"
                className="flex size-7 items-center justify-center rounded-[7px] bg-brand text-[13px] font-bold tracking-tighter text-white"
              >
                A
              </span>
              <span className="text-[15px] font-semibold tracking-tight">
                Attestable<span className="text-text-tertiary"> FR</span>
              </span>
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-10">{children}</main>

        {/* ADR-0002: the product never concludes to conformity, and says so on
            every screen rather than on the finished relevé alone. */}
        <footer className="border-t border-line px-6 py-6">
          <p className="mx-auto max-w-3xl text-[12.5px] leading-relaxed text-text-tertiary">
            Constat automatisé, et non un audit : seul l’examen humain des 106 critères RGAA peut
            conclure à la conformité d’un site.
          </p>
        </footer>
      </body>
    </html>
  )
}
