import { useState } from 'react'
import { api } from '../api'
import type { User } from '../types'

export function AuthScreen({ onAuthed }: { onAuthed: (user: User) => void }) {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const user = mode === 'login' ? await api.login(email, password) : await api.signup(email, password)
      onAuthed(user)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex h-full items-center justify-center bg-black bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.07)_0%,transparent_58%)] px-5">
      <div className="fade-up w-full max-w-[25rem]">
        <h1 className="mb-4 text-center text-[clamp(32px,7vw,48px)] font-extralight tracking-[0.42em] text-white">
          THOUGHTVERSE
        </h1>
        <p className="microlabel mb-14 text-center !text-[11px]">
          your thoughts, as their own universe
        </p>
        <form onSubmit={submit} className="space-y-7">
          <input
            type="email"
            required
            placeholder="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full border-b border-white/20 bg-transparent px-1 py-3.5 text-[18px] font-light text-white placeholder-white/30 outline-none transition-colors focus:border-white/70"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full border-b border-white/20 bg-transparent px-1 py-3.5 text-[18px] font-light text-white placeholder-white/30 outline-none transition-colors focus:border-white/70"
          />
          {error && <p className="text-[15px] text-white/55">{error}</p>}
          <button
            disabled={busy}
            className="!mt-11 w-full bg-white py-4 text-[14px] font-semibold uppercase tracking-[0.22em] text-black transition-opacity hover:opacity-85 disabled:opacity-40"
          >
            {busy ? '…' : mode === 'login' ? 'SIGN IN' : 'CREATE ACCOUNT'}
          </button>
        </form>
        <button
          onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}
          className="group mt-9 w-full text-center text-[15px] font-light text-white/46 transition-colors hover:text-white"
        >
          <span>{mode === 'login' ? 'New here?' : 'Already have an account?'}</span>
          <span className="ml-2 border-b border-white/20 pb-1 text-white/78 transition-colors group-hover:border-white/70 group-hover:text-white">
            {mode === 'login' ? 'Create your universe' : 'Sign in'}
          </span>
        </button>
        <p className="mt-14 text-center text-[12px] font-light leading-relaxed text-white/25">
          Your thoughts are encrypted at rest and never shared. Text is sent to an AI
          service (Nebius) only to sort it; voice audio to ElevenLabs only to transcribe
          it, then discarded.
        </p>
      </div>
    </div>
  )
}
