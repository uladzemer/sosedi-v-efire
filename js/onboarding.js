(function (root) {
  'use strict';

  const KEY = 'neighboursgame.onboarding';
  const LAST_STEP = 6;
  const startingState = { step: 1, usedRoomStrip: false, leftHome: false, hid: false };
  const hotspot = id => ({ kind: 'canvas', id });
  const element = id => ({ kind: 'dom', id });
  const PERSISTED = ['completed', 'skipped'];

  // Where to hide depends on the room: the wardrobe is in the hallway, the curtain in the living room,
  // and the kitchen has none, so the nearest one (the hallway wardrobe) is pointed out on the room strip.
  function hidePrompt(zone) {
    if (zone === 'hallway') return { text: 'hide', target: hotspot('wardrobe'), acknowledge: true };
    if (zone === 'living_room') return { text: 'hideCurtain', target: hotspot('curtain'), acknowledge: true };
    return { text: 'hideKitchen', target: element('map-hallway'), acknowledge: true };
  }

  function advance(current, game, events = []) {
    if (!current) return { current: null };
    if (events.some(event => event.type === 'skip')) return { current: null, remember: 'skipped' };
    if (game.phase !== 'playing' || game.finale || game.finalePending) {
      return { current: null, remember: 'ended' };
    }

    const saw = type => events.some(event => event.type === type);
    const usedRoomStrip = current.usedRoomStrip || saw('room_order');
    const leftHome = current.leftHome || game.player.zone !== 'player_flat' || saw('caught');
    const hid = current.hid || Boolean(game.player.hiddenIn) || saw('hide');
    const acknowledged = saw('acknowledge');
    const inFlat = game.inNeighbourFlat;
    const prank = game.prankTarget;
    const passed = [
      saw('walk_order') || saw('room_order'),
      game.world.superglueTaken || game.inventory.includes('superglue'),
      usedRoomStrip || leftHome,
      hid || (current.step === 4 && inFlat && acknowledged),
      Object.values(game.pranks).some(prank => prank.status !== 'unarmed'),
      current.step === LAST_STEP && acknowledged
    ];
    let step = current.step;
    while (passed[step - 1]) step++;
    if (step > LAST_STEP) return { current: null, remember: 'completed' };

    const prompts = [
      { text: 'walk', target: hotspot('floor') },
      { text: 'glue', target: hotspot('superglue') },
      { text: 'rooms', target: element('floor-map') },
      inFlat
        ? hidePrompt(game.player.zone)
        : { text: 'enter', target: element('map-hallway') },
      prank
        ? { text: prank, target: hotspot(prank) }
        : { text: game.inventory.includes('broom') ? 'broom' : 'pockets', target: element('inventory-bar') },
      { text: 'goal', target: element('show-stats'), acknowledge: true }
    ];

    return {
      current: { step, usedRoomStrip, leftHome, hid },
      prompt: game.cutaway ? null : prompts[step - 1],
      holdCamera: step !== 4
    };
  }

  const overlaps = (a, b, gap = 0) => a.left < b.right + gap && a.right > b.left - gap &&
    a.top < b.bottom + gap && a.bottom > b.top - gap;

  // Any valid spot can slide until it meets an obstacle or a stage edge, so try those edges
  // as well as the position centred on the target. Returns the spot closest to the centre, or undefined.
  function findSpot(size, stage, target, obstacles, gap) {
    const { width, height } = size;
    const centerX = (target.left + target.right - width) / 2;
    const centerY = (target.top + target.bottom - height) / 2;
    const left = stage.left + gap;
    const right = stage.right - width - gap;
    const top = stage.top + gap;
    const bottom = stage.bottom - height - gap;
    const xs = [left, right, Math.max(left, Math.min(right, centerX))];
    const ys = [top, bottom, Math.max(top, Math.min(bottom, centerY))];
    obstacles.forEach(rect => {
      xs.push(rect.left - width - gap, rect.right + gap);
      ys.push(rect.top - height - gap, rect.bottom + gap);
    });
    let best;
    let bestDistance = Infinity;
    for (const x of xs) {
      if (x < left || x > right) continue;
      for (const y of ys) {
        if (y < top || y > bottom) continue;
        const box = { left: x, top: y };
        const distance = (x - centerX) ** 2 + (y - centerY) ** 2;
        const rect = { left: x, right: x + width, top: y, bottom: y + height };
        if (distance < bestDistance && !obstacles.some(other => overlaps(rect, other, gap / 2))) {
          best = box;
          bestDistance = distance;
        }
      }
    }
    return best;
  }

  // Pure placement of the coach bubble; rectangles in, position out. Obstacles are preferences:
  // when nothing is free the bubble is docked, compact, to the top edge of the stage under the HUD
  // (safeTop), so it is never hidden and its skip button stays reachable.
  function placeCoach({ stage, full, compact, target, obstacles = [], toast = null, gap = 0, safeTop = stage.top }) {
    const attempts = [];
    if (toast) attempts.push([full, false, obstacles.concat(toast)]);
    attempts.push([full, false, obstacles]);
    if (toast) attempts.push([compact, true, obstacles.concat(toast)]);
    attempts.push([compact, true, obstacles]);
    for (const [size, isCompact, blocked] of attempts) {
      const spot = findSpot(size, stage, target, blocked, gap);
      if (spot) return { ...spot, compact: isCompact, docked: false };
    }
    const lastLeft = Math.max(stage.left, stage.right - compact.width);
    const lastTop = Math.max(stage.top, stage.bottom - compact.height);
    return {
      left: Math.max(stage.left, Math.min(lastLeft, (stage.left + stage.right - compact.width) / 2)),
      top: Math.min(lastTop, Math.max(stage.top, safeTop) + gap),
      compact: true,
      docked: true
    };
  }

  function createPreference(getStorage) {
    let shown = false;
    let replay = false;
    return {
      start() {
        if (replay) {
          replay = false;
        } else {
          if (shown) return null;
          try {
            const value = getStorage().getItem(KEY);
            if (PERSISTED.includes(value)) return null;
          } catch {
            // File URLs and private browsing can deny storage.
          }
        }
        return { ...startingState };
      },
      replay() { replay = true; },
      // An episode that ended mid-tutorial is not remembered: the tutorial starts again next time.
      remember(outcome) {
        if (!PERSISTED.includes(outcome)) return;
        shown = true;
        try {
          getStorage().setItem(KEY, outcome);
        } catch {
          // The page still remembers that the tutorial was shown.
        }
      }
    };
  }

  const Onboarding = { advance, createPreference, placeCoach, KEY, LAST_STEP };
  if (typeof module !== 'undefined' && module.exports) module.exports = Onboarding;
  else root.Onboarding = Onboarding;
})(typeof globalThis !== 'undefined' ? globalThis : window);
