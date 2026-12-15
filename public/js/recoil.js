// A shot really moves your view up; it then settles back by itself. Whatever you pull down yourself counts.
export const KICK = { revolver: 0.028, rifle: 0.045, shotgun: 0.08, walker: 0.06, sawedoff: 0.07, colts: 0.022, bow: 0.004, carbine: 0.034, evans: 0.016, buffalo: 0.1 };    // radians

export function createRecoil() {
  let pending = 0, owed = 0;
  return {
    shot(weapon, { fan = false, aim = false } = {}) { pending += (fan ? 0.6 : 1) * (aim ? 0.7 : 1) * (KICK[weapon] ?? 0); },
    // Returns how far to turn the view up (negative: down) now. `moved` is what the mouse did since the last call.
    update(dt, moved) {
      if (moved < 0) owed = Math.max(0, owed + moved);
      const up = pending; pending = 0; owed += up;
      if (up) return up;                                          // settling starts with the next call
      const down = Math.min(owed, dt * Math.max(owed * 6, 0.04)); owed -= down;
      return down ? -down : 0;
    },
  };
}
