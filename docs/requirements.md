# Thought Organizer — Business Requirements & Analysis

> Working title. A web app where a person offloads whatever is on their mind — by voice or text — and it quietly sorts each thought into the right area of their life, so they can stop holding it all in their head and see it clearly. The interface renders the mind as a personal cosmos: every thought is a star.

**Document type:** Business requirements analysis (capability level — no technical decisions made here)
**Status:** Draft for planning
**Owner:** Roopa
**Last updated:** 4 July 2026

---

## 1. Vision

Most people carry a running backlog of thoughts — tasks, worries, half-formed ideas, reminders, things they don't want to forget. Holding all of it mentally is tiring and, for anxious or overthinking minds, actively distressing.

This product gives people one frictionless place to *dump* a thought the moment it arrives, and does the organizing for them. The promise is not "another to-do app" — it is **clarity**: get it out of your head, let something else make sense of it, and see your mind laid out calmly in front of you.

The differentiator is the *feeling*, not the classification. Similar tools exist and are functional but utilitarian. This product wins on a calm, premium, minimal experience — thoughts captured effortlessly and shown as a calm, living night sky, the mind rendered as a personal cosmos (see §2) — and on being genuinely reassuring to use.

---

## 2. Experience vision — the mind as a cosmos

The mind is like space: vast, dark, quiet, full of points of light. The entire interface leans into that metaphor. This is the product's identity and its emotional core, not decoration.

**The core metaphor**
- The app is the user's personal night sky — a deep, dark, calm cosmos.
- Each thought is a **star**: a small, quiet point of light.
- The user's accumulated thoughts form *their own universe*, built up over time.
- Crucial reframe: a full sky is not clutter — it is vast and beautiful. "Look how much is in here" should feel like wonder, not stress. This directly answers the overthinker's core pain.

**Life areas as constellations**
- Each life area (work, health, relationships, and so on) is a **region of the sky / a constellation**.
- Thoughts naturally cluster into their constellation, so the sky is organized without ever feeling like folders or lists.
- The user can take in the whole sky at once, or drift toward a single constellation.

**Thought types as the character of a star**
- Different thought types feel subtly different — for example ideas shine a little brighter and warmer, worries sit dimmer and cooler, to-dos carry a gentle pull.
- The differences are felt, not labelled. The sky always stays calm; nothing is loud.

**Capturing a thought — a star is born**
- When the user dumps a thought, a new light gently appears and drifts into its constellation.
- The moment should feel satisfying and releasing — a thought lifted out of the head and set into the sky.

**Reviewing — drifting through your sky**
- The default review is slowly panning across your personal cosmos.
- Zoom out for the whole galaxy of your mind at a glance; zoom in to a single star to see one thought in full.
- Movement is slow, weightless, unhurried — the deliberate opposite of a busy task list.

**Worries and letting go — shooting stars**
- A worry the user chooses to release becomes a **shooting star** that streaks across the sky and fades.
- A physical, cathartic representation of "let it go" — the tool relieves, it doesn't just record.

**Reflection — traveling to a star**
- Entering reflection on a thought means moving closer to that one star while the rest of the sky recedes.
- One point of light, one thing at a time — focus and calm by design.

**Design principles**
- Deep, calm, dark palette; minimal; premium; generous emptiness — space is mostly empty, and the design should embrace that rather than fill it.
- Motion is slow and gentle. Nothing flashes, blinks, or demands attention.
- Restraint over spectacle: it should feel classy and serene, never like a screensaver or a game.
- Legibility always wins — thoughts must be effortless to read; the metaphor never fights usability.

**Guardrails & accessibility**
- Offer a calmer / reduced-motion mode; drifting and depth must never cause discomfort, distraction, or motion sensitivity issues.
- The sky must never become genuinely overwhelming as it fills — density should stay manageable and beautiful, with easy ways to focus (by constellation, by time, by search).
- The dark cosmic aesthetic must still meet readability and contrast needs for all users.

---

## 3. Problem statement

- People lose good ideas because there is friction between having a thought and capturing it.
- To-do lists and note apps require the user to organize *before* they can offload — which is exactly the effort an overwhelmed mind can't spare.
- Existing capture is either too unstructured (a growing pile of notes) or too rigid (forcing folders, tags, projects up front).
- For anxious users, the *reviewing* experience of most productivity tools adds pressure rather than relieving it.

**The gap:** a capture-first tool that asks nothing of the user at the moment of capture, does the sorting automatically, and presents the result in a way that reduces anxiety rather than adding to it.

---

## 4. Target users

**Primary persona — "The Overthinker"**
Has a constant stream of thoughts across every part of life. Feels mental clutter and low-grade anxiety from trying to hold it all. Wants to feel lighter and more in control. Values calm, simplicity, and not being nagged. Will abandon anything that feels like more work.

**Secondary persona — "The Idea Collector"**
Constantly has ideas — brand names, project sparks, things to look into — often at inconvenient moments (walking, commuting). Wants to capture instantly and trust it will resurface in the right place later.

**Secondary persona — "The Juggler"**
Balances work, personal admin, health, relationships, social plans. Has many overlapping to-do lists in different places. Wants one inbox for the mind that routes each item to where it belongs.

All three are individual, private users. This is a personal tool, not a team or collaboration product.

---

## 5. Goals and non-goals

### Goals
- Make capturing a thought effortless and instant, by voice or text.
- Automatically sort each thought into the right area of the user's life.
- Give the user a calm, visual way to see and revisit their thoughts.
- Reduce the mental load and anxiety of "holding it all in my head."
- Keep every user's thoughts strictly private and secure.
- Start small and cheap to run, and grow capability without rebuilding.

### Non-goals (at least initially)
- Not a full task manager, calendar, or project management tool.
- Not a team/shared/collaborative workspace.
- Not a therapy or mental-health treatment product (it may aid reflection, but must not position as clinical care).
- Not a mobile-first or app-store product — this is a web app with login.
- Not aiming for exhaustive integrations with other tools at launch.

---

## 6. Success criteria (business level)

The product is working if:
- A user can go from "I have a thought" to "it's captured and filed" in seconds, without organizing anything themselves.
- Users trust the automatic sorting enough to stop double-checking it.
- Users report feeling *lighter* / less cluttered after dumping — clarity is the felt outcome.
- Users come back and keep dumping (habit formation), rather than trying it once and leaving.
- Nothing captured ever feels lost — users can always find a thought again.

Early signals to watch: repeat usage, number of thoughts captured per user over time, and whether users leave the auto-sorting alone (a sign they trust it) versus constantly re-filing.

---

## 7. The category model (business definition)

Thoughts are sorted along **two independent dimensions**, because a single label can't capture both *where a thought belongs* and *what kind of thought it is*. In the cosmos metaphor, the life area is the **constellation** a star sits in, and the thought type is the **character of the star** (see §2).

### Dimension A — Life area (where it belongs / which constellation)
The bucket in the user's life. Starting set, to be refined:
- **Work** — job, career, professional projects.
- **Personal growth** — learning, self-improvement, ideas, aspirations.
- **Health** — physical and mental wellbeing, fitness, food, medical.
- **Relationships** — family, partner, close personal connections.
- **Friend plans** — social plans, hangouts, people to catch up with.
- **To-dos / admin** — errands, chores, life logistics.
- **Miscellaneous** — anything that doesn't clearly fit.

### Dimension B — Thought type (what it is / the star's character)
- **To-do** — something to act on.
- **Idea** — a spark to keep or explore.
- **Reminder** — a time- or event-linked nudge.
- **Worry** — an anxious or unresolved thought (important for this audience).
- **Note** — a plain thing to remember, no action implied.

A single thought gets one value from each dimension. Example: *"I keep worrying I'll mess up the launch"* → Work + Worry. *"Cool brand name: Lumen"* → Personal growth + Idea.

**Why this matters for the business:** it unlocks views the competition doesn't have — e.g. "show me everything I'm *worried* about" cutting across all constellations, or "everything under *health*" regardless of type. It also enables a dedicated, gentle way to handle worries (see Reflection and the "let it go" shooting-star concept).

### Requirements on the category model
- The starting categories must be treated as a **first draft**, refined based on real usage and how people actually think.
- Users should eventually be able to see and trust which constellation something landed in, and correct it if wrong.
- The system should acknowledge uncertainty rather than force a confident-but-wrong guess (see Clarification).
- A "let it go" / release concept should exist for worries the user can't act on but keeps carrying — turning the tool into something that relieves, not just records.

---

## 8. Functional requirements

Organized by capability and tagged by release phase. **P1 = MVP (build first)**, **P2 / P3 = later enhancements**.

### 8.1 Capture *(P1)*
- The user can enter a thought as **text**.
- The user can enter a thought by **voice**, hands-free, which becomes text.
- Capture must feel instant and low-friction — the fewer steps, the better.
- A single dump may contain **several distinct thoughts**; the product should be able to separate them into individual items rather than storing one blob.
- Capturing must never *require* the user to categorize, tag, or organize anything themselves.
- On capture, the thought appears as a **new star drifting into its constellation** (see §2) — the moment should feel calming and satisfying.

### 8.2 Understanding & sorting *(P1)*
- Each captured thought is automatically assigned a **life area** and a **thought type**.
- When the thought clearly fits, it is filed **silently** — the "magic" of it just landing in the right place in the sky.
- The system keeps a sense of **how confident** it is in each assignment.
- Users can **correct** a wrong assignment; corrections should feel effortless.

### 8.3 Buckets / storage *(P1)*
- Every user's thoughts are stored **privately and separately** from all other users.
- Thoughts persist over time and are never silently lost.
- Each thought retains when it was captured.

### 8.4 Review canvas — the night sky *(P1)*
- The user reviews their thoughts as a **calm, premium starfield** — their personal cosmos (see §2).
- Thoughts can be browsed **by constellation (life area)** and (later) by type.
- The user can **drift, zoom out to the whole sky, and zoom in to a single star**.
- The experience should reduce anxiety — minimal, uncluttered, unhurried — never a demanding list.
- Thoughts must stay easy to read at all times, and any past thought must be easy to find again.

### 8.5 Accounts & privacy *(P1 — non-deferrable once multi-user)*
- Users can **sign up and log in**.
- One user can never see another user's thoughts.
- Thought content is **protected/encrypted** and treated as highly sensitive.
- Users can **export** all their thoughts.
- Users can **delete** their thoughts and their account entirely.
- The product clearly discloses how thoughts are handled, especially anywhere they leave the user's own space to be understood or processed.

### 8.6 Clarification *(P2)*
- When the system is **not confident** where a thought belongs, it can **ask the user a short clarifying question** instead of guessing.
- The clarification can be **spoken back** to the user (the AI talks) as well as shown as text.
- The user controls **how often** the app is allowed to ask — from "only when truly stuck" to "ask me often." Overthinkers may want it near-silent.

### 8.7 Reflection mode — traveling to a star *(P2 / P3)*
- On demand, the user can ask the app to help them **think a thought through** — especially a worry — moving closer to that single star while the rest of the sky recedes.
- The app asks **progressively deeper questions** (a guided "5 Whys"-style deep-dive) to help the user reach the root of what's bothering them.
- This runs as a **natural back-and-forth conversation**, including by voice.
- It always reaches a gentle close — a short synthesis, a reframe, and optionally one small action or a "let it go" release (the shooting star). It must never spiral or dwell.
- **Framing constraint:** positioned as reflection/journaling, **not therapy**. If a thought signals genuine distress, it should gently point toward real support and not attempt to act as a counsellor.

### 8.8 Insights *(P3)*
- Over time, surface **patterns** — e.g. recurring worries, which constellations hold most of the user's attention, a weekly review.
- Help the user see the shape of their universe, not just individual stars.
- Purely additive; the product must be fully useful without it.

---

## 9. Non-functional requirements (business framing)

- **Calm & trust:** every interaction should leave the user feeling lighter and in control. Tone, pace, and visual restraint are product requirements, not polish.
- **Privacy & confidentiality:** thoughts are among the most personal data a person has. Privacy is a core promise and a differentiator — treat it as such in both handling and messaging.
- **Low, predictable running cost:** start cheap. The expensive, "chatty" capabilities (talk-back, reflection conversations) are deliberately deferred and, when added, should be **opt-in and capped** so a small number of heavy users can't blow up costs. Default experience should stay near-zero cost per use.
- **Reliability:** captured thoughts must never be lost. Trust collapses the first time something disappears.
- **Responsiveness:** capture must feel instant; sorting can happen quickly in the background.
- **Accessibility & simplicity:** usable by non-technical people; voice-first for moments when typing is too much friction. The cosmic visuals must offer a reduced-motion / calmer mode and always meet readability and contrast needs.
- **The experience must scale visually:** as a user's sky fills with thousands of stars, it must stay calm, legible, and navigable — never a cluttered mess.
- **Graceful growth:** each capability layer is independent, so the product can stop at any phase and still be complete, and enhancements clip on without rework.

---

## 10. Release plan (start small, then enhance)

### Phase 1 — MVP (prove the core loop)
Text and voice capture → automatic splitting and sorting → private per-user storage → the calm night-sky review → login and basic privacy. Deliberately excludes talk-back, reflection, and insights. Goal: prove that effortless capture + trustworthy auto-sorting + a calm cosmic review actually delivers the "clarity" feeling. Kept cheap to run.

### Phase 2 — Make it smarter and more conversational
Add clarification (ask when unsure, optionally spoken) with user-controlled chattiness, and begin reflection mode. Introduces the first paid/voice capabilities — gated and cost-controlled.

### Phase 3 — Make it insightful
Full guided reflection experience (traveling to a star), shooting-star "let it go," and patterns/insights over time (recurring worries, weekly review). Turns the tool from an organizer into a genuine clarity companion.

---

## 11. Out of scope (for now)
- Team, shared, or collaborative use.
- Native mobile apps / app-store distribution.
- Deep two-way integrations with external tools (calendars, task apps, etc.).
- Clinical or mental-health treatment functionality.
- Monetization mechanics beyond deciding what stays free vs. gated (to be defined).

---

## 12. Key risks & considerations
- **Trust in auto-sorting:** if users don't trust the filing, they'll re-organize manually and the core value evaporates. Handling uncertainty gracefully (asking vs. guessing wrong) is critical.
- **Sensitivity of data:** a privacy incident would be uniquely damaging given the nature of the content. This raises the bar on privacy and on any third parties involved in understanding thoughts.
- **Emotional safety:** reflection features touch vulnerable states. The line between "helpful reflection" and "posing as therapy" must be held firmly.
- **Cost creep from voice/AI conversation:** must stay opt-in and capped, or a few power users make the economics unworkable.
- **The metaphor must not fight usability:** the cosmic experience is the differentiator, but it can't get in the way of reading, finding, or capturing a thought. Motion sensitivity, contrast, and clutter-at-scale are real risks to manage.
- **Crowded space:** several capture-and-classify tools exist. The moat is the calm premium cosmic experience and the clarity/anxiety-relief angle, not the classification itself.

---

## 13. Open questions / decisions to make
- What is the **refined** final category list (constellations), based on how people actually think?
- Is the product's hero the **capture** (fastest possible offload) or the **review** (calm cosmic clarity view)? This shapes where design effort goes first.
- Where is the line between **free** and **paid/gated**, especially for voice and reflection?
- How chatty should clarification be **by default**?
- What is the right **tone and personality** for the app, and for the voice when it speaks back?
- How far to push the cosmos metaphor before it risks getting in the way of speed and legibility?
