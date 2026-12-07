'use client'

import { useEffect, useState } from 'react'
import { signIn, signOut } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

// The 9 Gates (OS Bible §1.4): every project passes them in this order
const GATES = ['Lead', 'Qualified', 'Won', 'Kickoff', 'Development', 'Change', 'Milestone', 'Launch', 'Closure']

export function LoginForm({ sessionExpired }: { sessionExpired: boolean }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  // A cookie for an account this server doesn't know (or a deactivated one) is cleared,
  // so signing in starts clean
  useEffect(() => {
    if (sessionExpired) signOut({ redirect: false })
  }, [sessionExpired])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    const result = await signIn('credentials', { email, password, redirect: false })

    if (result?.error) {
      setLoading(false)
      setError('That email and password don’t match an active account.')
    } else {
      router.push('/dashboard')
      router.refresh()
    }
  }

  return (
    <div className="grid min-h-screen gap-6 bg-canvas p-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:p-6">
      {/* Brand panel: what this system exists to protect */}
      <aside className="relative hidden flex-col justify-between overflow-hidden rounded-3xl border-2 border-ink bg-ink p-12 text-white shadow-[6px_6px_0_0_var(--primary)] lg:flex">
        <div className="flex items-center gap-3">
          <Image src="/logo.jpg" alt="" width={38} height={38} className="rounded-lg border-2 border-sun object-cover" />
          <span className="display text-[26px]">StackTribe <span className="text-sun">OS</span></span>
        </div>

        <div className="max-w-[30rem]">
          <p className="display text-[84px] leading-[0.95] text-white">
            <span className="block">Revenue</span>
            <span className="block"><span className="text-sun">≠</span> Cash</span>
            <span className="block"><span className="text-sun">≠</span> <span className="text-sun">Profit</span></span>
          </p>
          <p className="mt-6 max-w-[34ch] text-[15px] leading-relaxed text-white/75">
            One place to run sales, delivery and money the way the Operating System Bible says, every day.
          </p>
        </div>

        <ol className="grid grid-cols-3 gap-x-6 gap-y-3 border-t-2 border-white/15 pt-6 text-[13px]">
          {GATES.map((gate, i) => (
            <li key={gate} className="flex items-baseline gap-2">
              <span className="display text-base text-sun">{i + 1}</span>
              <span className="font-medium text-white/85">{gate}</span>
            </li>
          ))}
        </ol>
      </aside>

      {/* Sign-in */}
      <main className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-[24rem] rounded-3xl border-2 border-ink bg-sun p-8 shadow-[6px_6px_0_0_var(--ink)]">
          <div className="mb-10 flex items-center gap-3 lg:hidden">
            <Image src="/logo.jpg" alt="" width={34} height={34} className="rounded-lg border-2 border-ink object-cover" />
            <span className="display text-[24px]">StackTribe <span className="text-primary">OS</span></span>
          </div>

          <h1 className="display text-[44px]">Sign in</h1>
          <p className="mt-1.5 text-sm font-medium text-ink/75">Use your StackTribe work email.</p>

          {sessionExpired && (
            <p role="status" className="mt-6 rounded-lg border-2 border-ink bg-card px-3 py-2 text-sm font-medium">
              Your session ended or your account changed. Sign in again to continue.
            </p>
          )}

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@stacktribe.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-11"
                required
              />
            </div>
            {error && (
              <p role="alert" className="rounded-lg border-2 border-ink bg-bad px-3 py-2 text-sm font-semibold text-white">{error}</p>
            )}
            <Button type="submit" className="h-11 w-full text-[15px]" disabled={loading}>
              {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Signing in</> : 'Sign in'}
            </Button>
          </form>

          <p className="mt-8 text-xs font-medium text-ink/70">
            Forgot your password? Ask a founder to reset it for you.
          </p>
        </div>
      </main>
    </div>
  )
}
