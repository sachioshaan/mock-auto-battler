# Mock Auto Battler

A browser auto-chess style PVE prototype with 25 characters. No build step.

Run: open `index.html` in a browser (or `python3 -m http.server`).
Test: `node test.js` (bots play 30 full runs headlessly).

## How to play
- Buy characters from the shop (gold), click a unit then a board cell or bench slot to place it.
- Board size equals your level. Buy XP to level up.
- Three identical units merge into a stronger star unit.
- Press Start Battle. Units fight automatically; mana fills and triggers a class skill.
- Survive 20 rounds. Rounds 5, 10, 15, 20 have bosses. Losing a round costs HP.
- Interest: +1 gold per 10 held, up to +5.

## Characters
5 classes (Warrior, Guardian, Mage, Ranger, Assassin) x 5 origins (Fire, Frost, Forest, Shadow, Holy) = 25 unique characters, 5 per cost tier (1-5).
Synergies trigger at 2 and 4 distinct characters sharing a trait. Data lives in `js/data.js`.
