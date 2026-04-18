# Explorer vs Dragon

A small Cocos Creator 3.8.8 card-battle prototype.

## Gameplay

- You have 10 actions to defeat the dragon.
- Cards are red (physical) and blue (magic), values 1-5.
- Move valid top runs between piles to organize cards.
- Drag picked cards to the damage zone to attack.
- Dragon has dynamic physical/magic resistance each turn.

## Controls

- Click a pile to pick movable top cards.
- Click another pile to place (or drag and release on target).
- Drag to damage zone to deal damage.
- Click `玩法说明` for in-game help.

## Project Structure

- `assets/Scripts/GameData.ts`: game data models and config
- `assets/Scripts/GameLogic.ts`: core rules and calculations
- `assets/Scripts/GameUI.ts`: rendering and interactions

## Run

1. Open with Cocos Creator 3.8.8.
2. Open `assets/scene.scene`.
3. Click Preview.

## Notes

- Editor cache/build artifacts are ignored by `.gitignore`.
- This repository keeps only source and necessary project settings.
