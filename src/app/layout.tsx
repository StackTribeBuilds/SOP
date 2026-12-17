import type { Metadata } from 'next'
import { Karla } from 'next/font/google'
import './globals.css'
import { Providers } from '@/components/layout/providers'

// Body text. Headings and figures use Satoshi (Fontshare, free for commercial use),
// which isn't on Google Fonts, so it's loaded from Fontshare's stylesheet below.
const karla = Karla({
  subsets: ['latin'],
  variable: '--font-karla',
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
      <head>
        <link rel="preconnect" href="https://api.fontshare.com" crossOrigin="" />
        <link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=satoshi@500,700,900&display=swap" />
      </head>
      <body className={karla.variable}>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
