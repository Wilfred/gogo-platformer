# Gogo Platformer

A low-poly 3D platformer made for, and designed with, a young child. He comes up
with ideas, and we build them and play them together.

## Design constraints

**Accessible**

- Keep the controls few, simple and forgiving. Everything must work with both
  keyboard and touch.
- No dying, game overs, time limits or lost progress. Falling means a splash and
  a swim back.
- Every gem and place must be reachable without precise jumps, and there must
  never be anywhere to get stuck.
- Keep on-screen text short, in simple words, and don't rely on reading: show
  what to do with shapes, colour and movement.

**Playful**

- Bright, chunky and low-poly. Monsters can be silly or a bit grumpy, but never
  gory or really scary.
- Reward exploring and climbing on things. If it looks climbable, it should be.
- Prefer something fun to touch or discover over extra rules or menus.

**Easy to iterate on**

- Build his idea as he described it, in a small playable version first, then
  change it after he has tried it.
- Keep designs (places, creatures, colours, sizes) as simple data or small
  functions in `src/designs.ts` and `src/level.ts`, so they are quick to change or swap.
- Don't remove or redesign his earlier creations unless asked.

## Workflow

- Always commit and push to `main` as we work. Each push deploys to
  <https://wilfred.github.io/gogo-platformer/>, where we look at the latest
  version. Never force-push.
- Before pushing, run `npm run build` and play the change in a browser, so the
  live game is never broken.
- After pushing, check that the deploy succeeded, and say what to try and where
  to find it in the game.

## Code

- `npm run dev` starts a local server. `npm run build` type-checks and builds.
- `src/designs.ts`: what is in each level: islands, gems, baddies, trees, colours
  and song. Add `#snow`, `#monster`, `#volcano` or `#toilet` to the address
  to start in that level.
  Each level also needs a picture button in the pause menu in `index.html`.
- `src/level.ts`: builds a level from its design, including the statues.
- `src/toilet.ts`: the giant toilet, its ladders, gurgling, flushing, climbing
  up buildings and dying, and the toilet rolls.
- `src/volcano.ts`: the volcano, its lava streams and its eruptions.
- `src/lava.ts`: how lava looks.
- `src/gems.ts`: how gems look, sparkle and drop.
- `src/baddies.ts`: how the monsters behave, including the big one.
- `src/monster.ts`: how the monsters look and all their moves.
- `src/songs.ts`: the tunes, chords, basslines and beats for each level.
- `src/sound.ts`: the instruments that play them, and the sound effects, all made
  with Tone.js.
- `src/player.ts`: movement, climbing and swimming. Speeds are at the top.
- `src/character.ts`: the person, their hairstyles and their animation.
- `src/looks.ts`: the hairstyles and colours to choose from.
- `src/dressup.ts`: the screen for choosing them.
- `src/camera.ts`, `src/input.ts`, `src/particles.ts`: camera, controls, effects.
- `src/main.ts`: game loop, hints, gem counting, winning and changing level.
- Prefer existing libraries over custom code.
