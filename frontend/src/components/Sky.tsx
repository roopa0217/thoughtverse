import { useEffect, useMemo, useRef, useState } from 'react'
import type { Area, LifeArea, Thought, ThoughtType } from '../types'
import { areaLabel } from '../types'

interface Anchor {
  x: number
  y: number
  r: number
}

/** World-space anchors (unit square): Drifting holds the center, everything else —
 *  built-in or user-made — rings around it. Layout adapts to however many areas exist. */
function layoutConstellations(areas: Area[]): Record<LifeArea, Anchor> {
  const ring = areas.filter((a) => a.key !== 'miscellaneous')
  const n = Math.max(ring.length, 1)
  const r = Math.min(0.074, (Math.PI * 0.24) / n)
  const map: Record<LifeArea, Anchor> = {
    miscellaneous: { x: 0.5, y: 0.5, r: 0.07 },
  }
  ring.forEach((a, i) => {
    const ang = -Math.PI / 2 + (i * Math.PI * 2) / n
    map[a.key] = {
      x: 0.5 + Math.cos(ang) * 0.39,
      y: 0.5 + Math.sin(ang) * 0.31,
      r,
    }
  })
  return map
}

const FOCUS_SCALE = 2.4
/** How long an arriving thought stays as drifting words before condensing into a star. */
const FORMATION_WORD_MS = 2400
const CONDENSE_MS = 1200

/** Monochrome: stars differ only in brightness, scale, and behavior — never hue. */
const STAR_STYLE: Record<
  ThoughtType,
  { size: number; glow: number; alpha: number; twinkle: number }
> = {
  goal: { size: 4.4, glow: 32, alpha: 1.0, twinkle: 0.12 },
  idea: { size: 3.8, glow: 26, alpha: 0.95, twinkle: 0.14 },
  todo: { size: 3.4, glow: 18, alpha: 0.95, twinkle: 0.1 },
  reminder: { size: 3.1, glow: 16, alpha: 0.9, twinkle: 0.24 },
  note: { size: 2.7, glow: 11, alpha: 0.75, twinkle: 0.08 },
  worry: { size: 2.4, glow: 7, alpha: 0.5, twinkle: 0.06 },
}

interface StarState {
  x: number
  y: number
  tx: number
  ty: number
  sx: number // last drawn screen position (device px) for hit-testing & labels
  sy: number
  born: number
  phase: number
  drift: number // wander speed multiplier
}

/** A thought that is still words in the sky (or mid-condense into a star). */
interface Arrival {
  condenseAt: number // Infinity while pending — words stay words until sorted
  flipped: boolean // condense transition already triggered on the DOM node
}

interface Streak {
  x: number
  y: number
  vx: number
  vy: number
  born: number
}

interface View {
  x: number
  y: number
  scale: number
}

function hash01(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return ((h >>> 0) % 100000) / 100000
}

function targetFor(t: Thought, layout: Record<LifeArea, Anchor>): { x: number; y: number } {
  if (t.sort_status === 'pending') {
    // Unsorted thoughts hover as words just above the capture bar until they find a home.
    return { x: 0.5 + (t.position_seed - 0.5) * 0.16, y: 0.86 }
  }
  const c = layout[t.life_area] ?? layout.miscellaneous
  const angle = t.position_seed * Math.PI * 2
  const radius = c.r * (0.16 + 0.66 * hash01(t.id))
  return { x: c.x + Math.cos(angle) * radius, y: c.y + Math.sin(angle) * radius * 0.75 }
}

function areaInfo(key: LifeArea, areas: Area[]): Area | undefined {
  return areas.find((a) => a.key === key)
}

function customAccent(key: LifeArea, alpha: number): string {
  const palette = [
    [120, 220, 255],
    [255, 214, 128],
    [160, 255, 190],
    [255, 160, 205],
  ]
  const [r, g, b] = palette[Math.floor(hash01(key + 'accent') * palette.length)]
  return `rgba(${r},${g},${b},${alpha})`
}

export function Sky({
  thoughts,
  areas,
  calmMode,
  focusedArea,
  onSelect,
  onFocusArea,
  holdFormation = false,
  spectacle = false,
}: {
  thoughts: Thought[]
  areas: Area[]
  calmMode: boolean
  focusedArea: LifeArea | null
  onSelect: (t: Thought) => void
  onFocusArea: (a: LifeArea | null) => void
  /** While true the thought stars wait in the wings (opening title is on stage). */
  holdFormation?: boolean
  /** Bombard the sky with shooting stars (the opening moment). */
  spectacle?: boolean
}) {
  const layout = useMemo(() => layoutConstellations(areas), [areas])
  const layoutRef = useRef(layout)
  layoutRef.current = layout
  const areasRef = useRef(areas)
  areasRef.current = areas
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const starsRef = useRef<Map<string, StarState>>(new Map())
  const labelRefs = useRef<Map<string, HTMLDivElement>>(new Map())
  const wordRefs = useRef<Map<string, HTMLDivElement>>(new Map())
  const arrivalsRef = useRef<Map<string, Arrival>>(new Map())
  const thoughtsRef = useRef<Thought[]>(thoughts)
  const viewRef = useRef<View>({ x: 0, y: 0, scale: 1 })
  // While a constellation is focused the camera frames it; drag/wheel nudge these offsets.
  const manualRef = useRef({ x: 0, y: 0, zoom: 1 })
  const dragRef = useRef<{ px: number; py: number } | null>(null)
  const calmRef = useRef(calmMode)
  const focusRef = useRef(focusedArea)
  const streaksRef = useRef<Streak[]>([])
  const nextStreakRef = useRef(performance.now() + 3000)
  const [hover, setHover] = useState<{ t: Thought; sx: number; sy: number } | null>(null)
  const hoverRef = useRef<Thought | null>(null)
  const onFocusAreaRef = useRef(onFocusArea)
  const formingRef = useRef(true) // first non-empty sync = "the sky forms"
  const [arrivalIds, setArrivalIds] = useState<string[]>([])
  const [zoomLabels, setZoomLabels] = useState(false)
  const zoomLabelsRef = useRef(false)

  const spectacleRef = useRef(spectacle)
  const spectacleStartRef = useRef<number | null>(null)

  thoughtsRef.current = thoughts
  calmRef.current = calmMode
  focusRef.current = focusedArea
  onFocusAreaRef.current = onFocusArea
  spectacleRef.current = spectacle

  const returningRef = useRef(false)
  const hadFocusRef = useRef<LifeArea | null>(focusedArea)

  // The opening: camera starts deep inside the field and slowly dollies out while
  // stars streak past (warp); when the show ends, glide home to the resting frame.
  useEffect(() => {
    if (spectacle) {
      spectacleStartRef.current = performance.now()
      viewRef.current.scale = 2.2
    } else if (spectacleStartRef.current !== null) {
      returningRef.current = true
    }
  }, [spectacle])

  useEffect(() => {
    manualRef.current = { x: 0, y: 0, zoom: 1 }
    // Leaving focus → the camera sails back out to the whole sky.
    if (hadFocusRef.current && !focusedArea) returningRef.current = true
    hadFocusRef.current = focusedArea
  }, [focusedArea])

  // Sync star states. Every thought enters the sky as its own words: on first load the
  // whole universe assembles from scattered words condensing into stars; later dumps
  // rise from the capture bar as words, hover while sorting, then become a star that
  // glides into its constellation.
  useEffect(() => {
    if (holdFormation) return // the opening title holds the stage; stars enter after
    const stars = starsRef.current
    const arrivals = arrivalsRef.current
    const now = performance.now()
    const seen = new Set<string>()
    const forming = formingRef.current && thoughts.length > 0
    if (forming) formingRef.current = false
    let order = 0
    let arrivalsChanged = false

    for (const t of thoughts) {
      seen.add(t.id)
      const target = targetFor(t, layout)
      const existing = stars.get(t.id)
      if (!existing) {
        let fresh = target
        let born = now
        if (!calmRef.current) {
          if (forming) {
            // Scattered far out in the dark, each word drifts in to form the sky.
            const ang = hash01(t.id + 'a') * Math.PI * 2
            const rad = 0.28 + hash01(t.id + 'r') * 0.26
            fresh = { x: 0.5 + Math.cos(ang) * rad * 1.05, y: 0.5 + Math.sin(ang) * rad * 0.82 }
            born = now + 350 + order * 190
          } else {
            fresh = { x: 0.5, y: 1.03 } // released from the capture bar
          }
          arrivals.set(t.id, {
            condenseAt:
              t.sort_status === 'pending' ? Infinity : born + FORMATION_WORD_MS,
            flipped: false,
          })
          arrivalsChanged = true
        }
        stars.set(t.id, {
          x: fresh.x,
          y: fresh.y,
          tx: target.x,
          ty: target.y,
          sx: -1,
          sy: -1,
          born,
          phase: hash01(t.id) * Math.PI * 2,
          drift: 0.7 + hash01(t.id + 'd') * 0.6,
        })
        order++
      } else {
        existing.tx = target.x
        existing.ty = target.y
        if (calmRef.current) {
          existing.x = target.x
          existing.y = target.y
        }
        // Sorting landed: the words now condense into a star and travel to their place.
        const a = arrivals.get(t.id)
        if (a && a.condenseAt === Infinity && t.sort_status !== 'pending') {
          a.condenseAt = now
          arrivalsChanged = true
        }
      }
    }
    for (const id of [...stars.keys()])
      if (!seen.has(id)) {
        stars.delete(id)
        if (arrivals.delete(id)) arrivalsChanged = true
      }
    // Prune finished arrivals (words fully condensed a while ago).
    for (const [id, a] of arrivals)
      if (now > a.condenseAt + CONDENSE_MS + 400) {
        arrivals.delete(id)
        arrivalsChanged = true
      }
    if (arrivalsChanged) setArrivalIds([...arrivals.keys()])
  }, [thoughts, layout, holdFormation])

  // While words are in flight, keep checking so finished ones unmount even without
  // new API refreshes (e.g. right after the formation entrance).
  useEffect(() => {
    if (arrivalIds.length === 0) return
    const id = setInterval(() => {
      const arrivals = arrivalsRef.current
      const now = performance.now()
      let changed = false
      for (const [key, a] of arrivals)
        if (now > a.condenseAt + CONDENSE_MS + 400) {
          arrivals.delete(key)
          changed = true
        }
      if (changed) setArrivalIds([...arrivals.keys()])
    }, 700)
    return () => clearInterval(id)
  }, [arrivalIds])

  useEffect(() => {
    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d')!
    let raf = 0

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    function resize() {
      canvas.width = canvas.clientWidth * dpr
      canvas.height = canvas.clientHeight * dpr
    }
    resize()
    window.addEventListener('resize', resize)

    // Pre-rendered glow sprite: lets us draw hundreds of soft lights cheaply.
    function makeGlow(stops: [number, number][]): HTMLCanvasElement {
      const c = document.createElement('canvas')
      c.width = c.height = 128
      const g = c.getContext('2d')!
      const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
      for (const [at, alpha] of stops) grad.addColorStop(at, `rgba(255,255,255,${alpha})`)
      g.fillStyle = grad
      g.fillRect(0, 0, 128, 128)
      return c
    }
    const glowSprite = makeGlow([
      [0, 1],
      [0.2, 0.4],
      [0.55, 0.08],
      [1, 0],
    ])
    const nebulaSprite = makeGlow([
      [0, 0.9],
      [0.35, 0.45],
      [0.7, 0.12],
      [1, 0],
    ])

    // A deep field in four parallax depths — dense enough to read as a real sky.
    interface Dot {
      x: number
      y: number
      a: number
      s: number
      tw: number
      twAmp: number
      depth: number
      bright: boolean
    }
    const backdrop: Dot[] = ([0.2, 0.45, 0.7, 1] as const).flatMap((depth, layer) =>
      Array.from({ length: [500, 320, 200, 110][layer] }, (_, i): Dot => {
        const bright = hash01(`b${layer}-${i}`) > 0.955
        return {
          x: hash01(`x${layer}-${i}`) * 1.6 - 0.3,
          y: hash01(`y${layer}-${i}`) * 1.6 - 0.3,
          a: (0.09 + hash01(`a${layer}-${i}`) * 0.36) * (0.35 + depth * 0.65) * (bright ? 1.25 : 1),
          s: (0.46 + hash01(`s${layer}-${i}`) * 0.9) * (0.5 + depth * 0.8) * (bright ? 1.75 : 1),
          tw: hash01(`t${layer}-${i}`) * Math.PI * 2,
          twAmp: hash01(`w${layer}-${i}`) < 0.3 ? 0.45 : 0.18, // a third of the sky twinkles hard
          depth,
          bright,
        }
      }),
    )

    // The Milky Way: a tilted river of faint stars pouring across the sky.
    const bandAngle = -0.42
    const bandDir = { x: Math.cos(bandAngle), y: Math.sin(bandAngle) }
    const bandPerp = { x: -bandDir.y, y: bandDir.x }
    for (let i = 0; i < 650; i++) {
      const along = (hash01(`ma${i}`) - 0.5) * 2.4
      const spread =
        (hash01(`ms1${i}`) + hash01(`ms2${i}`) + hash01(`ms3${i}`) - 1.5) * 0.14 // ~gaussian
      backdrop.push({
        x: 0.5 + bandDir.x * along + bandPerp.x * spread,
        y: 0.45 + bandDir.y * along + bandPerp.y * spread,
        a: 0.07 + hash01(`mb${i}`) * 0.24,
        s: 0.38 + hash01(`mc${i}`) * 0.68,
        tw: hash01(`md${i}`) * Math.PI * 2,
        twAmp: 0.25,
        depth: 0.35,
        bright: false,
      })
    }
    // Its luminous haze: soft glows strung along the same river.
    const bandGlows = Array.from({ length: 9 }, (_, i) => {
      const along = (i / 8 - 0.5) * 2.2
      return {
        x: 0.5 + bandDir.x * along + bandPerp.x * (hash01(`bg${i}`) - 0.5) * 0.12,
        y: 0.45 + bandDir.y * along + bandPerp.y * (hash01(`bh${i}`) - 0.5) * 0.12,
        r: 0.15 + hash01(`br${i}`) * 0.13,
        a: 0.038 + hash01(`bi${i}`) * 0.026,
        phase: hash01(`bp${i}`) * Math.PI * 2,
      }
    })

    // Vast monochrome nebulae — now bright enough to actually see breathing.
    const nebulae = Array.from({ length: 7 }, (_, i) => ({
      bx: hash01(`nx${i}`) * 1.2 - 0.1,
      by: hash01(`ny${i}`) * 1.2 - 0.1,
      r: 0.24 + hash01(`nr${i}`) * 0.22,
      a: 0.032 + hash01(`na${i}`) * 0.032,
      phase: hash01(`np${i}`) * Math.PI * 2,
      speed: 0.6 + hash01(`ns${i}`) * 0.8,
    }))

    // Every couple of seconds one distant star flares briefly — the sky feels awake.
    let glint = { idx: 0, start: -9999 }
    let nextGlint = 1500

    /** The whole universe sways very slowly — nothing in the sky is ever pinned. */
    function skySway(now: number, depth = 1) {
      if (calmRef.current) return { x: 0, y: 0 }
      return {
        x: Math.sin(now / 23000) * canvas.width * 0.012 * depth,
        y: Math.cos(now / 29000) * canvas.height * 0.01 * depth,
      }
    }

    function worldToScreen(wx: number, wy: number, w: number, h: number, depth = 1) {
      const v = viewRef.current
      const sway = skySway(performance.now(), depth)
      return {
        x: (wx * w - w / 2) * v.scale + w / 2 + v.x * depth + sway.x,
        y: (wy * h - h / 2) * v.scale + h / 2 + v.y * depth + sway.y,
      }
    }

    function draw(now: number) {
      const w = canvas.width
      const h = canvas.height
      const calm = calmRef.current
      const focus = focusRef.current
      const v = viewRef.current

      // Opening dolly-out: the universe slowly recedes behind the title.
      if (spectacleRef.current && !focus) {
        v.scale += (1.06 - v.scale) * 0.012
      }

      // Camera: focused → glide to frame that constellation; free → stay where the user left it.
      if (focus) {
        const c = layoutRef.current[focus] ?? layoutRef.current.miscellaneous
        const m = manualRef.current
        const ds = FOCUS_SCALE * m.zoom
        const dx = -(c.x * w - w / 2) * ds + m.x
        const dy = -(c.y * h - h / 2) * ds + m.y
        const ease = calm ? 1 : 0.08
        v.scale += (ds - v.scale) * ease
        v.x += (dx - v.x) * ease
        v.y += (dy - v.y) * ease
      } else if (returningRef.current) {
        const ease = calm ? 1 : 0.07
        v.scale += (1 - v.scale) * ease
        v.x += (0 - v.x) * ease
        v.y += (0 - v.y) * ease
        if (Math.abs(v.scale - 1) < 0.004 && Math.abs(v.x) < 2 && Math.abs(v.y) < 2) {
          v.scale = 1
          v.x = 0
          v.y = 0
          returningRef.current = false
        }
      }

      // Zoomed in enough to read the sky as text? Mount/unmount labels via state (guarded).
      const wantZoomLabels = !focus && v.scale > 1.55
      if (wantZoomLabels !== zoomLabelsRef.current) {
        zoomLabelsRef.current = wantZoomLabels
        setZoomLabels(wantZoomLabels)
      }

      // Void with a gentle zenith glow — black, not navy.
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, w, h)
      const grad = ctx.createRadialGradient(w / 2, h * 0.3, 0, w / 2, h * 0.3, h * 0.9)
      grad.addColorStop(0, 'rgba(255,255,255,0.035)')
      grad.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, w, h)

      // The Milky Way's luminous haze.
      for (const b of bandGlows) {
        const p = worldToScreen(b.x, b.y, w, h, 0.35)
        const breath = calm ? 1 : 0.8 + 0.2 * Math.sin(now / 7400 + b.phase)
        const r = b.r * w * v.scale
        ctx.globalAlpha = b.a * breath
        ctx.drawImage(nebulaSprite, p.x - r, p.y - r, r * 2, r * 2)
      }

      // Nebulae breathe and roam.
      for (const n of nebulae) {
        const nx = n.bx + (calm ? 0 : Math.sin(now / 43000 * n.speed + n.phase) * 0.09)
        const ny = n.by + (calm ? 0 : Math.cos(now / 51000 * n.speed + n.phase * 1.6) * 0.07)
        const p = worldToScreen(nx, ny, w, h, 0.5)
        const r = n.r * w * (0.85 + (calm ? 0 : 0.15 * Math.sin(now / 9000 + n.phase)))
        const breath = calm ? 1 : 0.7 + 0.3 * Math.sin(now / 6800 + n.phase * 2)
        ctx.globalAlpha = n.a * breath
        ctx.drawImage(nebulaSprite, p.x - r, p.y - r, r * 2, r * 2)
      }
      ctx.globalAlpha = 1

      // Deep field, streaming almost imperceptibly — the universe is never still.
      if (!calm && now > nextGlint) {
        nextGlint = now + 900 + Math.random() * 1800
        glint = { idx: Math.floor(Math.random() * backdrop.length), start: now }
      }
      // Hyperspace warp during the opening second: stars streak radially outward.
      const warpT =
        spectacleStartRef.current !== null ? now - spectacleStartRef.current : Infinity
      const warpPower = !calm && warpT < 1600 ? Math.pow(1 - warpT / 1600, 1.6) : 0

      ctx.fillStyle = '#fff'
      for (let i = 0; i < backdrop.length; i++) {
        const b = backdrop[i]
        const streamed = calm
          ? b.x
          : -0.3 + (((b.x + 0.3 + now * 0.0000045 * (0.3 + b.depth)) % 1.6) + 1.6) % 1.6
        const p = worldToScreen(streamed, b.y, w, h, b.depth)
        if (p.x < -20 || p.x > w + 20 || p.y < -20 || p.y > h + 20) continue
        const tw = calm ? 1 : 1 - b.twAmp + b.twAmp * Math.sin(now / 1400 + b.tw)
        // A brief flare on one random star at a time.
        const flaring = !calm && i === glint.idx && now - glint.start < 700
        const flare = flaring ? 1 + 1.4 * Math.sin(((now - glint.start) / 700) * Math.PI) : 1
        const size = b.s * dpr * flare
        ctx.globalAlpha = Math.min(0.58, b.a * tw * flare)
        if (warpPower > 0) {
          // Streak away from center — the jump out of hyperspace.
          const cx = w / 2
          const cy = h / 2
          const ox = (p.x - cx) * warpPower * 0.35 * b.depth
          const oy = (p.y - cy) * warpPower * 0.35 * b.depth
          ctx.strokeStyle = '#fff'
          ctx.lineWidth = Math.max(size * 0.7, dpr * 0.5)
          ctx.beginPath()
          ctx.moveTo(p.x, p.y)
          ctx.lineTo(p.x + ox, p.y + oy)
          ctx.stroke()
        } else if (b.bright || flaring) {
          const r = size * 5.2
          ctx.drawImage(glowSprite, p.x - r, p.y - r, r * 2, r * 2)
        } else {
          ctx.fillRect(p.x, p.y, size, size)
        }
      }
      ctx.globalAlpha = 1

      // Vignette: darker edges give the void its depth.
      const vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.95)
      vg.addColorStop(0, 'rgba(0,0,0,0)')
      vg.addColorStop(1, 'rgba(0,0,0,0.68)')
      ctx.fillStyle = vg
      ctx.fillRect(0, 0, w, h)

      // Shooting stars — frequent enough to catch, rare enough to stay a delight.
      if (!calm) {
        if (now > nextStreakRef.current) {
          nextStreakRef.current = spectacleRef.current
            ? now + 250 + Math.random() * 550 // opening: the sky rains light
            : now + 4500 + Math.random() * 8000
          const fromLeft = Math.random() < 0.5
          streaksRef.current.push({
            x: fromLeft ? -0.05 : 1.05,
            y: Math.random() * 0.45,
            vx: (fromLeft ? 1 : -1) * (0.00045 + Math.random() * 0.0002),
            vy: 0.00016 + Math.random() * 0.0001,
            born: now,
          })
        }
        streaksRef.current = streaksRef.current.filter((s) => now - s.born < 1400)
        for (const s of streaksRef.current) {
          const age = (now - s.born) / 1400
          const fade = Math.sin(age * Math.PI)
          const head = worldToScreen(s.x + s.vx * (now - s.born), s.y + s.vy * (now - s.born), w, h)
          const tail = worldToScreen(
            s.x + s.vx * (now - s.born) - s.vx * 220,
            s.y + s.vy * (now - s.born) - s.vy * 220,
            w,
            h,
          )
          const lg = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y)
          lg.addColorStop(0, 'rgba(255,255,255,0)')
          lg.addColorStop(1, `rgba(255,255,255,${0.75 * fade})`)
          ctx.strokeStyle = lg
          ctx.lineWidth = 1.2 * dpr
          ctx.beginPath()
          ctx.moveTo(tail.x, tail.y)
          ctx.lineTo(head.x, head.y)
          ctx.stroke()
        }
      }

      // Constellation glows + labels
      const byArea = new Map<LifeArea, Thought[]>()
      for (const t of thoughtsRef.current) {
        const list = byArea.get(t.life_area) ?? []
        list.push(t)
        byArea.set(t.life_area, list)
      }

      for (const [area, c] of Object.entries(layoutRef.current) as [LifeArea, Anchor][]) {
        if (spectacleRef.current) break // opening title owns the sky; names come after
        const p = worldToScreen(c.x, c.y, w, h)
        const members = (byArea.get(area) ?? []).filter((t) => t.sort_status !== 'pending')
        const count = members.length
        const dim = focus && focus !== area
        const areaPhase = hash01(area) * Math.PI * 2
        const custom = areaInfo(area, areasRef.current)?.builtin === false
        if (count > 0) {
          const breath = calm ? 1 : 0.72 + 0.28 * Math.sin(now / 5200 + areaPhase)
          const glowR =
            c.r *
            w *
            v.scale *
            (custom ? 1.55 : 1.3) *
            (calm ? 1 : 1 + 0.06 * Math.sin(now / 4400 + areaPhase))
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowR)
          g.addColorStop(
            0,
            dim
              ? 'rgba(255,255,255,0.015)'
              : custom
                ? customAccent(area, 0.13 * breath)
                : `rgba(255,255,255,${0.085 * breath})`,
          )
          g.addColorStop(1, 'rgba(255,255,255,0)')
          ctx.fillStyle = g
          ctx.fillRect(p.x - glowR, p.y - glowR, glowR * 2, glowR * 2)
        }

        // Constellation filaments: chain member stars by angle, shimmering faintly.
        if (count >= 2 && !dim) {
          const pts = members
            .map((t) => {
              const s = starsRef.current.get(t.id)
              return s && s.sx >= 0 ? { s, ang: Math.atan2(s.y - c.y, s.x - c.x) } : null
            })
            .filter((val): val is { s: StarState; ang: number } => val !== null)
            .sort((a, b) => a.ang - b.ang)
          const shimmer = calm ? 1 : 0.7 + 0.3 * Math.sin(now / 2300 + areaPhase)
          ctx.strokeStyle = custom
            ? customAccent(area, (focus ? 0.24 : 0.14) * shimmer)
            : `rgba(255,255,255,${(focus ? 0.13 : 0.08) * shimmer})`
          ctx.lineWidth = dpr * (custom ? 0.9 : 0.7)
          ctx.beginPath()
          for (let i = 0; i < pts.length; i++) {
            const s = pts[i].s
            if (i === 0) ctx.moveTo(s.sx, s.sy)
            else ctx.lineTo(s.sx, s.sy)
          }
          ctx.stroke()
        }

        ctx.globalAlpha = dim ? 0.2 : custom ? 0.9 : 0.78
        ctx.fillStyle = custom ? customAccent(area, 0.95) : '#fff'
        ctx.font = `600 ${15 * dpr}px 'Helvetica Neue', system-ui, sans-serif`
        ctx.textAlign = 'center'
        const label = `${custom ? '✦ ' : ''}${areaLabel(area, areasRef.current).toUpperCase()}`
          .split('')
          .join('  ')
        const labelY = Math.max(146 * dpr, p.y - c.r * h * v.scale * 0.72 - 11 * dpr)
        // The count is detail for when you've traveled in — the whole sky stays quiet.
        ctx.fillText(
          focus === area && count ? `${label}   ·   ${count}` : label,
          p.x,
          labelY,
        )
        ctx.globalAlpha = 1
      }

      // Thought stars — or, while arriving, thought words.
      for (const t of thoughtsRef.current) {
        const s = starsRef.current.get(t.id)
        if (!s) continue
        if (now < s.born) {
          s.sx = -1 // not yet arrived — untouchable, invisible
          const hiddenWord = wordRefs.current.get(t.id)
          if (hiddenWord) hiddenWord.style.opacity = '0'
          continue
        }
        const style = STAR_STYLE[t.thought_type]
        // Ease toward target, then wander gently around it — thoughts are alive.
        const inFlight = arrivalsRef.current.has(t.id)
        if (!calm) {
          const ddx = s.tx - s.x
          const ddy = s.ty - s.y
          const approach = inFlight ? 0.018 : 0.035
          s.x += ddx * approach
          s.y += ddy * approach
          if (inFlight) {
            // Arriving thoughts don't fly straight — they bank and sweep in like
            // something carried on wind, the arc fading as they near home.
            const swirl = 0.018 * Math.sin(now / 1100 + s.phase * 3)
            s.x += -ddy * swirl
            s.y += ddx * swirl
          }
        }
        const wander = calm ? 0 : 0.012 * s.drift
        const wx =
          s.x +
          Math.sin(now / 2600 * s.drift + s.phase) * wander +
          Math.sin(now / 6100 * s.drift + s.phase * 2.3) * wander * 0.6
        const wy =
          s.y +
          Math.cos(now / 3200 * s.drift + s.phase * 1.7) * wander * 0.85 +
          Math.cos(now / 7000 * s.drift + s.phase * 0.6) * wander * 0.5

        const p = worldToScreen(wx, wy, w, h)
        s.sx = p.x
        s.sy = p.y

        const arrival = arrivalsRef.current.get(t.id)
        const asWord = arrival !== undefined && now < arrival.condenseAt

        // Words in flight ride their star's exact path.
        const wordEl = wordRefs.current.get(t.id)
        if (wordEl) {
          wordEl.style.transform = `translate(${p.x / dpr}px, ${p.y / dpr}px)`
          wordEl.style.opacity = String(Math.min(1, (now - s.born) / 600))
          if (arrival && !asWord && !arrival.flipped) {
            arrival.flipped = true
            wordEl.firstElementChild?.classList.add('word-condense')
          }
        }
        if (asWord) continue // still words — the star hasn't been born yet

        // The star's visual birth is the moment its words condensed.
        const vborn = arrival ? arrival.condenseAt : s.born
        const age = Math.max(0, Math.min(1, (now - vborn) / (calm ? 1 : 1400)))
        // A brief flare as the words become light.
        const flare = arrival && !calm ? 1 + 2.2 * Math.exp(-(now - vborn) / 320) : 1

        const twinkle = calm ? 1 : 1 - style.twinkle + style.twinkle * Math.sin(now / 850 + s.phase)
        const dim = focus && focus !== t.life_area
        const alpha = style.alpha * age * twinkle * (dim ? 0.12 : 1)
        const size = style.size * dpr * Math.sqrt(v.scale) * flare
        const isHover = hoverRef.current?.id === t.id

        ctx.globalAlpha = alpha * 0.9
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, style.glow * dpr * flare)
        g.addColorStop(0, 'rgba(255,255,255,0.9)')
        g.addColorStop(0.4, 'rgba(255,255,255,0.12)')
        g.addColorStop(1, 'rgba(255,255,255,0)')
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(p.x, p.y, style.glow * dpr * flare, 0, Math.PI * 2)
        ctx.fill()

        ctx.globalAlpha = alpha
        ctx.fillStyle = '#fff'
        ctx.beginPath()
        ctx.arc(p.x, p.y, size * (isHover ? 1.7 : 1), 0, Math.PI * 2)
        ctx.fill()

        ctx.globalAlpha = 1

        // Readable-sky labels: in focus every member is text; zoomed past 1.55× the
        // whole sky becomes readable. They ride the same drift as their stars.
        const el = labelRefs.current.get(t.id)
        if (el) {
          el.style.transform = `translate(${p.x / dpr + 14}px, ${p.y / dpr - 9}px)`
          const zf = focus
            ? t.life_area === focus
              ? 1
              : 0
            : Math.max(0, Math.min(1, (v.scale - 1.55) / 0.6))
          el.style.opacity = String(0.92 * age * zf * (asWord ? 0 : 1))
        }
      }

      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)

    function starAt(clientX: number, clientY: number): Thought | null {
      const rect = canvas.getBoundingClientRect()
      const mx = (clientX - rect.left) * dpr
      const my = (clientY - rect.top) * dpr
      let best: Thought | null = null
      let bestDist = 20 * dpr
      for (const t of thoughtsRef.current) {
        const s = starsRef.current.get(t.id)
        if (!s || s.sx < 0) continue
        const d = Math.hypot(s.sx - mx, s.sy - my)
        if (d < bestDist) {
          bestDist = d
          best = t
        }
      }
      return best
    }

    /** The inhabited constellation whose glow the pointer is inside, if any. */
    function constellationAt(clientX: number, clientY: number): LifeArea | null {
      const rect = canvas.getBoundingClientRect()
      const mx = (clientX - rect.left) * dpr
      const my = (clientY - rect.top) * dpr
      const populated = new Set(
        thoughtsRef.current.filter((t) => t.sort_status !== 'pending').map((t) => t.life_area),
      )
      let best: LifeArea | null = null
      let bestRatio = 1
      for (const [area, c] of Object.entries(layoutRef.current) as [LifeArea, Anchor][]) {
        if (!populated.has(area)) continue // an empty constellation is just void
        const p = worldToScreen(c.x, c.y, canvas.width, canvas.height)
        const r = Math.max(c.r * canvas.width * viewRef.current.scale * 1.15, 60 * dpr)
        const ratio = Math.hypot(p.x - mx, p.y - my) / r
        if (ratio < bestRatio) {
          bestRatio = ratio
          best = area
        }
      }
      return best
    }

    function onPointerDown(e: PointerEvent) {
      dragRef.current = { px: e.clientX, py: e.clientY }
    }
    function onPointerMove(e: PointerEvent) {
      if (dragRef.current && e.buttons === 1) {
        const dx = (e.clientX - dragRef.current.px) * dpr
        const dy = (e.clientY - dragRef.current.py) * dpr
        if (focusRef.current) {
          manualRef.current.x += dx
          manualRef.current.y += dy
        } else {
          returningRef.current = false // manual pan wins over the return glide
          viewRef.current.x += dx
          viewRef.current.y += dy
        }
        dragRef.current = { px: e.clientX, py: e.clientY }
        hoverRef.current = null
        setHover(null)
        return
      }
      const t = starAt(e.clientX, e.clientY)
      hoverRef.current = t
      setHover(t ? { t, sx: e.clientX, sy: e.clientY } : null)
      canvas.style.cursor =
        t || (!focusRef.current && constellationAt(e.clientX, e.clientY)) ? 'pointer' : 'grab'
    }
    function onPointerUp(e: PointerEvent) {
      const d = dragRef.current
      dragRef.current = null
      if (d && Math.hypot(e.clientX - d.px, e.clientY - d.py) > 6) return
      const t = starAt(e.clientX, e.clientY)
      if (t) {
        onSelect(t)
        return
      }
      // Focused: any empty click returns to the whole sky — all constellations.
      if (focusRef.current) {
        onFocusAreaRef.current(null)
        return
      }
      // Whole sky: clicking an inhabited constellation travels into it.
      const area = constellationAt(e.clientX, e.clientY)
      if (area) onFocusAreaRef.current(area)
    }
    function onWheel(e: WheelEvent) {
      e.preventDefault()
      const factor = Math.exp(-e.deltaY * 0.0012)
      if (focusRef.current) {
        const m = manualRef.current
        m.zoom = Math.min(2.2, Math.max(0.45, m.zoom * factor))
      } else {
        returningRef.current = false // manual zoom wins over the return glide
        const v = viewRef.current
        v.scale = Math.min(4, Math.max(0.55, v.scale * factor))
      }
    }

    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointermove', onPointerMove)
    canvas.addEventListener('pointerup', onPointerUp)
    canvas.addEventListener('wheel', onWheel, { passive: false })

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('wheel', onWheel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onSelect])

  const thoughtById = new Map(thoughts.map((t) => [t.id, t]))
  const arrivalThoughts = arrivalIds
    .map((id) => thoughtById.get(id))
    .filter((t): t is Thought => t !== undefined)
  const readableThoughts = focusedArea
    ? thoughts.filter((t) => t.life_area === focusedArea && t.sort_status !== 'pending')
    : zoomLabels
      ? thoughts.filter((t) => t.sort_status !== 'pending')
      : []

  return (
    <div className="absolute inset-0">
      <canvas ref={canvasRef} className="h-full w-full" />

      {/* Thoughts arriving as words — they fly, then condense into stars. */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {arrivalThoughts.map((t) => (
          <div
            key={t.id}
            ref={(el) => {
              if (el) wordRefs.current.set(t.id, el)
              else wordRefs.current.delete(t.id)
            }}
            className="absolute left-0 top-0"
            style={{ opacity: 0, willChange: 'transform' }}
          >
            <span className="word-flight block max-w-[300px] -translate-x-1/2 -translate-y-1/2 text-center text-[18px] font-light leading-snug text-white/95 [text-shadow:0_0_16px_rgba(255,255,255,0.5)]">
              {t.text.length > 70 ? t.text.slice(0, 70) + '…' : t.text}
            </span>
          </div>
        ))}
      </div>

      {/* Readable sky: focused constellation, or any sky zoomed past ~1.5×. */}
      {readableThoughts.length > 0 && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {readableThoughts.map((t) => (
            <div
              key={t.id}
              ref={(el) => {
                if (el) labelRefs.current.set(t.id, el)
                else labelRefs.current.delete(t.id)
              }}
              onClick={() => onSelect(t)}
              className="pointer-events-auto absolute left-0 top-0 max-w-[320px] cursor-pointer text-[17px] font-light leading-snug text-white/85 transition-colors hover:text-white"
              style={{ opacity: 0, willChange: 'transform' }}
            >
              {t.text.length > 90 ? t.text.slice(0, 90) + '…' : t.text}
            </div>
          ))}
        </div>
      )}

      {hover && !focusedArea && !zoomLabels && (
        <div
          className="pane pointer-events-none fixed z-20 max-w-sm -translate-x-1/2 px-4 py-2.5 text-[15px] leading-relaxed text-[--ink]"
          style={{ left: hover.sx, top: hover.sy + 20 }}
        >
          {hover.t.text.length > 120 ? hover.t.text.slice(0, 120) + '…' : hover.t.text}
          {hover.t.gloss && (
            <span className="mt-1 block text-xs italic text-white/45">{hover.t.gloss}</span>
          )}
        </div>
      )}
    </div>
  )
}
