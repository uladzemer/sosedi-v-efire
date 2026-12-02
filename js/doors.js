(function (root) {
  'use strict';

  const ease = t => t * t * (3 - 2 * t);
  const clamp = t => Math.max(0, Math.min(1, t));
  const profiles = {
    walk: { reach: 155, anticipation: .235, swing: .14, close: .33 },
    sneak: { reach: 179, anticipation: .22, swing: .23, close: .38 },
    shove: { reach: 136, anticipation: .24, swing: .20, close: .4 },
    slam: { reach: 135, anticipation: .205, swing: .14, close: .19 }
  };

  function closedDoor(out = {}) {
    out.phase = 'closed';
    out.amount = out.time = out.quiet = out.from = 0;
    out.direction = 1;
    out.actor = null;
    out.style = 'walk';
    return out;
  }

  // Actors provide their sampled travel and whether their destination is across the seam.
  function advance(door, seam, actors, dt, next = {}) {
    const clear = seam.width / 2 + 34;
    let leader = null;
    let leaderDistance = Infinity;
    let occupied = false;
    let inside = false;
    let crossing = false;
    for (const actor of actors) {
      if (actor.hidden) continue;
      const from = (seam.x - actor.previousX) * actor.direction;
      const to = (seam.x - actor.x) * actor.direction;
      const distance = Math.abs(actor.x - seam.x);
      occupied ||= distance < clear;
      inside ||= distance <= seam.width / 2;
      if (!actor.direction || !(from > 0 && to <= 0 || actor.crosses && to >= 0 && to <= profiles[actor.style].reach)) continue;
      crossing ||= to <= seam.width * .26;
      if (distance < leaderDistance) {
        leader = actor;
        leaderDistance = distance;
      }
    }
    const needsDoor = occupied || Boolean(leader);
    if (door.phase === 'closed' && !leader && !inside) return door;
    next.phase = door.phase;
    next.amount = door.amount;
    next.time = door.time;
    next.quiet = needsDoor ? 0 : door.quiet + dt;
    next.direction = door.direction;
    next.actor = door.actor;
    next.style = door.style;
    next.from = door.from;

    if (needsDoor && (door.phase === 'closed' || door.phase === 'closing')) {
      next.phase = 'opening';
      next.time = 0;
      next.from = Math.max(0, door.amount);
      next.actor = leader?.id ?? null;
      next.style = leader?.style ?? 'walk';
      next.direction = door.amount > .07 ? door.direction : (leader?.direction || door.direction);
    }
    const profile = profiles[next.style];
    next.time += dt;
    if (next.phase === 'opening') {
      const t = clamp((next.time - profile.anticipation * (1 - next.from)) / profile.swing);
      // The first click on a sneaking pass holds at the cracked-open pose.
      const swing = next.style !== 'sneak' ? ease(t) :
        t < .24 ? .24 * ease(t / .24) : .24 + .76 * ease(clamp((t - .49) / .51));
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
      if (t >= 1) return closedDoor(next);
    }
    return next;
  }

  const api = { advance, closedDoor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Doors = api;
})(globalThis);
