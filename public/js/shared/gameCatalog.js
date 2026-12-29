export const GAME_CATALOG = [
  {
    id: 'stickman-showdown',
    name: 'Stickman Showdown',
    tagline: 'Topple towering wooden block buildings onto rivals with rockets, grenades & wild weapons!',
    minPlayers: 1,
    maxPlayers: 8,
    status: 'playable',
    controlsHint: 'Stick moves relative to you: Up=Away, Down=Toward you • Jump • Shoot',
  },
  {
    id: 'crashout',
    name: 'Crashout',
    tagline: 'Race into traffic. Chain wrecks for medals and the biggest payout!',
    minPlayers: 1,
    maxPlayers: 8,
    status: 'playable',
    controlsHint: 'Tap green to launch • Steer & boost • Push the wreck and tap Crashbreaker',
  },
  {
    id: 'pixel-hoops',
    name: 'Pixel Hoops 1-on-1',
    tagline: '8-bit NES 1-on-1 half-court hoops. First to 11, winner stays on!',
    minPlayers: 1,
    maxPlayers: 8,
    status: 'playable',
    controlsHint: 'Offense: JUKE (crossover/spin) • hold SHOOT (pull away to fadeaway, drive close to dunk) • Defense: BLOCK • STEAL',
  },
  {
    id: 'tabletop-basketball',
    name: 'Trademarked Basketball League Live Jam Dos Mil Veintisiete',
    tagline: 'Fully 3D basketball: 2v2 or 5v5, arcade or simulation, fictional stars and turbo dunks.',
    minPlayers: 1,
    maxPlayers: 8,
    status: 'playable',
    controlsHint: 'Move • Shoot hold/release • Juke/block • Pass • Turbo • Switch',
  },
];

export function getGameDefinition(gameId) {
  return GAME_CATALOG.find((g) => g.id === gameId) || null;
}
