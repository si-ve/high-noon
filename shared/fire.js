// A patch of fire on wood grows from the radius it starts with (r) to a larger one (to) within GROW_TIME seconds from `born`. Both
// ends work it out from the same numbers, so a growing fire need not be sent again every tick.
export const GROW_TIME = 3;
export const fireRadius = (c, now) => (c.to > c.r ? Math.min(c.to, c.r + (c.to - c.r) * Math.max(0, now - c.born) / GROW_TIME) : c.r);
