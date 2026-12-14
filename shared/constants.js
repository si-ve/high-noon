export const TICK_RATE = 30;
export const TICK_DT = 1 / 30;
export const MAX_PLAYERS = 16;
export const NAME_MAX_LEN = 16;
export const DEFAULT_NAME = 'Cowboy';

export const PLAYER_HALF_WIDTH = 0.3;
export const PLAYER_HEIGHT = 1.8;
export const EYE_HEIGHT = 1.6;
export const HEAD_BOTTOM = 1.45;
export const HEAD_HALF_WIDTH = 0.2;
export const WALK_SPEED = 5.5;
export const JUMP_VELOCITY = 7.0;
export const GRAVITY = 20;
export const PITCH_LIMIT = 1.5;
export const MAX_HP = 100;
export const HEADSHOT_MULTIPLIER = 2;

export const FREEZE_TIME = 12;
export const ROUND_TIME = 120;
export const ROUND_END_TIME = 5;
export const MATCH_END_TIME = 10;
export const ROUNDS_TO_WIN = 8;

export const START_MONEY = 800;
export const MAX_MONEY = 16000;
export const WIN_REWARD = 3250;
export const LOSS_BASE = 1400;
export const LOSS_STEP = 500;
export const LOSS_MAX = 3400;

export const INPUT_QUEUE_MAX = 8;
export const MAX_INPUTS_PER_TICK = 3;
export const INTERP_DELAY_MS = 70;
export const DEFAULT_PORT = 3000;
export const MAX_MESSAGE_BYTES = 2048;

// Dynamite objective
export const PLANT_TIME = 3;
export const DEFUSE_TIME = 6;
export const BOMB_TIME = 40;
export const BOMB_RADIUS = 18;
export const BOMB_DAMAGE = 200;
export const PLANT_REWARD = 300;
export const DEFUSE_REWARD = 300;
export const PICKUP_RANGE = 1.2;
export const DEFUSE_RANGE = 1.8;
export const SNEAK_FACTOR = 0.45;
export const SILENT_USE_TICKS = 10;

export const TEAMS = ['outlaws', 'lawmen'];
export const TEAM_NAMES = { outlaws: 'Outlaws', lawmen: 'Lawmen' };

export const PHASE_RULES = {
  lobby: { move: true, fire: true, buy: true },      // warm-up
  freeze: { move: false, fire: false, buy: true },
  live: { move: true, fire: true, buy: false },
  roundEnd: { move: true, fire: true, buy: false },
  matchEnd: { move: false, fire: false, buy: false },
};
export const CARRIER_IDLE = 15;       // seconds without any key or mouse movement before the bundle moves to another outlaw
export const MAX_REWIND = 0.3;       // lag compensation: how far back a shot may look
export const FAN_INTERVAL = 0.12;    // fanning the hammer: seconds between shots
export const FAN_SPREAD = 0.075;

// Western features
export const SHOWDOWN_HOLD = 3;      // seconds of no firing before "DRAW!"
export const SHOWDOWN_BONUS = 500;
export const WANTED_STREAK = 3;
export const BOUNTY = 600;
export const DRINK_TIME = 1.5;
export const WHISKEY_HEAL = 50;
export const TIPSY_TIME = 4;
export const KEG_DAMAGE = 80;
export const KEG_RADIUS = 5;
export const LASSO_RANGE = 12;
export const LASSO_TIME = 0.8;     // seconds of being dragged
export const DUEL_RANGE = 20;      // how far a challenge carries
export const HATS = 3;
export const SCARF_COLORS = ['#c0392b', '#2e86c1', '#27ae60', '#f1c40f', '#8e44ad'];

export const ABANDON_GRACE = 90;       // seconds a match waits when every person has dropped out

// team calls
export const PING_INTERVAL = 1.5;
export const PING_RANGE = 90;
export const SHOUT_INTERVAL = 2;
export const SHOUT_COUNT = 4;
