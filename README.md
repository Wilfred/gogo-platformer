# Gogo Platformer

A small low-poly 3D platformer. Run, jump, climb and swim around the islands to
find all the gems, then climb to the red flag. There are five levels: sunny
islands with a giant stone monster, a [snowy
one](https://wilfred.github.io/gogo-platformer/#snow) with a giant snowman,
[one big monster](https://wilfred.github.io/gogo-platformer/#monster) with all
the gems, [a
volcano](https://wilfred.github.io/gogo-platformer/#volcano) in a sea of lava, and [a giant gurgling
toilet](https://wilfred.github.io/gogo-platformer/#toilet) that climbs up buildings, with gems in its bowl of lava.
You choose your hair and clothes before you start.

**[Play it in your browser](https://wilfred.github.io/gogo-platformer/)**

## Running

```bash
npm install
npm run dev
```

`npm run build` writes a static site to `dist/`. Every push to `main` is deployed
to <https://wilfred.github.io/gogo-platformer/>.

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
| Pause, choose a level | Escape or the pause button | Pause button       |
| Sound on / off | M or the speaker button         | Speaker button        |

On an iPad or phone the stick and buttons appear on the screen. If a keyboard is
attached, they hide when it is used and come back with a touch. To play full
screen on an iPad, open the game in Safari, tap Share and then Add to Home
Screen.

Watch out for the grumpy little monsters: they bump you away, but jump on their
heads and they squash flat, bounce you up and disappear.

Built with [Three.js](https://threejs.org), [Rapier](https://rapier.rs) for
collisions, [nipplejs](https://github.com/yoannmoinet/nipplejs) for the touch
stick, [Tone.js](https://tonejs.github.io) for sound and [Vite](https://vite.dev). The levels are laid out in
`src/designs.ts`.
