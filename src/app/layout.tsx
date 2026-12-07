import type { Metadata } from 'next'
import { Anton, Archivo } from 'next/font/google'
import './globals.css'
import { Providers } from '@/components/layout/providers'

const archivo = Archivo({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-archivo',
  display: 'swap',
})

// Headings and big figures use a heavy condensed display face, slanted like a poster
const anton = Anton({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-anton',
  display: 'swap',
})

export const metadata: Metadata = {
  title: { default: 'StackTribe OS', template: '%s · StackTribe OS' },
  description: 'Sales, delivery and money for StackTribe, run by the Operating System Bible',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className={`${archivo.variable} ${anton.variable}`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
