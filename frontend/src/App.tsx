import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from './api'
import { AreaSetupModal } from './components/AreaSetupModal'
import { AuthScreen } from './components/AuthScreen'
import { CaptureBar } from './components/CaptureBar'
import { ChatPanel } from './components/ChatPanel'
import { ListView } from './components/ListView'
import { Sky } from './components/Sky'
import { StarPanel } from './components/StarPanel'
import { TopBar } from './components/TopBar'
import type { Area, LifeArea, Thought, User } from './types'
import { BUILT_IN_AREAS, userDisplayName } from './types'

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [checked, setChecked] = useState(false)
  const [thoughts, setThoughts] = useState<Thought[]>([])
  const [areas, setAreas] = useState<Area[]>(BUILT_IN_AREAS)
  const [areasLoaded, setAreasLoaded] = useState(false)
  const [view, setView] = useState<'sky' | 'list'>('sky')
  const [search, setSearch] = useState('')
  const [focusedArea, setFocusedArea] = useState<LifeArea | null>(null)
  // The living sky is the product; each UI load starts with motion on.
  const [calmMode, setCalmMode] = useState(false)
  const [selected, setSelected] = useState<Thought | null>(null)
  const [chatOpen, setChatOpen] = useState(false)
  // Opening sequence: THOUGHTVERSE fills a raining sky, then docks to the corner
  // while the thoughts fly in and form the universe.
  const [intro, setIntro] = useState<'big' | 'dock' | 'done'>('big')
  const [areaSetupOpen, setAreaSetupOpen] = useState(false)

  useEffect(() => {
    api.me().then(setUser).catch(() => null).finally(() => setChecked(true))
  }, [])

  useEffect(() => {
    if (!user) {
      setIntro('big') // replay the opening on the next sign-in
      return
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setIntro('done')
      return
    }
    const dock = setTimeout(() => setIntro('dock'), 3600)
    const done = setTimeout(() => setIntro('done'), 5200)
    return () => {
      clearTimeout(dock)
      clearTimeout(done)
    }
  }, [user])

  const refresh = useCallback(async () => {
    try {
      setThoughts(await api.listThoughts())
    } catch {
      /* signed out */
    }
  }, [])

  const refreshAreas = useCallback(async () => {
    try {
      setAreas(await api.listAreas())
    } catch {
      /* signed out */
    } finally {
      setAreasLoaded(true)
    }
  }, [])

  useEffect(() => {
    if (user) {
      setAreasLoaded(false)
      void refresh()
      void refreshAreas()
    }
  }, [user, refresh, refreshAreas])

  useEffect(() => {
    if (!user || !areasLoaded) return
    api.areaSetupStatus()
      .then(({ configured }) => setAreaSetupOpen(!configured))
      .catch(() => setAreaSetupOpen(false))
  }, [user, areasLoaded])

  const activeAreas = useMemo(() => areas.filter((area) => area.active), [areas])
  const activeAreaKeys = useMemo(
    () => new Set(activeAreas.map((area) => area.key)),
    [activeAreas],
  )

  useEffect(() => {
    if (focusedArea && !activeAreaKeys.has(focusedArea)) setFocusedArea(null)
    if (selected && !activeAreaKeys.has(selected.life_area)) setSelected(null)
  }, [activeAreaKeys, focusedArea, selected])

  // While any thought is still being sorted, poll gently so its star drifts into place.
  useEffect(() => {
    if (!user || !thoughts.some((t) => t.sort_status === 'pending')) return
    const id = setInterval(refresh, 2500)
    return () => clearInterval(id)
  }, [user, thoughts, refresh])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return thoughts.filter(
      (t) =>
        activeAreaKeys.has(t.life_area) &&
        (!q || t.text.toLowerCase().includes(q)) &&
        (view === 'sky' || !focusedArea || t.life_area === focusedArea),
    )
  }, [thoughts, search, focusedArea, view, activeAreaKeys])

  const selectedLive = useMemo(
    () => (selected ? (thoughts.find((t) => t.id === selected.id) ?? null) : null),
    [selected, thoughts],
  )

  if (!checked) return null
  if (!user) return <AuthScreen onAuthed={setUser} />

  const displayName = userDisplayName(user)

  return (
    <div className="relative h-full overflow-hidden">
      {view === 'sky' ? (
        <Sky
          thoughts={visible}
          areas={activeAreas}
          calmMode={calmMode}
          focusedArea={focusedArea}
          onSelect={setSelected}
          onFocusArea={setFocusedArea}
          holdFormation={intro === 'big'}
          spectacle={intro === 'big'}
        />
      ) : (
        <ListView thoughts={visible} areas={activeAreas} onSelect={setSelected} />
      )}

      {intro !== 'done' && (
        <div className="pointer-events-none fixed inset-0 z-50">
          {/* the flash when the title lands */}
          {intro === 'big' && <div className="title-flash absolute inset-0 bg-white" />}
          <span
            className={`absolute whitespace-nowrap font-semibold text-white transition-all duration-[1400ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
              intro === 'big'
                ? 'left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-[clamp(40px,6.5vw,88px)] tracking-[0.55em] [text-shadow:0_0_60px_rgba(255,255,255,0.45)]'
                : 'left-6 top-5 translate-x-0 translate-y-0 text-[15px] tracking-[0.45em] [text-shadow:none]'
            }`}
          >
            {'THOUGHTVERSE'.split('').map((ch, i) => (
              <span
                key={i}
                className="letter-drop inline-block"
                style={{ animationDelay: `${350 + i * 85}ms` }}
              >
                {ch}
              </span>
            ))}
          </span>
          <span
            className={`microlabel absolute left-[52%] top-[58%] -translate-x-1/2 whitespace-nowrap !text-[clamp(14px,1.4vw,20px)] !text-white/65 transition-opacity duration-700 ${
              intro === 'big' ? 'tagline-in' : 'opacity-0'
            }`}
          >
            your thoughts, as their own universe
          </span>
        </div>
      )}

      <div
        className={`transition-opacity duration-1000 ${intro === 'big' ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
      >
      <TopBar
        userName={displayName}
        brandHidden={intro !== 'done'}
        view={view}
        setView={setView}
        search={search}
        setSearch={setSearch}
        areas={areas}
        onAreasChanged={refreshAreas}
        focusedArea={focusedArea}
        setFocusedArea={setFocusedArea}
        calmMode={calmMode}
        setCalmMode={setCalmMode}
        onSignedOut={() => {
          setUser(null)
          setThoughts([])
          setAreas(BUILT_IN_AREAS)
          setAreasLoaded(false)
          setChatOpen(false)
        }}
        onConfigureAreas={() => setAreaSetupOpen(true)}
      />

      {selectedLive && (
        <StarPanel
          thought={selectedLive}
          areas={activeAreas}
          onClose={() => setSelected(null)}
          onChanged={refresh}
        />
      )}

      <div className="pointer-events-none fixed bottom-6 left-0 right-0 z-10 flex justify-center">
        <CaptureBar onDumped={refresh} />
      </div>

      {!chatOpen && (
        <button
          onClick={() => setChatOpen(true)}
          title="Companion — plan around your thoughts"
          className="pane fade-up fixed bottom-6 right-6 z-30 flex items-center gap-2.5 px-5 py-3 text-white/80 shadow-[0_16px_50px_rgba(0,0,0,0.9),0_0_30px_rgba(255,255,255,0.06)] transition-all hover:scale-[1.03] hover:text-white"
        >
          <span className="text-lg">✦</span>
          <span className="microlabel !text-inherit">companion</span>
        </button>
      )}
      <ChatPanel open={chatOpen} onClose={() => setChatOpen(false)} userName={displayName} />
      {areaSetupOpen && (
        <AreaSetupModal
          areas={areas}
          onAreasChanged={refreshAreas}
          setFocusedArea={setFocusedArea}
          onDone={() => {
            setAreaSetupOpen(false)
          }}
        />
      )}
      </div>
    </div>
  )
}
