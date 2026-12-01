(function (root) {
  'use strict';

  const ease = t => t * t * (3 - 2 * t);
  const clamp = t => Math.max(0, Math.min(1, t));
  const profiles = {
    walk: { reach: 155, anticipation: .235, swing: .14, close: .33 },
    sneak: { reach: 179, anticipation: .22, swing: .23, close: .38 },
    shove: { reach: 136, anticipation: .24, swing: .20, close: .4 },
    slam: { reach: 135, anticipation: .12, swing: .14, close: .19 }
  };

  function closedDoor() {
    return { phase: 'closed', amount: 0, time: 0, quiet: 0, direction: 1,
      actor: null, style: 'walk', from: 0 };
  }

  // Actors provide their sampled travel and whether their destination is across the seam.
  function advance(door, seam, actors, dt) {
    const clear = seam.width / 2 + 34;
    const travellers = actors.filter(actor => {
      const from = (seam.x - actor.previousX) * actor.direction;
      const to = (seam.x - actor.x) * actor.direction;
      return actor.direction && (from > 0 && to <= 0 ||
        actor.crosses && to >= 0 && to <= profiles[actor.style].reach);
    });
    const leader = travellers.reduce((best, actor) =>
      !best || Math.abs(actor.x - seam.x) < Math.abs(best.x - seam.x) ? actor : best, null);
    const occupied = actors.some(actor => Math.abs(actor.x - seam.x) < clear);
    const needsDoor = occupied || Boolean(leader);
    if (door.phase === 'closed' && !leader &&
      !actors.some(actor => Math.abs(actor.x - seam.x) <= seam.width / 2)) return door;
    let next = { ...door, quiet: needsDoor ? 0 : door.quiet + dt };

    if (needsDoor && (door.phase === 'closed' || door.phase === 'closing')) {
      next = { ...next, phase: 'opening', time: 0, from: Math.max(0, door.amount),
        actor: leader?.id ?? null, style: leader?.style ?? 'walk',
        direction: door.amount > .07 ? door.direction : (leader?.direction || door.direction) };
    }
    const profile = profiles[next.style];
    next.time += dt;
    if (next.phase === 'opening') {
      const t = clamp((next.time - profile.anticipation * (1 - next.from)) / profile.swing);
      // The first click on a sneaking pass holds at the cracked-open pose.
      const swing = next.style !== 'sneak' ? ease(t) :
        t < .24 ? .24 * ease(t / .24) : .24 + .76 * ease(clamp((t - .49) / .51));
      const crossing = travellers.some(actor => (seam.x - actor.x) * actor.direction <= seam.width * .26);
      next.amount = crossing ? 1 : next.from + (1 - next.from) * swing;
      if (next.amount === 1) {
        next.phase = 'open';
        next.time = 0;
      }
    } else if (next.phase === 'open' && next.quiet >= .09) {
      next.phase = 'closing';
      next.time = 0;
    } else if (next.phase === 'closing') {
      const t = next.time / profile.close;
      // Slight inward over-travel at the latch followed by a damped return.
      next.amount = t < .86 ? 1 - ease(t / .86) : -.026 * Math.sin(Math.PI * clamp((t - .86) / .14));
      if (t >= 1) return closedDoor();
    }
    return next;
  }

  const api = { advance, closedDoor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Doors = api;
})(globalThis);
