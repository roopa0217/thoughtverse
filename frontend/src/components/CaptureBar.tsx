import { useRef, useState } from 'react'
import { api } from '../api'

type MicState = 'idle' | 'recording' | 'transcribing'

export function CaptureBar({ onDumped }: { onDumped: () => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [mic, setMic] = useState<MicState>('idle')
  const [notice, setNotice] = useState<string | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])

  async function dump(content: string, source: 'text' | 'voice') {
    if (!content.trim()) return
    setBusy(true)
    setNotice(null)
    try {
      await api.dump(content.trim(), source)
      setText('')
      onDumped()
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not save that — try again')
    } finally {
      setBusy(false)
    }
  }

  async function toggleMic() {
    if (mic === 'recording') {
      recorderRef.current?.stop()
      return
    }
    setNotice(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream, { mimeType: 'audio/webm' })
      chunksRef.current = []
      recorder.ondataavailable = (e) => chunksRef.current.push(e.data)
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        setMic('transcribing')
        try {
          const blob = new Blob(chunksRef.current, { type: 'audio/webm' })
          const { text: transcript } = await api.transcribe(blob)
          await dump(transcript, 'voice')
        } catch (err) {
          setNotice(err instanceof Error ? err.message : 'Transcription failed — type it instead')
        } finally {
          setMic('idle')
        }
      }
      recorder.start()
      recorderRef.current = recorder
      setMic('recording')
    } catch {
      setNotice('Microphone unavailable — type your thought instead')
    }
  }

  return (
    <div className="pointer-events-auto w-full max-w-2xl px-4">
      {notice && (
        <p className="pane mb-3 px-4 py-2 text-center text-[15px] text-white/60">{notice}</p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void dump(text, 'text')
        }}
        className="pane flex items-center gap-1 rounded-[14px] p-1.5 shadow-[0_0_60px_rgba(255,255,255,0.06)]"
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="What's on your mind?"
          className="flex-1 rounded-[10px] bg-transparent px-4 py-2.5 text-[17px] font-light text-white placeholder-white/30 outline-none"
          disabled={busy || mic !== 'idle'}
        />
        <button
          type="button"
          onClick={toggleMic}
          disabled={busy || mic === 'transcribing'}
          title={mic === 'recording' ? 'Stop recording' : 'Speak your thought'}
          className={`rounded-[10px] px-3.5 py-2.5 text-base transition-colors ${
            mic === 'recording'
              ? 'breathe bg-white text-black'
              : 'text-white/50 hover:text-white'
          }`}
        >
          {mic === 'transcribing' ? '…' : mic === 'recording' ? '■' : '⏺'}
        </button>
        <button
          disabled={busy || !text.trim() || mic !== 'idle'}
          className="rounded-[10px] bg-white px-6 py-2.5 text-[15px] font-medium tracking-wide text-black transition-opacity hover:opacity-85 disabled:opacity-25"
        >
          Add thought
        </button>
      </form>
    </div>
  )
}
