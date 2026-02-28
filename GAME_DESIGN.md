# Pearl Spin — Game Design Document

## 1. Core Game Concept

Ocean Tunnel Roll is an underwater-themed reflex game.

The player controls a glowing sea ball traveling forward through a cylindrical tube that goes into the screen. The tube contains holes around its outer perimeter. The player must rotate around the inside of the tube to avoid falling through holes.

The game is fast, simple, and designed to be playable by a child.

---

## 2. Core Controls

| Key         | Action                  |
|-------------|-------------------------|
| Left Arrow  | Rotate Counter-Clockwise |
| Right Arrow | Rotate Clockwise        |
| F           | Rotate Counter-Clockwise |
| J           | Rotate Clockwise        |

- Movement is rotational only.
- The ball does NOT move left/right in space.
- The ball rotates around a fixed circular path.

---

## 3. Core Mechanics

### Ball Behavior

- The ball is locked to the inner radius of the tube.
- The ball has:
  - `angle`
  - `rotationSpeed`
  - `radius`
- Pressing keys adjusts angular velocity.
- Forward motion is automatic (illusion created by moving tube sections).

### Tube Behavior

- The tube is divided into sections.
- Each section may contain:
  - One or more holes (defined by angle ranges).
- Tube sections move toward the player to simulate forward motion.
- When a section reaches the ball's depth:
  - If ball angle overlaps hole angle → player falls → **game over**.
  - Otherwise → safe.

---

## 4. Game Loop Structure

The game loop should follow this order:

1. Handle Input
2. Update Ball Rotation
3. Update Tube Position
4. Check Collisions
5. Render Scene
6. Repeat

Use `requestAnimationFrame()`.

---

## 5. Collision Rules

Collision occurs when:

- A tube section reaches the collision depth
- AND the ball's angle falls inside a hole's angle range

Angle comparison should:

- Normalize angles between 0–2π (or 0–360°)
- Properly handle wrap-around cases

---

## 6. Visual Style Guidelines

**Theme:** Underwater / Bioluminescent / Magical

**Visual Goals:**

- Deep blue and teal color palette
- Glowing ball (pearl or magic orb)
- Soft gradients
- Bubble particle trail
- Light rays / subtle fog
- Cartoon-friendly (not dark or scary)

---

## 7. Difficulty Progression

Level variables to scale:

- Rotation speed sensitivity
- Tube forward speed
- Hole size
- Number of holes per section
- Moving or rotating tube sections (later)

Start easy.

---

## 8. Architecture Guidelines

Keep files modular:

```
/src
  main.js
  gameLoop.js
  input.js
  ball.js
  tube.js
  collision.js
  renderer.js
```

**Principles:**

- Keep logic separate from rendering.
- Avoid putting everything in one file.
- Keep constants in a dedicated section or config file.
- No duplicated logic.

---

## 8a. Bundling

Pearl Spin uses [esbuild](https://esbuild.github.io/) to bundle all source modules into a single `bundle.js` file. This allows `index.html` to be opened directly from Finder as a `file://` URL — no server or terminal required.

**After editing any file under `src/`, rebuild the bundle:**

```bash
npm run build
```

**Available scripts:**

| Command | Description |
|---|---|
| `npm run build` | One-time build — bundles and minifies `src/main.js` → `bundle.js` |
| `npm run dev` | Watch mode — rebuilds automatically on every source file save |

**How it works:**

- `index.html` loads `bundle.js` via a plain `<script src="bundle.js">` tag
- esbuild bundles all `import`/`export` statements in `src/` into a single self-contained IIFE
- The bundled file has no external dependencies and works without a web server

**Never edit `bundle.js` directly** — it is generated from the `src/` files and will be overwritten on the next build.

---

## 9. Non-Goals (For MVP)

Do NOT add yet:

- Powerups
- Enemies
- Boss fights
- 3D rendering engine
- Sound system complexity
- Mobile controls

Focus on a clean playable core first.

---

## 10. MVP Definition (Minimum Playable Version)

The MVP is complete when:

- Ball rotates smoothly.
- Tube sections move toward the player.
- At least one hole type exists.
- Collision detection works.
- Game over state triggers.
- Game can restart.

Nothing more is required for MVP.

---

## 11. Code Quality Rules

- Use clear variable names.
- No magic numbers (use constants).
- Keep functions small.
- Comment math logic clearly.
- Keep rotation math consistent (radians or degrees — choose one and stick to it).

---

## 12. Future Feature Hooks (Do Not Implement Yet)

Planned future expansions:

- Collectible pearls
- Jellyfish hazards
- Score system
- High score tracking
- Level system
- Moving holes
- Rotating tube sections
- Boss creature at end

These must not complicate MVP.

---

## 13. Design Philosophy

This game is:

- Simple
- Clean
- Fun
- Kid-friendly
- Easy to understand

Every feature must pass this test:

> "Would a 10-year-old immediately understand this?"

If not, simplify it.

---

## 14. Tone Reminder

This is a collaborative creative project. Keep the experience playful, colorful, and magical.

The game should feel like:

> A glowing pearl racing through a magical ocean tunnel.
