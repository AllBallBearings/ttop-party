import { TabletopBasketballClient } from './tabletopBasketballClient.js';
import { CrashoutClient } from './crashoutClient.js';
import { StickmanShowdownClient } from './stickmanShowdownClient.js';
import { PixelHoopsClient } from './pixelHoopsClient.js';

const CLIENT_GAMES = {
  crashout: CrashoutClient,
  'stickman-showdown': StickmanShowdownClient,
  'pixel-hoops': PixelHoopsClient,
  'tabletop-basketball': TabletopBasketballClient,
};

export function createClientGame(gameId, boardRoot, config, selfPlayerId, context) {
  const GameClass = CLIENT_GAMES[gameId];
  if (!GameClass) return null;
  return new GameClass(boardRoot, config, selfPlayerId, context);
}
