(function (root) {
  'use strict';

  var ROOM_WIDTH = 760;
  var ROOM_HEIGHT = ROOM_WIDTH * 9 / 16;
  var PARTITION_WIDTH = 86;
  var WORLD_WIDTH = ROOM_WIDTH * 5 + PARTITION_WIDTH * 4;
  var AIR_DURATION = 300; // 5 minutes
  var MAX_WARNINGS = 3;
  var COMBO_WINDOW = 20; // seconds
  var WIN_RATING_THRESHOLD = 60;
  var MAX_STEP = 0.05;

  var PLAYER_SPEED = 270; // px/s
  var NEIGHBOUR_SPEED = 180; // px/s
  var INTERACT_DISTANCE = 22;

  var RATING_PER_PRANK = 20;
  var RATING_COMBO_BONUS = 10;
  var RATING_FINALE_BONUS = 10;

  var GAG_DURATION = 3.5;
  var SLIP_DURATION = 1.0;
  var CUTAWAY_LEAD = .85;
  var CUTAWAY_RETURN = .85;
  var FINALE_THINK = 1.75;
  var BAG_TIMING = { pickup: 3 / 12, place: 5 / 12, dropStart: 10 / 12, drop: 8 / 12, toss: .5, flight: .42 };
  var CABINET_TIMING = { open: 5 / 12, take: 9 / 12, close: 15 / 12, end: 20 / 12 };
  var SCOLD_DURATION = 1.2;
  var NOTICE_GRACE_DURATION = 1.5;
  var MEET_DISTANCE = 64;
  var YIELD_DISTANCE = 240;
  var DOOR_CLEAR = PARTITION_WIDTH / 2 + 38;
  var WAIT_CLEAR = DOOR_CLEAR + 10;
  var DOOR_LANE = 0.48;
  var YIELD_LANE = 0.80;
  var LANE_CLEAR = 0.30;

  var ZONES = [
    { id: 'player_flat', safe: true, common: false, neighbourFlat: false },
    { id: 'landing', safe: false, common: true, neighbourFlat: false },
    { id: 'hallway', safe: false, common: false, neighbourFlat: true },
    { id: 'kitchen', safe: false, common: false, neighbourFlat: true },
    { id: 'living_room', safe: false, common: false, neighbourFlat: true }
  ];

  var ZONES_BY_ID = {};
  for (var zi = 0; zi < ZONES.length; zi++) {
    var zone = ZONES[zi];
    zone.index = zi;
    zone.artX = zi * (ROOM_WIDTH + PARTITION_WIDTH);
    zone.x0 = zi ? zone.artX - PARTITION_WIDTH / 2 : 0;
    zone.x1 = zi < ZONES.length - 1 ? zone.artX + ROOM_WIDTH + PARTITION_WIDTH / 2 : WORLD_WIDTH;
    ZONES_BY_ID[zone.id] = zone;
  }

  function roomX(id, fraction) {
    return ZONES_BY_ID[id].artX + ROOM_WIDTH * fraction;
  }

  // Fit the extra cutaway width into the original walking distance near each seam.
  // Away from the doorway shoulders, authored positions keep their original distances.
  var DOOR_SHOULDER = 60;
  var DOOR_STRETCH = 1 + PARTITION_WIDTH / (2 * DOOR_SHOULDER);

  function travelX(worldX) {
    for (var i = 1; i < ZONES.length; i++) {
      var left = ZONES[i].artX - PARTITION_WIDTH - DOOR_SHOULDER;
      var right = ZONES[i].artX + DOOR_SHOULDER;
      if (worldX < left) return worldX - (i - 1) * PARTITION_WIDTH;
      if (worldX < right) return i * ROOM_WIDTH - DOOR_SHOULDER + (worldX - left) / DOOR_STRETCH;
    }
    return worldX - (ZONES.length - 1) * PARTITION_WIDTH;
  }

  function worldXAtTravel(x) {
    for (var i = 1; i < ZONES.length; i++) {
      var left = i * ROOM_WIDTH - DOOR_SHOULDER;
      if (x < left) return x + (i - 1) * PARTITION_WIDTH;
      if (x < left + DOOR_SHOULDER * 2) return left + (i - 1) * PARTITION_WIDTH + (x - left) * DOOR_STRETCH;
    }
    return x + (ZONES.length - 1) * PARTITION_WIDTH;
  }

  var HOTSPOTS = {
    superglue: {
      id: 'superglue',
      zone: 'player_flat',
      x: roomX('player_flat', 0.345),
      depth: 0.70,
      kind: 'pickup',
      radius: 56
    },
    broom_dustpan: {
      id: 'broom_dustpan',
      zone: 'landing',
      x: roomX('landing', 0.180),
      depth: 0.72,
      kind: 'pickup',
      radius: 58
    },
    chute: {
      id: 'chute',
      zone: 'landing',
      x: roomX('landing', 0.470),
      depth: 0.78,
      kind: 'prop',
      radius: 62
    },
    seed_husks: {
      id: 'seed_husks',
      zone: 'landing',
      x: roomX('landing', 0.840),
      depth: 0.28,
      kind: 'pickup',
      requiredItem: 'broom',
      radius: 62
    },
    trash_bag: {
      id: 'trash_bag',
      zone: 'landing',
      x: roomX('landing', 0.830),
      depth: 0.42,
      kind: 'pickup',
      radius: 62
    },
    slippers: {
      id: 'slippers',
      zone: 'hallway',
      x: roomX('hallway', 0.300),
      depth: 0.45,
      kind: 'prank_target',
      prankId: 'trash_in_slippers',
      requiredItem: 'trash_bag',
      radius: 60
    },
    hallway_floor: {
      id: 'hallway_floor',
      zone: 'hallway',
      x: roomX('hallway', 0.480),
      depth: 0.30,
      kind: 'prank_target',
      prankId: 'banana_on_floor',
      requiredItem: 'banana_peel',
      radius: 64
    },
    wardrobe: {
      id: 'wardrobe',
      zone: 'hallway',
      x: roomX('hallway', 0.700),
      depth: 0.80,
      kind: 'hide',
      radius: 76
    },
    sugar_bowl: {
      id: 'sugar_bowl',
      zone: 'kitchen',
      x: roomX('kitchen', 0.790),
      depth: 0.62,
      kind: 'prank_target',
      prankId: 'husks_in_sugar',
      requiredItem: 'husks',
      radius: 58
    },
    kitchen_bin: {
      id: 'kitchen_bin',
      zone: 'kitchen',
      x: roomX('kitchen', 0.555),
      depth: 0.68,
      kind: 'pickup',
      radius: 58
    },
    curtain: {
      id: 'curtain',
      zone: 'living_room',
      x: roomX('living_room', 0.810),
      depth: 0.82,
      kind: 'hide',
      radius: 76
    },
    tv_remote: {
      id: 'tv_remote',
      zone: 'living_room',
      x: roomX('living_room', 0.650),
      depth: 0.56,
      kind: 'prank_target',
      prankId: 'glue_on_remote',
      requiredItem: 'superglue',
      radius: 58
    }
  };

  var PRANK_IDS = [
    'trash_in_slippers',
    'husks_in_sugar',
    'glue_on_remote',
    'banana_on_floor'
  ];

  var ROUTINE_STEPS = [
    { id: 'watch_tv', type: 'dwell', x: roomX('living_room', 0.49), depth: 0.65, duration: 8.5, prankTrigger: 'glue_on_remote' },
    { id: 'walk_to_kettle', type: 'walk', targetX: roomX('kitchen', 0.34), targetDepth: 0.60 },
    { id: 'boil_kettle', type: 'dwell', x: roomX('kitchen', 0.34), depth: 0.60, duration: 6.0 },
    { id: 'walk_to_bin', type: 'walk', targetX: HOTSPOTS.kitchen_bin.x, targetDepth: HOTSPOTS.kitchen_bin.depth },
    { id: 'take_bin_bag', type: 'dwell', x: HOTSPOTS.kitchen_bin.x, depth: HOTSPOTS.kitchen_bin.depth, duration: CABINET_TIMING.end },
    { id: 'walk_to_landing', type: 'walk', targetX: HOTSPOTS.trash_bag.x, targetDepth: 0.42 },
    { id: 'dump_trash', type: 'dwell', x: HOTSPOTS.trash_bag.x, depth: 0.42, duration: 6.5 },
    { id: 'walk_to_slippers', type: 'walk', targetX: HOTSPOTS.slippers.x, targetDepth: 0.45 },
    { id: 'put_on_slippers', type: 'dwell', x: HOTSPOTS.slippers.x, depth: 0.45, duration: 5.0, prankTrigger: 'trash_in_slippers' },
    { id: 'walk_to_tea', type: 'walk', targetX: HOTSPOTS.sugar_bowl.x, targetDepth: 0.58 },
    { id: 'drink_tea', type: 'dwell', x: HOTSPOTS.sugar_bowl.x, depth: 0.58, duration: 7.5, prankTrigger: 'husks_in_sugar' },
    { id: 'walk_to_sofa', type: 'walk', targetX: roomX('living_room', 0.49), targetDepth: 0.65 }
  ];

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function getZoneAtX(x) {
    for (var i = 0; i < ZONES.length; i++) {
      var z = ZONES[i];
      if (x >= z.x0 && x < z.x1) return z.id;
    }
    return x < 0 ? ZONES[0].id : ZONES[ZONES.length - 1].id;
  }

  function getStarsForRating(rating) {
    if (rating >= 90) return 3;
    if (rating >= 75) return 2;
    if (rating >= WIN_RATING_THRESHOLD) return 1;
    return 0;
  }

  function buildResult(state) {
    var triggeredCount = countTriggeredPranks(state);
    var won = (state.endReason !== 'warnings') && (state.rating >= WIN_RATING_THRESHOLD);
    var stars = won ? getStarsForRating(state.rating) : 0;
    return {
      won: won,
      endReason: state.endReason,
      rating: state.rating,
      stars: stars,
      pranksTriggered: triggeredCount,
      pranksTotal: PRANK_IDS.length,
      warnings: state.warnings,
      maxWarnings: MAX_WARNINGS,
      combos: state.totalCombos,
      timeRemaining: Math.max(0, state.timeLeft)
    };
  }

  function countTriggeredPranks(state) {
    var n = 0;
    for (var i = 0; i < PRANK_IDS.length; i++) {
      if (state.pranks[PRANK_IDS[i]].status === 'triggered') n++;
    }
    return n;
  }

  function countArmedOrTriggeredPranks(state) {
    var n = 0;
    for (var i = 0; i < PRANK_IDS.length; i++) {
      if (state.pranks[PRANK_IDS[i]].status !== 'unarmed') n++;
    }
    return n;
  }

  function createInitialState(phase) {
    var pranks = {};
    for (var i = 0; i < PRANK_IDS.length; i++) {
      pranks[PRANK_IDS[i]] = {
        id: PRANK_IDS[i],
        status: 'unarmed', // 'unarmed' | 'armed' | 'triggered'
        armedAt: null,
        triggeredAt: null
      };
    }

    var startStep = ROUTINE_STEPS[0];
    return {
      phase: phase || 'title', // 'title' | 'playing' | 'results'
      elapsed: 0,
      timeLeft: AIR_DURATION,
      rating: 0,
      warnings: 0,
      maxWarnings: MAX_WARNINGS,
      lastPrankTime: null,
      comboCount: 0,
      totalCombos: 0,
      endReason: null,
      result: null,

      inventory: [],
      selectedItem: null,

      world: {
        superglueTaken: false,
        broomTaken: false,
        bananaTaken: false,
        bagLocation: 'bin', // bin → neighbour → landing → player → slippers → neighbour → flight → chute
        bagTorn: false,
        landingBagAvailable: false,
        landingHusksAvailable: false,
        kettleBoiling: false
      },

      pranks: pranks,

      player: {
        x: 360,
        depth: 0.35,
        facing: 1,
        targetX: null,
        targetDepth: 0.35,
        pendingInteract: null,
        action: null,
        hiddenIn: null,
        leavingFlat: false,
        yielding: null,
        zone: 'player_flat',
        walkPhase: 0,
        stepAccum: 0,
        anticipation: 0,
        caughtEffectTimer: 0,
        caughtFromX: 360
      },

      neighbour: {
        x: startStep.x,
        depth: startStep.depth,
        facing: -1,
        zone: getZoneAtX(startStep.x),
        mode: 'routine', // 'routine' | 'cutaway' | 'slip' | 'angry' | 'scold' | 'finale'
        stepIndex: 0,
        stepId: startStep.id,
        stepTimer: 0,
        husksDroppedInStep: false,
        carryingBag: false,
        wearingSlippers: true,
        gagTimer: 0,
        gagPrankId: null,
        gagFromDwell: false,
        scoldTimer: 0,
        noticeTimer: 0,
        walkPhase: 0,
        stepAccum: 0,
        angerLevel: 0,
        cycleCount: 0
      },

      cutaway: null,
      finalePending: false,
      finale: null,
      events: []
    };
  }

  function pushEvent(state, ev) {
    state.events.push(ev);
  }

  function drainEvents(state) {
    var copy = state.events.slice();
    state.events.length = 0;
    return copy;
  }

  function startGame(state) {
    var fresh = createInitialState('playing');
    var keys = Object.keys(fresh);
    for (var i = 0; i < keys.length; i++) {
      state[keys[i]] = fresh[keys[i]];
    }
    return state;
  }

  function hasItem(state, itemId) {
    return state.inventory.indexOf(itemId) !== -1;
  }

  function addItem(state, itemId) {
    if (!hasItem(state, itemId)) {
      state.inventory.push(itemId);
    }
    state.selectedItem = itemId;
  }

  function removeItem(state, itemId) {
    var idx = state.inventory.indexOf(itemId);
    if (idx !== -1) {
      state.inventory.splice(idx, 1);
    }
    if (state.selectedItem === itemId) {
      state.selectedItem = state.inventory.length > 0 ? state.inventory[state.inventory.length - 1] : null;
    }
  }

  function selectItem(state, itemId) {
    if (state.cutaway) return;
    if (itemId === null) {
      state.selectedItem = null;
      return;
    }
    if (hasItem(state, itemId)) {
      state.selectedItem = itemId;
    }
  }

  function setBagLocation(state, location) {
    state.world.bagLocation = location;
    state.world.landingBagAvailable = location === 'landing';
    state.neighbour.carryingBag = location === 'neighbour';
  }

  function cabinetState(state) {
    var p = state.player;
    var n = state.neighbour;
    var actor = null;
    var time = 0;
    if (p.action && p.action.id === 'kitchen_bin') {
      actor = 'tima';
      time = p.action.time;
    } else if (n.stepId === 'take_bin_bag' && !state.finale) {
      actor = 'zhora';
      time = n.stepTimer;
    }
    var timing = CABINET_TIMING;
    var exposure = Math.floor((time + 1e-9) * 12) / 12;
    var amount = clamp(Math.min(exposure / timing.open, (timing.end - exposure) / (timing.end - timing.close)), 0, 1);
    return { actor: actor, time: time, amount: actor ? amount : 0 };
  }

  function isHotspotVisible(state, id) {
    var hs = HOTSPOTS[id];
    if (!hs) return false;
    if (id === 'superglue') return !state.world.superglueTaken;
    if (id === 'broom_dustpan') return !state.world.broomTaken;
    if (id === 'seed_husks') return state.world.landingHusksAvailable;
    if (id === 'trash_bag') return state.world.landingBagAvailable;
    return true;
  }

  function isHotspotActionable(state, id) {
    if (!isHotspotVisible(state, id)) return false;
    var hs = HOTSPOTS[id];
    if (hs.kind === 'hide') return true;
    if (id === 'kitchen_bin') return !state.world.bananaTaken && cabinetState(state).actor === null;
    if (id === 'seed_husks') return hasItem(state, 'broom');
    if (hs.kind === 'pickup') return true;
    if (hs.kind === 'prank_target') {
      return state.pranks[hs.prankId].status === 'unarmed' && hasItem(state, hs.requiredItem);
    }
    return false;
  }

  function listHotspots(state) {
    var result = [];
    var ids = Object.keys(HOTSPOTS);
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      var hs = HOTSPOTS[id];
      var visible = isHotspotVisible(state, id);
      result.push({
        id: hs.id,
        zone: hs.zone,
        x: hs.x,
        depth: hs.depth,
        kind: hs.kind,
        prankId: hs.prankId || null,
        requiredItem: hs.requiredItem || null,
        visible: visible,
        available: isHotspotActionable(state, id)
      });
    }
    return result;
  }

  function commandWalkTo(state, worldX, depth) {
    if (state.phase !== 'playing' || state.finale || state.cutaway || state.finalePending) return false;
    var p = state.player;
    if (p.hiddenIn) {
      var prevHide = p.hiddenIn;
      p.hiddenIn = null;
      pushEvent(state, { type: 'unhide', hotspotId: prevHide });
    }
    p.targetX = clamp(worldX, 90, WORLD_WIDTH - 90);
    p.targetDepth = clamp(typeof depth === 'number' ? depth : 0.35, 0.08, 0.85);
    p.pendingInteract = null;
    p.anticipation = 0.12;
    return true;
  }

  function commandInteract(state, hotspotId) {
    if (state.phase !== 'playing' || state.finale || state.cutaway || state.finalePending) {
      return { ok: false, reason: 'not_playing' };
    }
    var hs = HOTSPOTS[hotspotId];
    if (!hs || !isHotspotVisible(state, hotspotId)) {
      return { ok: false, reason: 'unavailable' };
    }
    var p = state.player;

    // Clicking the spot we are currently hiding in unhides immediately
    if (p.hiddenIn === hotspotId) {
      p.hiddenIn = null;
      p.targetX = null;
      p.pendingInteract = null;
      pushEvent(state, { type: 'unhide', hotspotId: hotspotId });
      return { ok: true, action: 'unhide', hotspotId: hotspotId };
    }

    // Unhide if hiding elsewhere
    if (p.hiddenIn) {
      var oldHide = p.hiddenIn;
      p.hiddenIn = null;
      pushEvent(state, { type: 'unhide', hotspotId: oldHide });
    }

    // Queue new commands while the current physical action finishes.
    if (!p.action && !p.yielding && Math.abs(travelX(p.x) - travelX(hs.x)) <= INTERACT_DISTANCE) {
      p.targetX = null;
      p.targetDepth = hs.depth;
      p.pendingInteract = null;
      return beginInteraction(state, hotspotId);
    }

    p.targetX = hs.x;
    p.targetDepth = hs.depth;
    p.pendingInteract = hotspotId;
    p.anticipation = 0.12;
    return { ok: true, action: 'walking', hotspotId: hotspotId };
  }

  function beginInteraction(state, id) {
    var p = state.player;
    var timing = null;
    if (isHotspotActionable(state, id)) {
      if (id === 'kitchen_bin') timing = [CABINET_TIMING.take, CABINET_TIMING.end];
      if (id === 'trash_bag' && state.neighbour.zone !== 'landing') timing = [BAG_TIMING.pickup, .55];
      if (id === 'slippers') timing = [BAG_TIMING.place, .58];
    }
    if (!timing) {
      if (id === 'kitchen_bin' && cabinetState(state).actor) {
        return { ok: false, reason: 'cabinet_busy', hotspotId: id };
      }
      return performInteraction(state, id);
    }

    var spot = HOTSPOTS[id];
    p.x = spot.x;
    p.depth = spot.depth;
    p.zone = spot.zone;
    p.action = { id: id, time: 0, contact: timing[0], duration: timing[1], result: null };
    pushEvent(state, { type: 'action_start', hotspotId: id });
    return { ok: true, action: 'acting', hotspotId: id };
  }

  function completeInteraction(state, result, id) {
    if (result.action !== 'acting') {
      pushEvent(state, { type: 'interaction_complete', hotspotId: id, result: result });
    }
  }

  function performInteraction(state, hotspotId) {
    if (state.cutaway) return { ok: false, reason: 'not_playing', hotspotId: hotspotId };
    var hs = HOTSPOTS[hotspotId];
    if (!hs || !isHotspotVisible(state, hotspotId)) {
      return { ok: false, reason: 'unavailable', hotspotId: hotspotId };
    }

    var p = state.player;

    // Hiding spots
    if (hs.kind === 'hide') {
      if (p.hiddenIn === hotspotId) {
        p.hiddenIn = null;
        pushEvent(state, { type: 'unhide', hotspotId: hotspotId });
        return { ok: true, action: 'unhide', hotspotId: hotspotId };
      }
      p.hiddenIn = hotspotId;
      p.x = hs.x;
      p.depth = hs.depth;
      p.targetX = null;
      p.pendingInteract = null;
      p.zone = getZoneAtX(p.x);
      pushEvent(state, { type: 'hide', hotspotId: hotspotId });
      return { ok: true, action: 'hide', hotspotId: hotspotId };
    }

    // Chute (info only for player)
    if (hotspotId === 'chute') {
      pushEvent(state, { type: 'feedback', key: 'chuteInfo' });
      return { ok: false, reason: 'info', hotspotId: hotspotId };
    }

    // Pickups
    if (hotspotId === 'superglue') {
      state.world.superglueTaken = true;
      addItem(state, 'superglue');
      pushEvent(state, { type: 'pickup', itemId: 'superglue', hotspotId: hotspotId });
      return { ok: true, action: 'pickup', itemId: 'superglue', hotspotId: hotspotId };
    }

    if (hotspotId === 'broom_dustpan') {
      state.world.broomTaken = true;
      addItem(state, 'broom');
      pushEvent(state, { type: 'pickup', itemId: 'broom', hotspotId: hotspotId });
      return { ok: true, action: 'pickup', itemId: 'broom', hotspotId: hotspotId };
    }

    if (hotspotId === 'kitchen_bin') {
      if (state.world.bananaTaken) {
        pushEvent(state, { type: 'feedback', key: 'binEmpty' });
        return { ok: false, reason: 'empty', hotspotId: hotspotId };
      }
      state.world.bananaTaken = true;
      addItem(state, 'banana_peel');
      pushEvent(state, { type: 'pickup', itemId: 'banana_peel', hotspotId: hotspotId });
      return { ok: true, action: 'pickup', itemId: 'banana_peel', hotspotId: hotspotId };
    }

    if (hotspotId === 'trash_bag') {
      if (state.neighbour.zone === 'landing') {
        pushEvent(state, { type: 'blocked', reason: 'cantTouchNearNeighbour', hotspotId: hotspotId });
        return { ok: false, reason: 'neighbour_on_landing', hotspotId: hotspotId };
      }
      setBagLocation(state, 'player');
      addItem(state, 'trash_bag');
      pushEvent(state, { type: 'pickup', itemId: 'trash_bag', hotspotId: hotspotId });
      return { ok: true, action: 'pickup', itemId: 'trash_bag', hotspotId: hotspotId };
    }

    if (hotspotId === 'seed_husks') {
      if (!hasItem(state, 'broom')) {
        pushEvent(state, { type: 'blocked', reason: 'needBroom', hotspotId: hotspotId });
        return { ok: false, reason: 'need_broom', hotspotId: hotspotId };
      }
      state.world.landingHusksAvailable = false;
      removeItem(state, 'broom');
      addItem(state, 'husks');
      pushEvent(state, { type: 'pickup', itemId: 'husks', swept: true, hotspotId: hotspotId });
      return { ok: true, action: 'pickup', itemId: 'husks', hotspotId: hotspotId };
    }

    // Prank targets
    if (hs.kind === 'prank_target') {
      var prank = state.pranks[hs.prankId];
      if (prank.status === 'armed') {
        pushEvent(state, { type: 'feedback', key: 'alreadyArmed', hotspotId: hotspotId });
        return { ok: false, reason: 'already_armed', hotspotId: hotspotId };
      }
      if (prank.status === 'triggered') {
        pushEvent(state, { type: 'feedback', key: 'alreadyTriggered', hotspotId: hotspotId });
        return { ok: false, reason: 'already_triggered', hotspotId: hotspotId };
      }
      if (!hasItem(state, hs.requiredItem)) {
        var hintMap = {
          slippers: 'needItemForSlippers',
          sugar_bowl: 'needItemForSugar',
          tv_remote: 'needItemForRemote',
          hallway_floor: 'needItemForFloor'
        };
        pushEvent(state, { type: 'blocked', reason: hintMap[hotspotId], hotspotId: hotspotId });
        return { ok: false, reason: 'missing_item', requiredItem: hs.requiredItem, hotspotId: hotspotId };
      }

      removeItem(state, hs.requiredItem);
      if (hotspotId === 'slippers') setBagLocation(state, 'slippers');
      prank.status = 'armed';
      prank.armedAt = state.elapsed;
      pushEvent(state, {
        type: 'prank_armed',
        prankId: prank.id,
        hotspotId: hotspotId,
        x: hs.x,
        zone: hs.zone
      });
      return { ok: true, action: 'prank_armed', prankId: prank.id, hotspotId: hotspotId };
    }

    return { ok: false, reason: 'unknown', hotspotId: hotspotId };
  }

  function triggerPrank(state, prankId, fromDwell) {
    var prank = state.pranks[prankId];
    if (!prank || prank.status !== 'armed') return false;

    prank.status = 'triggered';
    prank.triggeredAt = state.elapsed;

    var isCombo = state.lastPrankTime !== null && (state.elapsed - state.lastPrankTime) < COMBO_WINDOW;
    if (isCombo) {
      state.comboCount += 1;
      state.totalCombos += 1;
    } else {
      state.comboCount = 1;
    }
    state.lastPrankTime = state.elapsed;

    var gain = RATING_PER_PRANK + (isCombo ? RATING_COMBO_BONUS : 0);
    state.rating = clamp(state.rating + gain, 0, 100);

    var n = state.neighbour;
    n.gagPrankId = prankId;
    n.gagFromDwell = !!fromDwell;
    n.angerLevel = Math.min(3, countTriggeredPranks(state));
    n.mode = 'cutaway';
    state.cutaway = {
      phase: 'lead',
      timer: 0,
      duration: CUTAWAY_LEAD,
      event: {
        type: 'prank_triggered',
        prankId: prankId,
        isCombo: isCombo,
        comboCount: state.comboCount,
        ratingGain: gain,
        rating: state.rating,
        x: n.x,
        zone: n.zone
      }
    };
    pushEvent(state, { type: 'cutaway_start', x: n.x });
    return true;
  }

  function finishGag(state) {
    var n = state.neighbour;
    var wasDwell = n.gagFromDwell;
    n.gagFromDwell = false;
    n.gagPrankId = null;
    state.finalePending = countTriggeredPranks(state) === PRANK_IDS.length;
    n.mode = 'routine';
    if (wasDwell && !state.finalePending) advanceRoutineStep(state);
  }

  function updateCutaway(state, dt) {
    var c = state.cutaway;
    var n = state.neighbour;
    c.timer += dt;
    if (c.phase === 'gag') {
      // Gags already contributed to the combo clock. The two new camera moves do not.
      state.elapsed += dt;
      if (n.gagPrankId === 'trash_in_slippers' && c.timer + 1e-9 >= 3 / 12) state.world.bagTorn = true;
      updateNeighbour(state, dt);
    } else if (c.timer + 1e-9 >= c.duration) {
      if (c.phase === 'lead') {
        var slip = n.gagPrankId === 'banana_on_floor';
        n.mode = slip ? 'slip' : 'angry';
        n.gagTimer = slip ? SLIP_DURATION : GAG_DURATION;
        c.phase = 'gag';
        c.timer = 0;
        c.duration = GAG_DURATION;
        pushEvent(state, c.event);
      } else {
        state.cutaway = null;
        finishGag(state);
        pushEvent(state, { type: 'cutaway_end', x: state.player.x });
      }
    }
  }

  function advanceRoutineStep(state) {
    var n = state.neighbour;
    n.stepIndex = (n.stepIndex + 1) % ROUTINE_STEPS.length;
    if (n.stepIndex === 0) {
      n.cycleCount += 1;
    }
    var step = ROUTINE_STEPS[n.stepIndex];
    if (step.id === 'walk_to_bin' && state.world.bagLocation !== 'bin') {
      n.stepIndex += 2;
      step = ROUTINE_STEPS[n.stepIndex];
    }
    n.stepId = step.id;
    n.stepTimer = 0;
    n.husksDroppedInStep = false;
    if (step.id === 'boil_kettle') {
      state.world.kettleBoiling = true;
    } else if (step.id === 'walk_to_landing') {
      n.wearingSlippers = false;
    } else if (step.id === 'drink_tea') {
      state.world.kettleBoiling = false;
    }
    pushEvent(state, { type: 'neighbour_step', stepId: step.id, zone: n.zone });
  }

  function startFinale(state) {
    var n = state.neighbour;
    n.mode = 'finale';
    n.gagPrankId = null;
    n.gagTimer = 0;
    n.noticeTimer = 0;
    state.finale = {
      stage: 'think',
      timer: 0,
      bagSpot: 'slippers'
    };
    state.finalePending = false;
    endYield(state);
    pushEvent(state, { type: 'finale_start', x: n.x });
  }

  function inNeighbourTerritory(p) {
    var hallway = ZONES_BY_ID.hallway;
    return ZONES_BY_ID[getZoneAtX(p.x)].neighbourFlat ||
      (p.leavingFlat && p.x >= hallway.artX - PARTITION_WIDTH);
  }

  function trackFrontDoor(p) {
    var hallway = ZONES_BY_ID.hallway;
    if (p.x >= hallway.x0) p.leavingFlat = true;
    else if (p.x < hallway.artX - PARTITION_WIDTH) p.leavingFlat = false;
  }

  function endYield(state) {
    var p = state.player;
    if (!p.yielding) return;
    p.yielding = null;
    pushEvent(state, { type: 'yield_end', x: p.x });
  }

  function updateYield(state, dt) {
    var p = state.player;
    var n = state.neighbour;
    var step = ROUTINE_STEPS[n.stepIndex];
    var walking = !state.finale && n.mode === 'routine' && step.type === 'walk';
    // The routine updates facing on its first move after a dwell or a scold.
    var direction = walking ? Math.sign(step.targetX - n.x) : 0;
    var toward = (p.x - n.x) * direction > 0;
    var distance = Math.abs(p.x - n.x);
    // Tima can also catch up to Zhora from behind on the landing.
    var overtaking = n.zone === 'landing' && p.targetX !== null &&
      (n.x - p.x) * direction > 0 && (p.targetX - n.x) * direction > -MEET_DISTANCE;
    var conflict = toward || overtaking;
    if (p.yielding) {
      p.yielding.elapsed += dt;
      if (p.hiddenIn || !walking || (!conflict && distance > MEET_DISTANCE + 8) || p.yielding.elapsed >= 6) {
        endYield(state);
      }
      return;
    }

    if (p.hiddenIn || inNeighbourTerritory(p) || !walking || !conflict || distance > YIELD_DISTANCE) return;
    var seam = ZONES_BY_ID.hallway.x0;
    var low = Math.min(n.depth, step.targetDepth, DOOR_LANE);
    var high = Math.max(n.depth, step.targetDepth, DOOR_LANE);
    var laneConflict = p.depth > low - LANE_CLEAR && p.depth < high + LANE_CLEAR;
    if (seam - p.x >= WAIT_CLEAR && !laneConflict) return;

    p.yielding = { x: Math.min(p.x, seam - WAIT_CLEAR), depth: YIELD_LANE, elapsed: 0 };
    pushEvent(state, { type: 'yield_start', x: p.x });
  }

  function updatePlayer(state, dt) {
    var p = state.player;
    if (p.action) {
      var action = p.action;
      action.time += dt;
      if (!action.result && action.time + 1e-9 >= action.contact) {
        action.result = performInteraction(state, action.id);
      }
      if (action.time + 1e-9 >= action.duration) {
        p.action = null;
        completeInteraction(state, action.result, action.id);
      }
      return;
    }
    if (p.caughtEffectTimer > 0) {
      p.caughtEffectTimer = Math.max(0, p.caughtEffectTimer - dt);
    }
    if (p.anticipation > 0) {
      p.anticipation = Math.max(0, p.anticipation - dt);
    }
    if (p.hiddenIn) {
      p.zone = getZoneAtX(p.x);
      return;
    }

    // Smoothly approach target depth
    var depthDiff = (p.yielding ? p.yielding.depth : p.targetDepth) - p.depth;
    if (Math.abs(depthDiff) > 0.002) {
      var depthStep = Math.sign(depthDiff) * Math.min(Math.abs(depthDiff), dt * 2.4);
      p.depth = clamp(p.depth + depthStep, 0.08, 0.85);
    }

    var targetX = p.yielding ? p.yielding.x : p.targetX;
    if (targetX === null) {
      p.zone = getZoneAtX(p.x);
      return;
    }

    var position = travelX(p.x);
    var dx = travelX(targetX) - position;
    if (p.yielding) {
      // On the return leg, backing away from the door can step into
      // Zhora's path. Clear his lane before moving toward him.
      var n = state.neighbour;
      if (dx * (n.x - p.x) > 0 && p.depth - n.depth < LANE_CLEAR) return;
      var retreat = Math.min(Math.abs(dx), PLAYER_SPEED * dt);
      if (retreat > 0) p.x = worldXAtTravel(position + Math.sign(dx) * retreat);
      p.zone = getZoneAtX(p.x);
      return;
    }
    if (Math.abs(dx) <= INTERACT_DISTANCE * 0.5 && !p.pendingInteract) {
      p.x = p.targetX;
      p.targetX = null;
      p.zone = getZoneAtX(p.x);
      return;
    }

    if (Math.abs(dx) <= INTERACT_DISTANCE && p.pendingInteract) {
      p.x = p.targetX;
      p.targetX = null;
      p.zone = getZoneAtX(p.x);
      var targetId = p.pendingInteract;
      p.pendingInteract = null;
      completeInteraction(state, beginInteraction(state, targetId), targetId);
      return;
    }

    var dir = dx > 0 ? 1 : -1;
    p.facing = dir;
    var step = Math.min(Math.abs(dx), PLAYER_SPEED * dt);
    p.x = clamp(worldXAtTravel(position + dir * step), 90, WORLD_WIDTH - 90);
    p.zone = getZoneAtX(p.x);
    p.walkPhase += dt * 11;
    p.stepAccum += step;
    if (p.stepAccum >= 92) {
      p.stepAccum = 0;
      pushEvent(state, { type: 'footstep', who: 'player', x: p.x, zone: p.zone });
    }

    if (Math.abs(travelX(p.targetX) - travelX(p.x)) <= 2) {
      p.x = p.targetX;
      p.targetX = null;
      p.zone = getZoneAtX(p.x);
      if (p.pendingInteract) {
        var hid = p.pendingInteract;
        p.pendingInteract = null;
        completeInteraction(state, beginInteraction(state, hid), hid);
      }
    }
  }

  function updateNeighbourFinale(state, dt) {
    var n = state.neighbour;
    var f = state.finale;
    if (!f) return;

    if (f.stage === 'think') {
      f.timer += dt;
      if (f.timer + 1e-9 >= FINALE_THINK) {
        f.stage = 'pickup';
        f.timer = 0;
      }
    } else if (f.stage === 'pickup') {
      var spot = HOTSPOTS[f.bagSpot || 'trash_bag'];
      var bagX = spot.x;
      var dx = travelX(bagX) - travelX(n.x);
      if (Math.abs(dx) > 6) {
        var dir = dx > 0 ? 1 : -1;
        n.facing = dir;
        var move = Math.min(Math.abs(dx), NEIGHBOUR_SPEED * 0.95 * dt);
        n.x = worldXAtTravel(travelX(n.x) + dir * move);
        n.depth += (spot.depth - n.depth) * Math.min(1, dt * 4);
        n.zone = getZoneAtX(n.x);
        n.walkPhase += dt * 7.5;
      } else {
        n.x = bagX;
        n.zone = getZoneAtX(n.x);
        n.depth = spot.depth;
        f.timer += dt;
        if (f.timer + 1e-9 >= BAG_TIMING.pickup) setBagLocation(state, 'neighbour');
        if (f.timer + 1e-9 >= 0.7) {
          f.stage = 'carry';
          f.timer = 0;
        }
      }
    } else if (f.stage === 'carry') {
      var chuteX = HOTSPOTS.chute.x;
      var dx2 = travelX(chuteX) - travelX(n.x);
      if (Math.abs(dx2) > 6) {
        var dir2 = dx2 > 0 ? 1 : -1;
        n.facing = dir2;
        var move2 = Math.min(Math.abs(dx2), NEIGHBOUR_SPEED * 0.85 * dt);
        n.x = worldXAtTravel(travelX(n.x) + dir2 * move2);
        n.depth += (0.68 - n.depth) * Math.min(1, dt * 4);
        n.zone = getZoneAtX(n.x);
        n.walkPhase += dt * 7.0;
      } else {
        n.x = chuteX;
        n.zone = getZoneAtX(n.x);
        f.stage = 'toss';
        f.timer = 0;
        state.rating = clamp(state.rating + RATING_FINALE_BONUS, 0, 100);
        pushEvent(state, { type: 'finale_toss', rating: state.rating, x: n.x });
      }
    } else if (f.stage === 'toss') {
      f.timer += dt;
      if (f.timer + 1e-9 >= BAG_TIMING.toss + BAG_TIMING.flight) setBagLocation(state, 'chute');
      else if (f.timer + 1e-9 >= BAG_TIMING.toss) setBagLocation(state, 'flight');
      if (f.timer >= 2.2) {
        state.phase = 'results';
        state.endReason = 'finale';
        state.result = buildResult(state);
        pushEvent(state, { type: 'finale_complete', result: state.result });
        pushEvent(state, { type: 'game_over', result: state.result });
      }
    }
  }

  function updateNeighbour(state, dt) {
    var n = state.neighbour;

    if (n.mode === 'finale') {
      updateNeighbourFinale(state, dt);
      return;
    }

    if (n.mode === 'scold') {
      n.scoldTimer -= dt;
      if (n.scoldTimer <= 0) {
        n.mode = 'routine';
        n.scoldTimer = 0;
      }
      return;
    }

    if (n.mode === 'slip') {
      n.gagTimer -= dt;
      if (n.gagTimer <= 1e-9) {
        n.mode = 'angry';
        n.gagTimer = GAG_DURATION - SLIP_DURATION;
      }
      return;
    }

    if (n.mode === 'angry') {
      n.gagTimer -= dt;
      if (n.gagTimer <= 1e-9) {
        n.gagTimer = 0;
        if (state.cutaway) {
          n.mode = 'cutaway';
          state.cutaway.phase = 'return';
          state.cutaway.timer = 0;
          state.cutaway.duration = CUTAWAY_RETURN;
          pushEvent(state, { type: 'cutaway_return', x: state.player.x });
        } else {
          finishGag(state);
        }
      }
      return;
    }

    // Normal routine
    var step = ROUTINE_STEPS[n.stepIndex];
    n.stepId = step.id;

    if (step.type === 'walk') {
      var prevX = n.x;
      var position = travelX(n.x);
      var destination = travelX(step.targetX);
      var dx = destination - position;
      if (Math.abs(dx) <= 2) {
        n.x = step.targetX;
        n.depth = step.targetDepth;
        n.zone = getZoneAtX(n.x);
        advanceRoutineStep(state);
        return;
      }

      var dir = dx > 0 ? 1 : -1;
      n.facing = dir;
      var move = Math.min(Math.abs(dx), NEIGHBOUR_SPEED * dt);
      n.x = worldXAtTravel(position + dir * move);
      n.depth += (step.targetDepth - n.depth) * Math.min(1, dt * 4);
      n.zone = getZoneAtX(n.x);
      n.walkPhase += dt * 8.0;
      n.stepAccum += move;
      if (n.stepAccum >= 105) {
        n.stepAccum = 0;
        pushEvent(state, { type: 'footstep', who: 'neighbour', x: n.x, zone: n.zone });
      }

      // Check Prank 4: banana peel on hallway floor while walking through hallway
      var peelX = HOTSPOTS.hallway_floor.x;
      var crossedPeel = (prevX <= peelX && n.x >= peelX) || (prevX >= peelX && n.x <= peelX);
      if (crossedPeel && state.pranks.banana_on_floor.status === 'armed') {
        n.x = peelX;
        n.zone = getZoneAtX(n.x);
        triggerPrank(state, 'banana_on_floor', false);
        return;
      }

      if (Math.abs(destination - travelX(n.x)) <= 2) {
        n.x = step.targetX;
        n.depth = step.targetDepth;
        n.zone = getZoneAtX(n.x);
        advanceRoutineStep(state);
      }
      return;
    }

    // Dwell step
    n.x = step.x;
    n.depth += (step.depth - n.depth) * Math.min(1, dt * 5);
    n.zone = getZoneAtX(n.x);
    if (step.id === 'take_bin_bag' && state.player.action?.id === 'kitchen_bin') return;
    n.stepTimer += dt;

    if (step.id === 'watch_tv') {
      n.facing = -1; // faces TV on the left
    } else if (step.id === 'dump_trash') {
      n.facing = -1;
      if (n.carryingBag && n.stepTimer + 1e-9 >= BAG_TIMING.dropStart + BAG_TIMING.drop) {
        setBagLocation(state, 'landing');
        pushEvent(state, { type: 'neighbour_drop', what: 'trash_bag', x: HOTSPOTS.trash_bag.x });
      }
      if (!n.husksDroppedInStep && n.stepTimer >= 3.5) {
        n.husksDroppedInStep = true;
        if (state.pranks.husks_in_sugar.status === 'unarmed' && !hasItem(state, 'husks')) {
          state.world.landingHusksAvailable = true;
          pushEvent(state, { type: 'neighbour_drop', what: 'seed_husks', x: HOTSPOTS.seed_husks.x });
        }
      }
    } else if (step.id === 'take_bin_bag') {
      n.facing = 1;
      if (n.stepTimer + 1e-9 >= CABINET_TIMING.take && state.world.bagLocation === 'bin') {
        setBagLocation(state, 'neighbour');
      }
    } else if (step.id === 'put_on_slippers') {
      n.facing = 1;
      if (n.stepTimer >= 1.5) {
        n.wearingSlippers = true;
      }
    } else if (step.id === 'drink_tea') {
      n.facing = 1;
    }

    // Check dwell prank trigger (after short 0.4s anticipation beat)
    if (step.prankTrigger && n.stepTimer >= 0.4 && state.pranks[step.prankTrigger].status === 'armed') {
      triggerPrank(state, step.prankTrigger, true);
      return;
    }

    if (n.stepTimer >= step.duration) {
      advanceRoutineStep(state);
    }
  }

  function canNeighbourSeePlayer(state) {
    if (state.phase !== 'playing') return false;
    if (state.finale || state.cutaway || state.finalePending) return false;
    var n = state.neighbour;
    var p = state.player;
    if (n.mode !== 'routine') return false;
    if (p.hiddenIn !== null) return false;

    var nZone = getZoneAtX(n.x);
    var pZone = getZoneAtX(p.x);
    if (nZone !== pZone) return false;

    var zoneDef = ZONES_BY_ID[nZone];
    return !!(zoneDef && zoneDef.neighbourFlat);
  }

  function hasContact(state) {
    return Math.abs(state.player.x - state.neighbour.x) <= MEET_DISTANCE;
  }

  function checkBump(state, hadContact, contact) {
    if (hadContact || !contact || state.phase !== 'playing' || state.finale || state.cutaway || state.finalePending ||
        state.neighbour.mode !== 'routine' || state.player.hiddenIn || !inNeighbourTerritory(state.player)) {
      return false;
    }
    handleCaught(state, 'bump');
    return true;
  }

  function handleCaught(state, reason) {
    var p = state.player;
    var n = state.neighbour;
    var caughtX = p.x;
    var caughtZone = getZoneAtX(caughtX);
    var depth = p.depth;
    var facing = p.facing;

    state.warnings += 1;
    state.comboCount = 0;
    state.lastPrankTime = null;

    // Bounce player back to their own safe flat
    if (p.action?.id === 'kitchen_bin') {
      // Finish closing the door as Tima is sent home.
      p.action.time = CABINET_TIMING.end -
        cabinetState(state).amount * (CABINET_TIMING.end - CABINET_TIMING.close);
      p.action.result = { ok: false, reason: 'caught' };
    } else {
      p.action = null;
    }
    p.caughtFromX = caughtX;
    p.caughtEffectTimer = 1.4;
    p.x = 360;
    p.depth = 0.35;
    p.targetX = null;
    p.pendingInteract = null;
    p.hiddenIn = null;
    p.facing = 1;
    p.zone = 'player_flat';
    p.leavingFlat = false;
    endYield(state);

    n.mode = 'scold';
    n.scoldTimer = SCOLD_DURATION;
    n.noticeTimer = 0;
    n.facing = caughtX >= n.x ? 1 : -1;

    pushEvent(state, {
      type: 'caught',
      reason: reason,
      warnings: state.warnings,
      maxWarnings: MAX_WARNINGS,
      rating: state.rating,
      x: caughtX,
      depth: depth,
      facing: facing,
      nx: n.x,
      zone: caughtZone
    });

    if (state.warnings >= MAX_WARNINGS) {
      state.phase = 'results';
      state.endReason = 'warnings';
      state.result = buildResult(state);
      pushEvent(state, { type: 'game_over', result: state.result });
    }
  }

  function stepSingle(state, dt) {
    if (state.phase !== 'playing') return;

    if (state.cutaway) {
      updateCutaway(state, dt);
      return;
    }
    if (state.finalePending) {
      endYield(state);
      // Only an interaction already in progress may finish; a queued walk must not hold the finale back.
      if (!state.player.action) {
        state.player.targetX = null;
        state.player.pendingInteract = null;
        startFinale(state);
      } else {
        state.elapsed += dt;
        state.timeLeft = Math.max(0, state.timeLeft - dt);
        updatePlayer(state, dt);
      }
      return;
    }

    state.elapsed += dt;
    if (!state.finale) {
      state.timeLeft = Math.max(0, state.timeLeft - dt);
    }

    var hadContact = hasContact(state);
    trackFrontDoor(state.player);
    updateYield(state, dt);
    updatePlayer(state, dt);
    trackFrontDoor(state.player);
    var contact = hasContact(state);
    if (checkBump(state, hadContact, contact)) return;

    // Check visibility/notice grace period before advancing neighbour routine
    var n = state.neighbour;
    var wasNoticing = n.noticeTimer > 0;
    if (canNeighbourSeePlayer(state)) {
      if (!wasNoticing) {
        pushEvent(state, { type: 'noticed', x: n.x, zone: n.zone });
      }
      n.facing = state.player.x >= n.x ? 1 : -1;
      n.noticeTimer += dt;
      if (n.noticeTimer + 1e-9 >= NOTICE_GRACE_DURATION) {
        n.noticeTimer = 0;
        handleCaught(state, 'seen');
        return;
      }
    } else {
      if (wasNoticing) {
        n.noticeTimer = 0;
        pushEvent(state, { type: 'notice_cancelled', x: n.x, zone: n.zone });
      }
      updateNeighbour(state, dt);
      if (state.cutaway || checkBump(state, hadContact || contact, hasContact(state))) return;
      if (canNeighbourSeePlayer(state)) {
        n.facing = state.player.x >= n.x ? 1 : -1;
        n.noticeTimer = dt;
        pushEvent(state, { type: 'noticed', x: n.x, zone: n.zone });
        if (n.noticeTimer + 1e-9 >= NOTICE_GRACE_DURATION) {
          n.noticeTimer = 0;
          handleCaught(state, 'seen');
          return;
        }
      }
    }

    // Check 5-minute air timer expiration
    if (!state.finale && !state.cutaway && !state.finalePending && state.timeLeft <= 0 && state.phase === 'playing') {
      endYield(state);
      state.phase = 'results';
      state.endReason = 'timeout';
      state.result = buildResult(state);
      pushEvent(state, { type: 'game_over', result: state.result });
    }
  }

  function update(state, dtSeconds) {
    if (!state || state.phase !== 'playing') return state;
    var remaining = dtSeconds;
    if (!(remaining > 0)) return state;

    while (remaining > 0 && state.phase === 'playing') {
      var step = remaining > MAX_STEP ? MAX_STEP : remaining;
      stepSingle(state, step);
      remaining -= step;
    }
    return state;
  }

  function getRoutineCycleDuration() {
    var total = 0;
    var x = ROUTINE_STEPS[0].x;
    for (var i = 0; i < ROUTINE_STEPS.length; i++) {
      var s = ROUTINE_STEPS[i];
      if (s.type === 'dwell') {
        total += s.duration;
        x = s.x;
      } else {
        total += Math.abs(travelX(s.targetX) - travelX(x)) / NEIGHBOUR_SPEED;
        x = s.targetX;
      }
    }
    return total;
  }

  var GameLogic = {
    WORLD_WIDTH: WORLD_WIDTH,
    PARTITION_WIDTH: PARTITION_WIDTH,
    ROOM_WIDTH: ROOM_WIDTH,
    ROOM_HEIGHT: ROOM_HEIGHT,
    AIR_DURATION: AIR_DURATION,
    MAX_WARNINGS: MAX_WARNINGS,
    COMBO_WINDOW: COMBO_WINDOW,
    WIN_RATING_THRESHOLD: WIN_RATING_THRESHOLD,
    PLAYER_SPEED: PLAYER_SPEED,
    NEIGHBOUR_SPEED: NEIGHBOUR_SPEED,
    RATING_PER_PRANK: RATING_PER_PRANK,
    RATING_COMBO_BONUS: RATING_COMBO_BONUS,
    RATING_FINALE_BONUS: RATING_FINALE_BONUS,
    NOTICE_GRACE_DURATION: NOTICE_GRACE_DURATION,
    MEET_DISTANCE: MEET_DISTANCE,
    DOOR_CLEAR: DOOR_CLEAR,
    YIELD_LANE: YIELD_LANE,
    ZONES: ZONES,
    ZONES_BY_ID: ZONES_BY_ID,
    HOTSPOTS: HOTSPOTS,
    PRANK_IDS: PRANK_IDS,
    ROUTINE_STEPS: ROUTINE_STEPS,
    BAG_TIMING: BAG_TIMING,
    CABINET_TIMING: CABINET_TIMING,
    FINALE_THINK: FINALE_THINK,
    cabinetState: cabinetState,

    createInitialState: createInitialState,
    startGame: startGame,
    update: update,
    drainEvents: drainEvents,
    getZoneAtX: getZoneAtX,
    getStarsForRating: getStarsForRating,
    getRoutineCycleDuration: getRoutineCycleDuration,
    countTriggeredPranks: countTriggeredPranks,
    countArmedOrTriggeredPranks: countArmedOrTriggeredPranks,
    hasItem: hasItem,
    selectItem: selectItem,
    isHotspotVisible: isHotspotVisible,
    isHotspotActionable: isHotspotActionable,
    listHotspots: listHotspots,
    commandWalkTo: commandWalkTo,
    commandInteract: commandInteract,
    performInteraction: performInteraction,
    canNeighbourSeePlayer: canNeighbourSeePlayer
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = GameLogic;
  } else {
    root.GameLogic = GameLogic;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
