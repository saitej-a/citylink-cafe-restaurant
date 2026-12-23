# CLAUDE.md — CityLink Café & Restaurant Project Constitution

> **Venue:** CityLink Café and Restaurant (`సిటీలింక్ కేఫ్ & రెస్టారెంట్` / `सिटीलिंक कैफे एंड रेस्टोरेंट`)  
> **Location:** Sapthagiri Colony, Karimnagar, Telangana 505001 (Hasnapur / Bypass Road vicinity)  
> **Instagram:** `@citylink_cafe_and_restaurant`  
> **Mission:** Awwwards-caliber, non-AI-looking, trilingual (`EN` / `తెలుగు` / `हिन्दी`) interactive 3D flagship website built with Vite, React 19, TypeScript (strict), Tailwind CSS v4, Three.js / React Three Fiber, custom GLSL shaders, GSAP + ScrollTrigger, and Lenis.

---

## 1. Execution & Subagent Governance

- **Strict Phase-by-Phase Execution:** Build one phase at a time (Phase 0 → Phase 6). Do not skip or merge phases. Verify `tsc --noEmit` and `npm run build` at the end of every phase (starting Phase 1) and wait for explicit approval before advancing.
- **Specialist Delegation:**
  - `3d-geometry-sculptor` — Procedural CAD meshes (`LatheGeometry`, `TubeGeometry`, `ExtrudeGeometry`), grounding math, and `ModelSlot.tsx` GLB adapter.
  - `pbr-shader-lighting-artist` — Procedural offscreen-canvas PBR maps, GLSL steam & light-dapple shaders, studio `<Lightformer>` `<Environment>`, and Day/Night lighting rig.
  - `i18n-indic-typographer` — Typed `en` / `te` / `hi` dictionaries, natural regional copy, Indic font loading, and script-safe CSS/motion overrides.
  - `3d-qa-performance-auditor` — **Read-only** post-implementation audit of WebGL memory, FPS, disposal, normals, and framing.
- **Parallelism Rule:** Run subagents concurrently **only** when modifying disjoint files. Always run `3d-qa-performance-auditor` **after** 3D implementation completes.

---

## 2. Anti-AI-Slop Design System & Dual-Atmosphere Tokens

### Forbidden Patterns
- **NO** purple/neon SaaS gradients, glowing card borders, generic 3-column icon grids, or spinning geometric torus knots.
- **NO** cliché AI hospitality copy ("indulge in a symphony of flavors", "culinary odyssey", "elevate your palate").
- **NO** flat `MeshStandardMaterial({ color: ... })` or primitive cylinders/spheres as finished 3D props.
- **NO** character-level string splitting (`split('')`) in text animations.

### Warm Architectural Hospitality Palette
Defined as CSS custom properties in `src/index.css` and interpolated cleanly between atmospheres:

| Token | Morning Café (`day`, ~5400K) | Evening Bistro (`night`, ~2700K) | Role |
| :--- | :--- | :--- | :--- |
| `--bg-primary` | `#F3ECE1` (Warm Linen) | `#14110F` (Espresso Charcoal) | Primary page canvas |
| `--bg-elevated` | `#EAE0D0` (Travertine Cream) | `#1D1815` (Roasted Umber) | Cards, drawers, sticky panels |
| `--ink-primary` | `#1B1613` (Espresso Ink) | `#F2EAE0` (Warm Cream) | Headings & primary copy |
| `--ink-muted` | `#5E5248` (Warm Taupe) | `#A6998C` (Aged Parchment) | Metadata, notes, secondary text |
| `--accent-primary` | `#B55635` (Terracotta Clay) | `#C9A46B` (Aged Brass) | Key actions, active indicators |
| `--accent-secondary` | `#303B31` (Botanical Olive) | `#C86440` (Warm Ember) | Dietary pills, secondary highlights |
| `--hairline` | `rgba(27, 22, 19, 0.14)` | `rgba(242, 234, 224, 0.14)` | `1px` architectural dividers |

- **Surface Texture:** Subtle `0.035` opacity SVG/canvas film grain overlay + `1px` architectural hairlines (`--hairline`).

---

## 3. Script-Safe Trilingual Typography (`EN` / `TE` / `HI`)

- **Font Pairing:**
  - `en`: `Instrument Serif` (display) · `Plus Jakarta Sans` (body) · `JetBrains Mono` (labels/prices/coords)
  - `te`: `Tiro Telugu` (display) · `Hind Guntur` / `Noto Sans Telugu` (body)
  - `hi`: `Tiro Devanagari Hindi` (display) · `Noto Sans Devanagari` (body)
- **Mandatory `[data-lang="te"]` & `[data-lang="hi"]` Rules:**
  - `letter-spacing: 0 !important` on all Indic display and body text (prevents broken ligatures and conjuncts).
  - Display `line-height >= 1.38`; body `line-height >= 1.7` (prevents clipping of Telugu *ottulu* / Devanagari *matras*).
  - Reveal mask wrappers (`TextReveal`) MUST animate by **lines or words** (never characters) with `py-[0.15em]` / `-my-[0.15em]` vertical clip padding.
  - Switching languages updates `<html lang="..." data-lang="...">` and triggers `ScrollTrigger.refresh()` after font/layout settle (`document.fonts.ready`).

---

## 4. 3D Craft & WebGL Performance Budgets

- **Scale & Grounding:** Real-world meters; exact `y = 0` contact math with zero floating gaps or z-fighting.
- **Procedural Geometry:** `LatheGeometry` (`>= 64` radial segments, rolled lip, foot ring, wall thickness), `TubeGeometry` handles, beveled `ExtrudeGeometry` plinths, sculpted coffee beans & brass spoon, plus `ModelSlot.tsx` (`useGLTF` with Draco/Meshopt + `Box3` auto-normalization).
- **Rendering Targets:**
  - `dpr={[1, 2]}` and `THREE.ACESFilmicToneMapping`.
  - Offscreen `IntersectionObserver` pausing when the hero canvas leaves the viewport.
  - Zero allocations inside `useFrame`; all `BufferGeometry`, `Material`, `ShaderMaterial`, and `CanvasTexture` instances memoized (`useMemo`) and disposed on unmount.
  - Procedural `<Environment>` using `<Lightformer>` studio rigs (zero external HDRI network dependency).
  - Respect `prefers-reduced-motion` across Lenis, GSAP, and R3F motion rigs.

---

## 5. Business Ground Truth & Owner-Verification Slots

All verified facts and owner-modifiable config live centrally in `src/data/citylink.ts`:
- **Hours:** Default `8:30 AM – 11:30 PM` (`// TODO: VERIFY`)
- **WhatsApp Booking Number:** `+91 XXXXX XXXXX` placeholder (`// TODO: VERIFY`)
- **Google Maps URL:** Sapthagiri Colony, Karimnagar search/pin fallback (`// TODO: VERIFY` exact Place ID URL)
- **Menu Pricing (`₹`) & Dish Photography / `.glb` Paths:** Structured in `src/data/citylink.ts` with `// TODO: VERIFY` annotations for owner handover.
