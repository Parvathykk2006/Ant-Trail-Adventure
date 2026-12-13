# Ant Trail Adventure (Ant Run)

A fun 2D runner game where a little ant jumps over puddles, rocks and bees, collects sugar cubes and unlocks new levels. Built with plain HTML, CSS and JavaScript on the HTML5 Canvas. It works on laptops and phones.

**Play it here:** https://ant-trail-adventure.vercel.app/

<!--
Add your screenshots after uploading them to a "screenshots" folder, then delete this line and the closing line below.

![Level select](screenshots/levels.png)
![Gameplay](screenshots/gameplay.png)
![Night level](screenshots/night.png)
-->

## Features

- **8 levels** with a different theme each: Sunny Meadow, Pebble Path, Sugar Hills, Sunset Trail, Rainy Forest, Moonlit Garden, Storm Valley and Ant King Run.
- **Unlock system:** finish a level to unlock the next one. Progress is saved in the browser.
- **A speciality in every level:** extra sugar, rock bonus points, big hills, double sugar, bouncy mushrooms, magnet nights, free Rain Leaves and shield sacks.
- **Star ratings:** earn 1 to 3 stars on each level by collecting sugar.
- **Obstacles:** water puddles, rocks and flying bees (from Level 3).
- **Power-ups:** Rain Leaf shield, sugar sack (shield and double speed), sugar magnet and bounce mushrooms.
- **Smooth gameplay:** double jump, fast drop, hills and slopes, lake boat crossing, and combo points up to x10.
- **Fair start:** a 3-2-1 countdown and a safe start zone.
- **Nice graphics:** day, evening, night and rain, scrolling hills, clouds, stars, fireflies, particles and screen shake.
- **Phone friendly:** tap to jump, swipe down to drop, and a drop button on touch screens.
- **Extras:** sound effects (with mute), pause, best score and a level progress bar.

## Controls

| Action | Keyboard | Phone |
| --- | --- | --- |
| Jump / double jump | Space, Up arrow or W | Tap the screen |
| Fast drop | Down arrow or S | Swipe down or use the drop button |
| Board the lake boat | E (or jump near the boat) | Tap near the boat |
| Pause | P | Pause button |

## Tech Stack

- HTML5, CSS3 and JavaScript (ES modules)
- HTML5 Canvas 2D for all graphics
- Web Audio API for sound effects
- Browser localStorage for best score, unlocked levels and stars
- Deployed on Vercel

## Project Structure

```
ant-trail-adventure/
├── index.html
├── README.md
└── src/
    ├── main.js      (game logic, levels and drawing)
    └── styles.css   (menus, HUD and phone layout)
```

## Run on Your Computer

The game uses JavaScript modules, so open it through a small local server (double-clicking `index.html` will not work).

**Option 1: VS Code**
1. Install the "Live Server" extension.
2. Right-click `index.html` and choose **Open with Live Server**.

**Option 2: Terminal**
1. Install Node.js.
2. In the project folder, run `npx serve`.
3. Open the link shown in the terminal.

## Credits and Licence

- All graphics are drawn with code. There are no copied images or characters.
- All sounds are generated with the Web Audio API. There are no audio files.
- Font: Fredoka from Google Fonts (SIL Open Font License).

## Author

Built by Parvathy K K as a BTech project.
