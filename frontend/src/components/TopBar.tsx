import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api'
import type { Area, LifeArea } from '../types'

export function TopBar({
  userName,
  view,
  setView,
  search,
  setSearch,
  areas,
  onAreasChanged,
  focusedArea,
  setFocusedArea,
  calmMode,
  setCalmMode,
  onSignedOut,
  onConfigureAreas,
  brandHidden = false,
}: {
  userName: string
  view: 'sky' | 'list'
  setView: (v: 'sky' | 'list') => void
  search: string
  setSearch: (s: string) => void
  areas: Area[]
  onAreasChanged: () => void
  focusedArea: LifeArea | null
  setFocusedArea: (a: LifeArea | null) => void
  calmMode: boolean
  setCalmMode: (c: boolean) => void
  onSignedOut: () => void
  onConfigureAreas: () => void
  brandHidden?: boolean
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [addingArea, setAddingArea] = useState(false)
  const [newArea, setNewArea] = useState('')
  const [areaError, setAreaError] = useState<string | null>(null)
  const newAreaRef = useRef<HTMLInputElement>(null)
  const activeAreas = useMemo(() => areas.filter((area) => area.active), [areas])

  useEffect(() => {
    if (addingArea) newAreaRef.current?.focus()
  }, [addingArea])

  async function exportAll() {
    const data = await api.exportAll()
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'thoughtverse-export.json'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  async function deleteAccount() {
    await api.deleteAccount()
    onSignedOut()
  }

  async function signOut() {
    await api.logout()
    onSignedOut()
  }

  async function createArea() {
    const label = newArea.trim()
    if (!label) {
      setAddingArea(false)
      return
    }
    try {
      const area = await api.createArea(label)
      setNewArea('')
      setAddingArea(false)
      setAreaError(null)
      onAreasChanged()
      setFocusedArea(area.key)
    } catch (err) {
      setAreaError(err instanceof Error ? err.message : 'Could not create that area')
    }
  }

  async function toggleArea(area: Area) {
    await api.updateArea(area.key, { active: !area.active })
    if (focusedArea === area.key && area.active) setFocusedArea(null)
    onAreasChanged()
  }

  return (
    <div className="pointer-events-auto fixed left-0 right-0 top-0 z-20 flex items-center gap-6 bg-gradient-to-b from-black/95 via-black/60 to-transparent px-6 pb-7 pt-5">
      <span
        className={`text-[15px] font-semibold tracking-[0.45em] text-white ${brandHidden ? 'opacity-0' : ''}`}
      >
        THOUGHTVERSE
      </span>

      <div className="flex gap-5">
        {(['sky', 'list'] as const).map((v) => (
          <button
            key={v}
            onClick={() => setView(v)}
            className={`microlabel border-b pb-1 transition-colors ${
              view === v
                ? 'border-white/70 !text-white'
                : 'border-transparent hover:!text-white/80'
            }`}
          >
            {v}
          </button>
        ))}
      </div>

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="find a thought"
        className="w-52 border-b border-white/15 bg-transparent px-1 pb-1 text-[15px] font-light text-white placeholder-white/25 outline-none transition-colors focus:border-white/50"
      />

      {addingArea ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void createArea()
          }}
          className="flex items-center gap-2"
        >
          <input
            ref={newAreaRef}
            value={newArea}
            onChange={(e) => setNewArea(e.target.value)}
            onBlur={() => {
              if (!newArea.trim()) setAddingArea(false)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setNewArea('')
                setAddingArea(false)
                setAreaError(null)
              }
            }}
            maxLength={40}
            placeholder="new goal or life area…"
            className="w-44 border-b border-white/40 bg-transparent px-1 pb-1 text-[15px] font-light text-white placeholder-white/25 outline-none"
          />
          <button className="microlabel hover:!text-white">add</button>
          {areaError && <span className="text-[13px] text-white/50">{areaError}</span>}
        </form>
      ) : (
        <select
          value={focusedArea ?? ''}
          onChange={(e) => {
            const v = e.target.value
            if (v === '__new__') setAddingArea(true)
            else setFocusedArea((v || null) as LifeArea | null)
          }}
          className="border-b border-white/15 bg-transparent px-1 pb-1 text-[15px] font-light text-white/60 outline-none [&>option]:bg-black"
        >
          <option value="">whole sky</option>
          {activeAreas.map((a) => (
            <option key={a.key} value={a.key}>
              {a.builtin ? a.label : `✦ ${a.label}`}
            </option>
          ))}
          <option value="__new__">＋ new goal area…</option>
        </select>
      )}

      <div className="ml-auto flex items-center gap-5">
        <button
          onClick={() => setCalmMode(!calmMode)}
          className={`microlabel transition-colors hover:!text-white ${calmMode ? '!text-white' : ''}`}
          title="Stills all motion in the sky"
        >
          {calmMode ? '● calm' : '○ calm'}
        </button>
        <span
          title={userName}
          className="max-w-[12rem] truncate text-[14px] font-light text-white/72"
        >
          {userName}
        </span>
        <div className="relative">
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Menu"
            className="flex h-8 w-8 items-center justify-center border border-white/12 text-white/60 transition-colors hover:border-white/35 hover:text-white"
          >
            ⋯
          </button>
          {menuOpen && (
            <div className="pane fade-up absolute right-0 top-10 w-[22rem] p-2 shadow-[0_28px_90px_rgba(0,0,0,0.75)]">
              <div className="px-3 pb-3 pt-2">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <p className="microlabel !text-[10px]">Thought cloud areas</p>
                  <button
                    onClick={() => {
                      setAddingArea(true)
                      setMenuOpen(false)
                    }}
                    className="text-[13px] text-white/45 transition-colors hover:text-white"
                  >
                    + new
                  </button>
                </div>
                <p className="mb-3 text-[12px] leading-relaxed text-white/35">
                  Active areas appear as constellations. Off areas stay saved for
                  companion search and memory.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {areas.map((area) => (
                    <button
                      key={area.key}
                      onClick={() => void toggleArea(area)}
                      className={`rounded-full border px-3 py-1.5 text-[13px] transition-colors ${
                        area.active
                          ? area.builtin
                            ? 'border-white bg-white text-black'
                            : 'border-cyan-100/80 bg-cyan-100 text-black shadow-[0_0_24px_rgba(125,220,255,0.24)]'
                          : 'border-white/10 bg-white/[0.02] text-white/35 hover:border-white/25 hover:text-white/65'
                      }`}
                    >
                      {area.builtin ? area.label : `✦ ${area.label}`}
                    </button>
                  ))}
                </div>
              </div>
              <div className="my-1 border-t border-white/10" />
              <button
                onClick={() => {
                  setMenuOpen(false)
                  onConfigureAreas()
                }}
                className="w-full px-3 py-2.5 text-left text-[15px] text-white/80 transition-colors hover:bg-white/5 hover:text-white"
              >
                Configure areas
              </button>
              <button
                onClick={() => void exportAll()}
                className="w-full px-3 py-2.5 text-left text-[15px] text-white/80 transition-colors hover:bg-white/5 hover:text-white"
              >
                Export all thoughts (JSON)
              </button>
              <button
                onClick={() => void signOut()}
                className="w-full px-3 py-2.5 text-left text-[15px] text-white/80 transition-colors hover:bg-white/5 hover:text-white"
              >
                Sign out
              </button>
              <div className="my-1 border-t border-white/10" />
              {confirmDelete ? (
                <button
                  onClick={() => void deleteAccount()}
                  className="w-full px-3 py-2.5 text-left text-[15px] text-white transition-colors hover:bg-white/10"
                >
                  Really delete everything? This is final.
                </button>
              ) : (
                <button
                  onClick={() => setConfirmDelete(true)}
                  className="w-full px-3 py-2.5 text-left text-[15px] text-white/45 transition-colors hover:bg-white/5 hover:text-white/80"
                >
                  Delete account &amp; all thoughts
                </button>
              )}
              <p className="px-3 pb-1 pt-2 text-[11px] leading-relaxed text-white/30">
                Thoughts are encrypted at rest. Text goes to Nebius only for sorting and
                the companion; voice audio to ElevenLabs only for transcription, then
                discarded.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
