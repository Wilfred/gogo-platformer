# Gogo Platformer

A small low-poly 3D platformer. Run, jump, climb and swim around the islands to
find all 12 gems, then climb the spire to the red flag.

## Running

```bash
npm install
npm run dev
```

`npm run build` writes a static site to `dist/`.

## Controls

| Action         | Keyboard and mouse              | Touch                 |
| -------------- | ------------------------------- | --------------------- |
| Move           | WASD or arrow keys              | Left stick            |
| Look           | Mouse (click to capture) or drag | Drag                 |
| Jump           | Space                           | Jump                  |
| Climb          | Push into any rock wall         | Push into any rock wall |
| Leap off / let go of a wall | Space / Shift      | Jump / Down           |
| Dive / rise    | Shift or C / hold Space         | Down / hold Jump      |
| Restart        | R                               |                       |

Built with [Three.js](https://threejs.org), [Rapier](https://rapier.rs) for
collisions, [nipplejs](https://github.com/yoannmoinet/nipplejs) for the touch
stick and [Vite](https://vite.dev). The level layout is at the top of
`src/level.ts`.
