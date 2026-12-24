export const TICK_RATE = 30;
export const TICK_DT = 1 / 30;
export const MAX_PLAYERS = 16;
export const NAME_MAX_LEN = 16;
export const DEFAULT_NAME = 'Cowboy';

export const PLAYER_HALF_WIDTH = 0.3;
export const PLAYER_HEIGHT = 1.8;
export const EYE_HEIGHT = 1.6;
export const HEAD_BOTTOM = 1.45;
export const LOW_DROP = 0.55;                   // crouching: eyes, hat and chin this much lower (the body that bumps into things stays as tall)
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
export const KILLS_TO_WIN = 40;       // Team Deathmatch
export const MATCH_TIME = 600;        // Team Deathmatch and Gun Game: one long fight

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
export const BOMB_RADIUS = 15;
export const BOMB_DAMAGE = 200;
export const PLANT_REWARD = 300;
export const DEFUSE_REWARD = 300;
export const PICKUP_RANGE = 1.2;
export const DEFUSE_RANGE = 1.8;
export const SNEAK_FACTOR = 0.45;
export const QUIET_PUSH = 0.6;                  // a stick pushed no farther than this walks without a sound
export const HORSE_SPEED = 10;          // a rider is nearly twice as fast as a walker
export const HOOKED_SPEED = 14;        // a horse that is hooked on cigarettes (server/combos.js)
export const HORSE_JUMP = 9;            // clears a crate or a fence
export const HORSE_SEAT = 0.85;         // how much higher a rider sits
export const HORSE_REACH = 2.2;
export const WADE_FACTOR = 0.55;        // wading through the creek: this much of the usual speed, and a poor jump
export const HORSE_TRAMPLE = 40;        // damage for an enemy ridden down at a gallop
export const RIDE_SPREAD = 0.012;       // a saddle is no shooting rest, and worse at a gallop
export const CALM_SPREAD = 0.6;         // the steady hand of a Last Smoke (server/combos.js)
export const BOT_SKILLS = Object.freeze({ easy: { react: 1.7, miss: 1.9 }, normal: { react: 1, miss: 1 }, hard: { react: 0.55, miss: 0.5, head: 0.6 } });
export const SILENT_USE_TICKS = 10;
export const STARVED_TICKS = 3;                  // ticks without any input before the server lets a player fall or slide on its own

export const TEAMS = ['outlaws', 'lawmen'];
export const TEAM_NAMES = { outlaws: 'Outlaws', lawmen: 'Lawmen' };
export const TEAM_MARKS = { outlaws: '◆', lawmen: '●' };      // so that nobody has to tell the sides apart by colour alone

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
export const HATS = 6;
export const SCARF_COLORS = ['#c0392b', '#2e86c1', '#27ae60', '#f1c40f', '#8e44ad', '#f4efe2', '#1d1d22', '#e67e22'];

export const AWAY_GRACE = 15;          // seconds a cowboy stays standing in the round after his connection dropped
export const QUIET_LIMIT = 30;          // seconds a connected page may say nothing (a locked phone, another tab in front) before its cowboy falls asleep
export const ABANDON_GRACE = 90;       // seconds a match waits when every person has dropped out

// team calls
export const PING_INTERVAL = 1.5;
export const PING_RANGE = 90;
export const SHOUT_INTERVAL = 2;
export const SHOUT_COUNT = 4;
export const SMOKE_LINE = 'Erstma ene roochen';
export const HORSE_SMOKE_LINE = 'Gaul muss auch erstma ene roochen';   // Z next to a horse: the horse has one instead

// Burning Habit (server/habit.js, cigarette.js, blaze.js): the cigarette is a wind-up, a habit and a fire.
export const DYING_HP = 25;          // lighting up below this, the smoker talks about dying
export const LIGHT_TIME = 0.8;         // lighting up, the gun lowered
export const SMOKE_TIME = 10;          // a cigarette burns this long
export const KNOCK_AT = 20;            // a hit this hard knocks it out of the mouth
export const HABIT_NAMES = ['Casual', 'Smoker', 'Hooked', 'Chain smoker'];
export const HABIT_PRICE = [0, 5, 10, 15];          // health, paid when lighting up
export const HABIT_STEADY = [0.7, 0.6, 0.5, 0.4];   // spread while smoking
export const HABIT_SHAKE = [1, 1.2, 1.4, 1.7];      // spread without a cigarette (withdrawal)
export const CALM_AFTER = [3, 3, 3, 1.5];           // seconds of burning before the Dead Calm shot is ready
export const CALM_BONUS = [0, 0.1, 0.2, 0.3];       // the Dead Calm shot's extra damage
// The level of a habit of n cigarettes: 0-2 Casual, 3-4 Smoker, 5-6 Hooked, 7+ Chain smoker.
export const habitLevel = n => (n < 3 ? 0 : n < 5 ? 1 : n < 7 ? 2 : 3);
