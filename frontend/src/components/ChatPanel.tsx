import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import type { ChatMessage } from '../types'

const SUGGESTIONS = [
  'Plan my week around my goals',
  'What should I focus on today?',
  'Turn my worries into next steps',
  'What keeps coming back in my thoughts?',
]

/** Minimal markdown: **bold**, "- " bullets, blank-line paragraphs. */
function Rich({ text }: { text: string }) {
  const blocks = text.replace(/^#{1,4}\s*/gm, '').split(/\n{2,}/)
  return (
    <>
      {blocks.map((block, bi) => {
        const lines = block.split('\n')
        const isList = lines.every((l) => /^\s*[-*•]\s+/.test(l) || !l.trim())
        const renderInline = (s: string) =>
          s.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
            part.startsWith('**') && part.endsWith('**') ? (
              <strong key={i} className="font-semibold text-white">
                {part.slice(2, -2)}
              </strong>
            ) : (
              part
            ),
          )
        if (isList) {
          return (
            <ul key={bi} className="mb-3 space-y-1.5 last:mb-0">
              {lines
                .filter((l) => l.trim())
                .map((l, li) => (
                  <li key={li} className="flex gap-2.5">
                    <span className="mt-[7px] h-[3px] w-[3px] shrink-0 rounded-full bg-white/60" />
                    <span>{renderInline(l.replace(/^\s*[-*•]\s+/, ''))}</span>
                  </li>
                ))}
            </ul>
          )
        }
        return (
          <p key={bi} className="mb-3 last:mb-0">
            {renderInline(block)}
          </p>
        )
      })}
    </>
  )
}

export function ChatPanel({
  open,
  onClose,
  userName,
}: {
  open: boolean
  onClose: () => void
  userName: string
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, busy])

  async function send(content: string) {
    const text = content.trim()
    if (!text || busy) return
    const next: ChatMessage[] = [...messages, { role: 'user', content: text }]
    setMessages(next)
    setInput('')
    setError(null)
    setBusy(true)
    try {
      const { reply } = await api.chat(next)
      setMessages([...next, { role: 'assistant', content: reply }])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The companion is unreachable — try again.')
    } finally {
      setBusy(false)
    }
  }

  if (!open) return null

  return (
    <div className="slide-in pointer-events-auto fixed bottom-0 right-0 top-0 z-40 flex w-full max-w-[460px] flex-col border-l border-white/18 bg-[radial-gradient(circle_at_18%_0%,rgba(255,255,255,0.09),transparent_34%),linear-gradient(180deg,rgba(12,12,12,0.98),rgba(0,0,0,0.96))] shadow-[-70px_0_140px_-18px_rgba(0,0,0,1),-18px_0_60px_rgba(255,255,255,0.045)] backdrop-blur-2xl before:pointer-events-none before:absolute before:bottom-0 before:left-0 before:top-0 before:w-px before:bg-gradient-to-b before:from-transparent before:via-white/35 before:to-transparent">
      <div className="relative flex items-center justify-between border-b border-white/12 bg-black/20 px-6 py-5 shadow-[0_18px_50px_-30px_rgba(255,255,255,0.25)]">
        <div>
          <p className="text-[14px] font-semibold uppercase tracking-[0.32em] text-white">
            ✦ Companion
          </p>
          <p className="mt-1.5 text-[14px] font-light text-white/40">
            {userName}
          </p>
        </div>
        <button
          onClick={onClose}
          aria-label="Close companion"
          className="flex h-8 w-8 items-center justify-center border border-white/10 text-white/50 transition-colors hover:border-white/30 hover:text-white"
        >
          ✕
        </button>
      </div>

      <div ref={scrollRef} className="relative flex-1 overflow-y-auto px-6 py-6">
        {messages.length === 0 && !busy && (
          <div className="fade-up rounded-[8px] border border-white/10 bg-white/[0.035] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
            <p className="mb-6 text-[15px] leading-relaxed text-white/50">
              I can see your sky. Ask me to shape your thoughts into priorities,
              action points, or a small plan.
            </p>
            <div className="space-y-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => void send(s)}
                  className="block w-full rounded-[6px] border border-white/10 bg-black/20 px-4 py-3 text-left text-[15px] text-white/70 shadow-[0_10px_30px_-24px_rgba(255,255,255,0.3)] transition-colors hover:border-white/35 hover:bg-white/[0.045] hover:text-white"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) =>
          m.role === 'user' ? (
            <div key={i} className="fade-up mb-5 flex justify-end">
              <p className="max-w-[85%] rounded-[7px] bg-white px-4 py-2.5 text-[15px] leading-relaxed text-black shadow-[0_12px_32px_-18px_rgba(255,255,255,0.5)]">
                {m.content}
              </p>
            </div>
          ) : (
            <div key={i} className="fade-up mb-5 rounded-[8px] border border-white/8 bg-white/[0.035] px-4 py-3 text-[15px] leading-relaxed text-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
              <Rich text={m.content} />
            </div>
          ),
        )}

        {busy && (
          <div className="mb-5 flex gap-1.5 pt-1">
            <span className="thinking-dot h-1.5 w-1.5 rounded-full bg-white/80" />
            <span className="thinking-dot h-1.5 w-1.5 rounded-full bg-white/80" />
            <span className="thinking-dot h-1.5 w-1.5 rounded-full bg-white/80" />
          </div>
        )}
        {error && <p className="mb-4 text-[15px] text-white/45">{error}</p>}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          void send(input)
        }}
        className="border-t border-white/12 bg-black/30 p-4 shadow-[0_-18px_50px_-36px_rgba(255,255,255,0.28)]"
      >
        <div className="flex items-center gap-2 rounded-[8px] border border-white/10 bg-white/[0.035] px-2 py-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask your universe…"
            className="flex-1 bg-transparent px-2 py-2 text-[15px] text-white placeholder-white/30 outline-none"
            disabled={busy}
          />
          <button
            disabled={busy || !input.trim()}
            className="rounded-[6px] bg-white px-4 py-2 text-[15px] font-medium text-black transition-opacity hover:opacity-85 disabled:opacity-25"
          >
            Send
          </button>
        </div>
      </form>
    </div>
  )
}
