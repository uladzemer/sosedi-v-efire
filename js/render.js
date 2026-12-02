(function (root) {
  'use strict';

  const assets = root.ASSETS;
  const logic = root.GameLogic;
  const { ROOM_WIDTH: W, ROOM_HEIGHT: H, WORLD_WIDTH, PARTITION_WIDTH, HOTSPOTS, ZONES } = logic;
  const layers = { zones: {}, front: {}, walls: {}, doors: {}, far: {}, props: {}, fx: {}, ui: {},
    chars: { tima: {}, zhora: {} } };
  const missing = [];

  function loadAssets(onProgress) {
    const entries = [];
    function collect(paths, target) {
      for (const key of Object.keys(paths)) {
        if (typeof paths[key] === 'string') entries.push({ key, path: paths[key], target });
        else collect(paths[key], target[key]);
      }
    }
    collect(assets, layers);
    let loaded = 0;
    const pending = entries.map(({ key, path, target }) => new Promise(resolve => {
      const image = new Image();
      function done() {
        onProgress(++loaded, entries.length);
        resolve();
      }
      image.onload = () => { target[key] = image; done(); };
      image.onerror = () => { missing.push(path); done(); };
      image.src = path;
    }));
    return Promise.all(pending).then(() => missing);
  }

  function buffer(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    return canvas;
  }

  function cachedImage(image, width, shade = 1) {
    if (!image) return null;
    const canvas = buffer(width, width * image.height / image.width);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    if (shade < 1) {
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(0,0,0,' + (1 - shade) + ')';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    return canvas;
  }

  function glow(dark, light, edge) {
    const canvas = buffer(192, 192);
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(96, 96, dark, 96, 96, 96);
    gradient.addColorStop(0, light);
    gradient.addColorStop(1, edge);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 192, 192);
    return canvas;
  }

  const floorY = depth => H * (.971 - .131 * depth);
  const propY = {
    superglue: H * .565, kitchen_bin: H * .74, sugar_bowl: H * .551,
    tv_remote: H * .613, wardrobe: H * .47, curtain: H * .65,
    chute: H * .59, slippers: H * .85, broom_dustpan: H * .874,
    trash_bag: floorY(.42), seed_husks: floorY(.28), hallway_floor: floorY(.30)
  };
  const propHeight = {
    superglue: 14, broom: 151, dustpan: 27, trash_bag: 56, trash_bag_torn: 64, husks_pile: 13,
    husks_dustpan: 19, slippers: 24, slippers_trash: 24, banana_peel: 15, sugar_bowl: 26,
    sugar_bowl_husks: 26, tv_remote: 21, tv_remote_glue: 21, seed_bowl: 17,
    seed_cone: 33, tea_glass: 28, wardrobe_eyes: 111, curtain_feet: 12
  };
  const markerOffset = {
    superglue: 13, kitchen_bin: 20, broom_dustpan: 72, trash_bag: 31, sugar_bowl: 19,
    tv_remote: 14, slippers: 15, hallway_floor: 8, seed_husks: 17, chute: 10, wardrobe: 0, curtain: 0
  };
  const hotspotIds = Object.keys(HOTSPOTS);
  const hotspotAvailable = (state, id) => HOTSPOTS[id].kind === 'prop'
    ? logic.isHotspotVisible(state, id) : logic.isHotspotActionable(state, id);
  const fxInfo = {
    dust_puff: [5, 24], impact_star: [4, 70], steam_puff: [5, 26],
    anger_steam: [4, 25], sweat_drops: [3, 20], sparkle: [4, 32],
    exclaim: [1, 34], heart: [1, 27], laugh_burst: [4, 46]
  };
  // These two atlases contain individual debris cutouts instead of animation frames.
  const debris = {
    rubbish_bits: [[0, 0, 54, 68], [54, 0, 62, 68], [116, 0, 74, 68], [190, 0, 52, 68],
      [0, 68, 54, 68], [54, 68, 66, 68], [120, 68, 70, 68], [190, 68, 52, 68]],
    seed_husk_bits: [[0, 0, 32, 34], [32, 0, 27, 34], [59, 0, 34, 34],
      [0, 34, 32, 32], [32, 34, 27, 32], [59, 34, 34, 32]]
  };
  const kettleX = ZONES[3].artX + W * .34;
  const kettleHandle = { x: ZONES[3].artX + W * .337, y: H * .417 };
  const playerHeads = { sneak: 'head_sly', pick_up: 'head_focus', place: 'head_focus', sweep: 'head_focus',
    hide_enter: 'head_focus', caught: 'head_scared', cheer: 'head_cheer' };
  const markerShift = { trash_bag: -84, seed_husks: 82 };
  // Source rectangles trim transparent room-sized margins. Destination
  // rectangles leave room for props, routine stops and the open door leaves.
  const foreground = {
    player_flat: [[0, 559, 275, 386], [.02, .64, .135, .36]],
    landing: [[1427, 656, 252, 289], [.528, .83, .112, .17]],
    hallway: [[94, 0, 180, 163], [.17, 0, .1, .169]],
    kitchen: [[5, 648, 301, 297], [.06, .72, .15, .28]],
    living_room: [[1363, 779, 316, 166], [.884, .875, .095, .125]]
  };

  const crowdCell = 192;
  const handAnchors = {
    broom: [.50, .39], trash_bag: [.50, .23], seed_cone: [.50, .58], slippers: [.50, .35],
    tea_glass: [.90, .46], tv_remote: [.53, .56], tv_remote_glue: [.53, .56],
    superglue: [.52, .47], banana_peel: [.49, .48], husks_dustpan: [.74, .46],
    sugar_bowl: [.50, .21]
  };
  const pickupContact = .25;
  const grabBagContact = .29;
  const dropBagContact = .65;
  const broomRestTilt = -.24;
  const broomRestBase = -.75;
  const placeContact = .37;
  const tossRelease = .50;
  const scoopStart = .95;
  const chuteGripY = H * .527;
  const chuteHatch = { x: .443, y: .503, width: .056, height: .117 };
  const wallActions = new Set(['superglue', 'kitchen_bin', 'sugar_bowl', 'tv_remote', 'wardrobe', 'curtain', 'chute']);
  const floorActions = new Set(['trash_bag', 'hallway_floor', 'slippers', 'seed_husks']);
  const finaleBagX = HOTSPOTS.trash_bag.x - 42;
  const cheerX = HOTSPOTS.chute.x - 156;
  const seams = ['tima_front', 'zhora_front', 'interior', 'interior'].map((type, index) =>
    ({ x: ZONES[index].x1, width: PARTITION_WIDTH, type, index }));
  const seamPositions = seams.map(seam => seam.x);
  const actorIds = ['tima', 'zhora'];
  const doorLane = .48;
  const doorHeight = 257;
  const handleU = .83;
  const handleV = .562;
  const wallHeight = 402;

  // A fixed hinge and one affine projection are shared by the wood, hardware
  // and hand target. Positive travel sends the latch upstage.
  function leafRegistration(seam, amount, out = {}) {
    const entrance = seam.type !== 'interior';
    const width = entrance ? 109 : 97;
    const angle = .05 + 1.4 * Math.min(1, Math.max(0, amount)) +
      Math.min(0, amount);
    out.hingeX = seam.x + (entrance ? 49 : 44);
    out.hingeY = floorY(doorLane) - 9 - doorHeight;
    out.dx = -width * Math.cos(angle);
    out.dy = -out.dx * .15 - width * .43 * Math.sin(angle);
    out.height = doorHeight;
    out.x = out.hingeX + out.dx * handleU;
    out.y = out.hingeY + out.dy * handleU + doorHeight * handleV;
    return out;
  }

  function displayDoorAmount(previous, target, dt) {
    const delta = target - previous;
    return previous + Math.sign(delta) * Math.min(Math.abs(delta), dt * 13);
  }

  function pullDoorStage(distance, sneak, loaded = false) {
    const move = (from, to) => smooth((from - distance) / (from - to));
    const crack = move(67, 54);
    const travel = sneak ? .24 * crack + .76 * move(25, 4) : move(62, 7);
    // Advance to the latch, step back and downstage to give it room, then
    // return to the regular lane. These offsets only affect the drawn rig.
    const clearance = loaded ? 20 * move(45, 27) * (1 - move(19, 0)) : 0;
    const offset = -37 * move(115, 62) + 43 * move(47, 20) - 6 * move(15, -34) + clearance;
    const stepAside = 6 * move(56, 31) * (1 - move(34, 16)) * smooth((distance + offset - 7) / 14);
    return { travel, offset, stepAside };
  }
  const smooth = value => {
    const t = Math.max(0, Math.min(1, value));
    return t * t * (3 - 2 * t);
  };

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.tima = new root.Puppet.Actor(root.RIGS.tima);
      this.zhora = new root.Puppet.Actor(root.RIGS.zhora);
      this.reducedMotion = root.matchMedia('(prefers-reduced-motion: reduce)');
      this.coarsePointer = root.matchMedia('(pointer: coarse)');
      this.pointerPoint = { x: 0, y: 0 };
      this.frames = {
        tima: { id: 'tima', puppet: this.tima, motion: {} },
        zhora: { id: 'zhora', puppet: this.zhora, motion: {} }
      };
      this.doorSamples = actorIds.map(id => ({ id }));
      this.doorScratch = seams.map(() => ({}));
      this.doorVisible = seams.map(() => false);
      this.leafPosition = {};
      this.doorReaches = { tima: {}, zhora: {} };
      this.doorActors = { tima: null, zhora: null };
      this.doorShifts = { tima: null, zhora: null };
      this.actionReaches = { tima: {}, zhora: {} };
      this.sweepFarReach = { side: 'far', lean: 0, weight: 1 };
      this.sweepFloor = {};
      this.itemGrip = [0, 0];
      this.frontFade = ZONES.map(() => 0);
      this.grabBagStep = logic.ROUTINE_STEPS.find(step => step.id === 'grab_bag');
      this.lampGlow = glow(0, 'rgba(255,209,121,.19)', 'rgba(255,209,121,0)');
      this.shadow = glow(0, 'rgba(32,18,17,.55)', 'rgba(32,18,17,0)');
      this.reset();
      this.attachNeighbour = this.drawNeighbourAttachment.bind(this);
      this.attachPlayer = this.drawPlayerAttachment.bind(this);
    }

    reset(state) {
      this.camera = state ? state.player.x : W / 2;
      this.zoom = 1;
      this.shake = 0;
      this.hitStop = 0;
      this.gagBeat = 0;
      this.gagImpacted = false;
      this.cameraFocus = 0;
      this.clock = 0;
      this.audience = 'idle';
      this.audienceTimer = 0;
      this.effects = [];
      this.playerAction = '';
      this.actionTimer = 0;
      this.playerItem = null;
      this.playerActionTarget = null;
      this.caughtPose = null;
      this.bump = null;
      this.finalePlayer = null;
      this.restartPlayer = false;
      this.doors = seams.map(() => root.Doors.closedDoor());
      this.previousX = state ? { tima: state.player.x, zhora: state.neighbour.x } : {};
      this.motionX = { ...this.previousX };
      this.reach = {};
      this.doorActors.tima = this.doorActors.zhora = null;
      this.doorShifts.tima = this.doorShifts.zhora = null;
      this.frontFade.fill(0);
      this.frameSeconds = 0;
      this.frames.tima.actor = this.frames.zhora.actor = null;
      this.doorTemper = 0;
      this.tima.reset();
      this.zhora.reset();
    }

    resize(portrait) {
      this.width = this.canvas.clientWidth;
      this.height = this.canvas.clientHeight;
      const dpr = Math.min(2, root.devicePixelRatio || 1);
      this.canvas.width = Math.round(this.width * dpr);
      this.canvas.height = Math.round(this.height * dpr);
      this.dpr = dpr;
      this.portrait = portrait;
      this.curtainWidth = Math.min(this.width * .085, this.height * .23);
      this.crowdHeight = Math.min(108, Math.max(52, this.height * .128));
      this.valanceHeight = Math.min(58, this.height * .105);
      this.stageTop = this.valanceHeight - 4;
      this.stageBottom = this.height - this.crowdHeight - 11;
      this.baseScale = portrait
        ? Math.min((this.stageBottom - this.stageTop) / H, this.width / (W * .76))
        : (this.stageBottom - this.stageTop) / H;
      this.baseScale = Math.max(.12, this.baseScale);
      this.vignette = buffer(320, 192);
      const v = this.vignette.getContext('2d');
      const g = v.createRadialGradient(160, 99, 64, 160, 99, 189);
      g.addColorStop(0, 'rgba(15,10,15,0)');
      g.addColorStop(1, 'rgba(15,10,15,.55)');
      v.fillStyle = g;
      v.fillRect(0, 0, 320, 192);
      this.cache();
      this.cacheFrame();
    }

    cache() {
      if (!this.ready || !this.baseScale) return;
      const width = Math.ceil(W * this.baseScale * this.dpr * 1.09 / 64) * 64;
      if (width === this.cacheWidth) return;
      this.cacheWidth = width;
      this.rooms = {};
      this.front = {};
      for (const zone of ZONES) {
        this.rooms[zone.id] = cachedImage(layers.zones[zone.id], Math.min(1680, width));
        const image = layers.front[zone.id];
        const [x, y, w, h] = foreground[zone.id][0];
        if (image) {
          const crop = buffer(w, h);
          crop.getContext('2d').drawImage(image, x, y, w, h, 0, 0, w, h);
          this.front[zone.id] = crop;
        }
      }
      this.walls = {
        ...layers.walls, end: cachedImage(layers.walls.end, width * PARTITION_WIDTH / W)
      };
      this.city = cachedImage(layers.far.city, Math.min(1914, 3 * width));
      this.actors = {};
      for (const id of ['tima', 'zhora']) {
        const normal = {};
        const shaded = {};
        const rig = root.RIGS[id];
        for (const [key, image] of Object.entries(layers.chars[id])) {
          const w = Math.min(image.width, Math.ceil(image.width * width / W * .36));
          normal[key] = cachedImage(image, w);
          if (key === 'forearm_fold') {
            root.Puppet.featherElbow(normal[key].getContext('2d'), normal[key].width, normal[key].height);
          }
        }
        for (const part of Object.values(rig.parts)) {
          if (!part.shade) continue;
          for (const sprite of [part, ...Object.values(part.variants || {})]) {
            const key = sprite.file.slice(0, -4);
            if (normal[key] && !shaded[key]) shaded[key] = cachedImage(normal[key], normal[key].width, part.shade);
          }
        }
        if (normal.hand_grip_front) {
          const front = normal.hand_grip_front;
          shaded.hand_grip_front = cachedImage(front, front.width, rig.parts.far_hand.shade);
        }
        this.actors[id] = { normal, shaded };
      }
    }

    cacheFrame() {
      if (!this.ready) return;
      const key = this.width + '/' + this.height + '/' + this.dpr;
      if (key === this.frameCacheKey) return;
      this.frameCacheKey = key;
      const ui = layers.ui;
      this.frameArt = {
        ...ui,
        curtain_left: cachedImage(ui.curtain_left, Math.min(294, Math.max(this.curtainWidth, this.height * 294 / 921) * this.dpr)),
        curtain_top: cachedImage(ui.curtain_top, Math.min(1628, this.width * this.dpr))
      };
    }

    start() {
      this.ready = true;
      this.cache();
      this.cacheFrame();
    }

    focusCamera(x, time, zoom = false) {
      this.focusX = x;
      this.focusZoom = zoom;
      this.cameraFocus = time;
    }

    triggerAudience(mode, duration) {
      this.audience = mode;
      this.audienceTimer = duration;
    }

    spawn(id, x, y, life, vx = 0, vy = 0, gravity = 0, delay = 0) {
      this.effects.push({ id, x, y, life, age: -delay, vx, vy, gravity });
    }

    handleEvent(event, state) {
      const n = state.neighbour;
      switch (event.type) {
        case 'feedback':
          if (event.key === 'chuteInfo') {
            this.playerAction = 'inspect_chute';
            this.actionTimer = root.Puppet.clips.inspect_chute.duration;
            this.playerItem = logic.hasItem(state, 'trash_bag') ? 'trash_bag' : null;
            this.playerActionTarget = 'chute';
            this.restartPlayer = true;
          }
          break;
        case 'footstep': {
          const actor = event.who === 'player' ? state.player : n;
          this.spawn('dust_puff', event.x, floorY(actor.depth), .37, -actor.facing * 22, -15);
          break;
        }
        case 'pickup':
        case 'prank_armed':
        case 'hide':
        case 'caught':
          this.playerAction = { pickup: 'pick_up', prank_armed: 'place', hide: 'hide_enter', caught: 'caught' }[event.type];
          this.actionTimer = { pickup: .55, prank_armed: .58, hide: .29, caught: .74 }[event.type];
          this.restartPlayer = true;
          const item = event.type === 'prank_armed' ? HOTSPOTS[event.hotspotId].requiredItem : event.itemId;
          if (event.swept) {
            this.playerAction = 'sweep';
            this.actionTimer = root.Puppet.clips.sweep.duration;
          }
          this.playerItem = ({ husks: 'husks_dustpan' }[item] || item) ?? null;
          this.playerActionTarget = event.hotspotId;
          if (event.type === 'prank_armed') {
            this.spawn('sparkle', event.x + 18, propY[event.hotspotId] - 22, .72, 0, -14, placeContact);
          }
          if (event.type === 'caught') {
            this.caughtPose = { x: event.x, depth: event.depth, facing: event.x > event.nx ? -1 : 1 };
            this.focusCamera((event.x + event.nx) / 2, .79);
            if (event.reason === 'bump') {
              const door = seams.find(seam =>
                Math.abs(seam.x - event.x) <= logic.DOOR_CLEAR ||
                Math.abs(seam.x - event.nx) <= logic.DOOR_CLEAR);
              this.bump = { door, elapsed: 0, x: event.x, nx: event.nx };
              this.hitStop = this.reducedMotion.matches ? 0 : .15;
              this.doorActors.tima = this.doorActors.zhora = null;
              this.doorShifts.tima = this.doorShifts.zhora = null;
              this.reach.tima = this.reach.zhora = null;
              this.tima.turn(false, .24);
            }
          }
          break;
        case 'prank_triggered':
          this.focusCamera(event.x, 3.65, true);
          this.gagBeat = 0;
          this.gagImpacted = false;
          break;
        case 'finale_toss':
          this.spawn('heart', event.x, H * .26, 2, 0, -15);
          break;
      }
    }

    burst(id, x, y, facing, forward) {
      const pieces = debris[id];
      for (let i = 0; i < pieces.length; i++) {
        const spread = i / (pieces.length - 1);
        this.effects.push({ id, piece: pieces[i], x, y, age: 0,
          life: .43 + (i % 4) * .106, gravity: 260, spin: 4 + (i % 3) * 2,
          vx: (forward - 73 + 149 * spread) * facing, vy: -49 - (i * 39 % 125) });
      }
    }

    impact(n) {
      this.gagImpacted = true;
      this.shake = .3;
      this.hitStop = this.reducedMotion.matches ? 0 : .068;
      const y = floorY(n.depth);
      const id = n.gagPrankId;
      this.spawn('impact_star', n.x + n.facing * 50, y - (id === 'banana_on_floor' ? 22 : 103), .51);
      if (id === 'banana_on_floor' || id === 'trash_in_slippers') this.spawn('dust_puff', n.x, y, .45, 12, -7);
      if (id === 'trash_in_slippers') this.burst('rubbish_bits', n.x + n.facing * 32, y - 43, n.facing, 5);
      if (id === 'husks_in_sugar') this.burst('seed_husk_bits', n.x + n.facing * 43, y - 172, n.facing, 102);
    }

    simulationStep(dt) {
      const stopped = Math.min(dt, this.hitStop);
      this.hitStop -= stopped;
      return dt - stopped;
    }

    updateDoors(state, dt, playerPose) {
      const p = state.player;
      const n = state.neighbour;
      const routine = logic.ROUTINE_STEPS[n.stepIndex];
      // Gag and notice poses keep Zhora stationary. Carry the shove into his first nearby pass.
      const agitated = n.mode === 'angry' || n.mode === 'chase' || n.mode === 'chasing' || n.noticeTimer > 0;
      this.doorTemper = agitated ? 4 : Math.max(0, this.doorTemper - dt);
      const tima = this.doorSamples[0];
      const zhora = this.doorSamples[1];
      this.sampleDoorActor(tima, p, p.yielding ? null : p.targetX, playerPose === 'sneak' ? 'sneak' : 'walk');
      tima.hidden ||= Boolean(p.yielding || this.caughtPose);
      this.sampleDoorActor(zhora, n, state.finale ?
        HOTSPOTS[state.finale.stage === 'carry' ? 'chute' : 'trash_bag'].x : routine.targetX,
        this.doorTemper ? 'slam' : 'shove');
      this.reach.tima = this.reach.zhora = null;
      this.doorActors.tima = this.doorActors.zhora = null;
      for (const seam of seams) {
        const i = seam.index;
        if (this.bump?.door === seam) continue;
        const door = this.doors[i];
        for (const sample of this.doorSamples) {
          sample.crosses = Number.isFinite(sample.target) &&
            (sample.target - seam.x) * (sample.direction || Math.sign(sample.target - sample.x)) > 0;
        }
        const next = root.Doors.advance(door, seam, this.doorSamples, dt, this.doorScratch[i]);
        if (next !== door) this.doorScratch[i] = door;
        if (next.phase === 'closed') next.direction = door.direction;
        // Keep the release latched until this opening ends, even if the
        // moving lever briefly passes back into range.
        const continuing = door.phase === 'opening' || door.phase === 'open';
        next.gripState = continuing ? door.gripState : null;
        const opener = next.actor === 'tima' ? tima : next.actor === 'zhora' ? zhora : null;
        const passing = opener && !opener.hidden && opener.crosses &&
          (!opener.direction || opener.direction === next.direction) &&
          (next.phase === 'opening' || next.phase === 'open');
        const distance = passing ? (seam.x - opener.x) * next.direction : 0;
        const loaded = opener?.id === 'zhora' && state.neighbour.carryingBag;
        const pull = passing && next.direction < 0 ? pullDoorStage(distance, next.style === 'sneak', loaded) : null;
        const before = door.displayAmount ?? door.amount;
        const target = pull ? Math.min(next.amount, pull.travel) : next.amount;
        next.displayAmount = displayDoorAmount(before, target, dt);
        const openingSound = before <= .08 && next.displayAmount > .08 && next.phase !== 'closing';
        if (next.style === 'slam' && openingSound) {
          this.doorTemper = 0;
        }
        const visible = Math.abs(seam.x - this.camera) < this.width / this.scale / 2 + 70;
        if (visible) {
          const pan = (seam.x - this.camera) * this.scale / (this.width / 2);
          if (openingSound) {
            root.GameAudio.playDoor(next.style === 'slam' ? 'slam' : 'open', seam.type, pan);
            if (next.style === 'slam') {
              this.shake = Math.max(this.shake, .17);
              this.spawn('dust_puff', seam.x, floorY(doorLane), .35, 18 * next.direction, -17);
            }
          }
          if (door.phase === 'closing' && before > .03 && next.displayAmount <= .03) {
            root.GameAudio.playDoor('close', seam.type, pan);
          }
        }
        if (passing && distance > -34 && distance < 150) {
          this.updateDoorGrip(state, seam, next, opener, distance, pull);
        } else if (next.gripState === 'holding') {
          next.gripState = 'released';
        }
        this.doors[i] = next;
      }
      for (const id of actorIds) {
        const shift = this.doorShifts[id];
        const frame = this.frames[id];
        if (!shift || this.doorActors[id]) continue;
        const retain = frame.actor.caughtEffectTimer > 0 || frame.actor.hiddenIn ||
          frame.actor.yielding || this.bump ? 0 : Math.exp(-23 * dt);
        this.stageDoorActor(frame, { offset: shift.offset * retain, stepAside: shift.stepAside * retain });
      }
    }

    sampleDoorActor(sample, actor, target, style) {
      // A catch teleports Tima home without walking through the intervening doors.
      const previousX = actor.caughtEffectTimer > 0 ? actor.x : (this.previousX[sample.id] ?? actor.x);
      sample.x = actor.x;
      sample.previousX = previousX;
      sample.direction = Math.sign(actor.x - previousX);
      sample.target = target;
      sample.style = style;
      sample.hidden = Boolean(actor.hiddenIn);
      this.previousX[sample.id] = actor.x;
    }

    stageDoorActor(frame, shift) {
      if (Math.abs(shift.offset) + Math.abs(shift.stepAside) < .05) {
        this.doorShifts[frame.id] = null;
        return;
      }
      const staged = { ...frame.actor, x: frame.actor.x + shift.offset };
      this.setFrameActor(frame, staged);
      frame.ground += shift.stepAside;
      frame.depth -= shift.stepAside / (H * .131);
      this.doorActors[frame.id] = staged;
      this.doorShifts[frame.id] = shift;
    }

    updateDoorGrip(state, seam, door, opener, distance, pull) {
      const id = opener.id;
      const frame = this.frames[id];
      const pushing = door.direction > 0;
      if (pull) this.stageDoorActor(frame, pull);
      else if (pushing) {
        // Leave space for the palm as the walk catches up to the closed leaf.
        const offset = -27 * smooth((81 - distance) / 37) * smooth(distance / 30) *
          (1 - smooth((door.displayAmount - .55) / .37));
        this.stageDoorActor(frame, { offset, stepAside: 0 });
      }
      const side = (id === 'zhora' ? state.neighbour.carryingBag : this.playerItem) ? 'far' : 'near';
      const lean = pushing && door.style === 'slam' ? 18 : 12;
      const position = leafRegistration(seam, door.displayAmount, this.leafPosition);
      const reach = this.doorReaches[id];
      reach.side = side;
      reach.lean = lean;
      reach.openPalm = pushing;
      reach.handAngle = pushing ? -.88 - door.displayAmount * .18 : id === 'zhora' ? -1.75 : -1.08;
      reach.seam = seam;
      reach.amount = door.displayAmount;
      const palmInset = .085;
      reach.x = position.x - (pushing ? position.dx * palmInset : 0);
      reach.y = position.y + (pushing ? 25 - position.dy * palmInset : 0);
      reach.contact = false;
      if (door.gripState !== 'released' && distance > (pushing ? 8 : 11) && door.displayAmount < .94) {
        this.prepareActor(frame, state);
        const range = frame.puppet.gripRange(side, lean, pushing, reach.handAngle);
        reach.contact = frame.puppet.canGrip(range, reach.x, reach.y);
        if (reach.contact && pushing) {
          if (side === 'near') frame.nearHand = 'hand_open';
          else frame.farHand = 'hand_open';
        }
      }
      if (reach.contact) door.gripState = 'holding';
      else if (door.gripState === 'holding') door.gripState = 'released';
      reach.gripped = reach.contact && !pushing;
      reach.weight = reach.contact ? 1 :
        smooth((145 - distance) / 63) * smooth((distance + 9) / 38) * (1 - smooth((door.displayAmount - .9) / .1));
      if (reach.weight <= .01) return;
      this.reach[id] = reach;
    }

    updateVisuals(state, dt, realDt) {
      this.clock += realDt;
      this.frameSeconds = realDt;
      this.cameraFocus = Math.max(0, this.cameraFocus - dt);
      this.shake = Math.max(0, this.shake - realDt);
      this.audienceTimer = Math.max(0, this.audienceTimer - dt);
      const p = state.player;
      const n = state.neighbour;
      const finale = state.finale;
      const focus = finale || this.cameraFocus > 0;
      const maxZoom = !this.reducedMotion.matches && !finale && this.focusZoom && this.cameraFocus > 0 ? 1.075 : 1;
      this.zoom = this.reducedMotion.matches ? 1 : this.zoom + (maxZoom - this.zoom) * (1 - Math.exp(-realDt * 6));
      this.scale = this.baseScale * this.zoom;
      const viewLeft = this.width / (2 * this.scale);
      const lookAhead = p.targetX === null || p.yielding ? 0 : Math.max(-62, Math.min(62, (p.targetX - p.x) * .28));
      const target = finale ? n.x : focus ? this.focusX : p.x + lookAhead;
      const endMargin = PARTITION_WIDTH * .64;
      const minCamera = viewLeft - endMargin;
      const maxCamera = WORLD_WIDTH - viewLeft + endMargin;
      const center = Math.max(minCamera, Math.min(maxCamera, target));
      this.camera += (center - this.camera) * (1 - Math.exp(-realDt * (focus ? 12 : 8)));
      this.camera = Math.max(minCamera, Math.min(maxCamera, this.camera));
      const shake = this.reducedMotion.matches ? 0 : Math.sin(this.clock * 107) * this.shake * 15;
      this.originX = this.width / 2 - this.camera * this.scale + shake;
      this.originY = this.portrait ? (this.stageTop + this.stageBottom - H * this.scale) / 2 :
        this.stageBottom - H * this.scale;

      this.actionTimer = Math.max(0, this.actionTimer - dt);
      const walking = p.targetX !== null && !p.yielding;
      if ((walking || p.yielding) && !this.caughtPose) this.actionTimer = 0;
      if (!this.actionTimer) {
        this.playerItem = logic.hasItem(state, 'trash_bag') ? 'trash_bag' : null;
        this.playerActionTarget = null;
        this.caughtPose = null;
        this.bump = null;
      }
      const bump = this.bump;
      if (bump) {
        const direction = Math.sign(bump.x - bump.nx) || -n.facing;
        // A fixed simulation step can end inside the contact radius. Keep
        // the silhouettes readable at the current canvas scale.
        const spread = Math.max(0, 56 / this.scale - Math.abs(bump.x - bump.nx)) / 2;
        this.caughtPose.x = bump.x + direction * spread;
        this.caughtPose.facing = -direction;
        bump.neighbour = { ...n, x: bump.nx - direction * spread };
        if (bump.door) {
          const door = this.doors[bump.door.index];
          Object.assign(door, { phase: 'open', amount: 1, displayAmount: 1, quiet: 0, gripState: 'released' });
        }
      }
      const close = Math.abs(logic.ZONES_BY_ID[p.zone].index - logic.ZONES_BY_ID[n.zone].index) <= 1;
      const stagedPlayer = finale && p.zone === 'landing' && !p.hiddenIn ? this.stageFinalePlayer(p, dt) : null;
      const playerMotion = this.actorMotion(stagedPlayer || p, 'tima');
      const retreating = p.yielding && playerMotion.distance > .01;
      const playerPose = this.actionTimer > 0 ? this.playerAction :
        finale ? (stagedPlayer && stagedPlayer.x !== cheerX ? 'walk' : 'cheer') :
          retreating ? 'walk' : walking ? (close ? 'sneak' : 'walk') : 'idle';
      const approachingDoor = walking && seamPositions.some(x => Math.abs(p.x - x) < 150 &&
        (p.x - x) * (p.targetX - x) < 0);
      this.tima.turn(Boolean(p.yielding) || (!walking && wallActions.has(this.playerActionTarget)), approachingDoor ? .24 : dt);
      this.tima.update(playerPose, bump && this.hitStop > 0 ? 0 : dt, this.restartPlayer, playerMotion,
        floorActions.has(this.playerActionTarget));
      this.restartPlayer = false;

      let pose = 'idle';
      const step = logic.ROUTINE_STEPS[n.stepIndex];
      const stagedNeighbour = bump?.neighbour || n;
      const motion = this.actorMotion(stagedNeighbour, 'zhora');
      if (finale) {
        pose = finale.stage === 'toss' ? 'toss' :
          finale.stage === 'pickup' && finale.timer > 0 ? 'pick_up' : 'finale';
      } else if (n.noticeTimer > 0) pose = 'notice';
      else if (n.mode === 'scold') pose = bump && bump.elapsed < root.Puppet.clips.startle.duration ? 'startle' : 'scold';
      else if (n.mode === 'slip') pose = 'slip';
      else if (n.mode === 'angry') pose = n.gagPrankId === 'banana_on_floor' ? 'banana_recover' : n.gagPrankId;
      else if (step.type === 'walk') pose = n.carryingBag ? 'carry_bag' : 'shuffle';
      else if (step.id === 'watch_tv') pose = 'sit_tv';
      else if (step.id === 'boil_kettle' && n.stepTimer < root.Puppet.clips.boil_kettle.duration) pose = 'boil_kettle';
      else if (step.id === 'put_on_slippers') pose = 'put_on_slippers';
      else if (step.id === 'drink_tea') pose = n.stepTimer < root.Puppet.clips.handle_sugar.duration ? 'handle_sugar' : 'drink_tea';
      else if (step.id === 'grab_bag' && n.stepTimer >= 1.71 && n.stepTimer < 2.28) pose = 'pick_up';
      else if (step.id === 'dump_trash' && n.stepTimer >= .85 && n.stepTimer <= 2.05) pose = 'drop_bag';
      this.zhora.footwear = n.wearingSlippers || pose === 'trash_in_slippers' ? 'foot' : 'foot_bare';
      this.zhora.turn(pose === 'toss', this.hitStop > 0 ? 0 : dt);
      this.zhora.update(pose, this.hitStop > 0 ? 0 : dt, false, motion);
      if (bump && this.hitStop <= 0) bump.elapsed += dt;
      this.setFrameActor(this.frames.tima, stagedPlayer || this.caughtPose || p, true);
      this.setFrameActor(this.frames.zhora, stagedNeighbour, true);
      if (state.phase === 'playing') this.updateDoors(state, dt, playerPose);

      if (n.gagPrankId && !this.gagImpacted) {
        this.gagBeat += dt;
        const delay = n.gagPrankId === 'banana_on_floor' ? .48 : n.gagPrankId === 'husks_in_sugar' ? .48 : .19;
        if (this.gagBeat >= delay) this.impact(n);
      }
      for (let i = this.effects.length - 1; i >= 0; i--) {
        const e = this.effects[i];
        e.age += dt;
        if (e.age > e.life) this.effects.splice(i, 1);
      }
    }

    stageFinalePlayer(player, dt) {
      // Give Zhora and the bag a clear path to the hatch if Tima ended the
      // episode on the landing. The move belongs to the cutscene.
      const pose = this.finalePlayer ??= { ...player };
      const distance = cheerX - pose.x;
      pose.x += Math.sign(distance) * Math.min(Math.abs(distance), 215 * dt);
      pose.depth += (.66 - pose.depth) * (1 - Math.exp(-dt * 5));
      pose.facing = pose.x === cheerX ? 1 : Math.sign(distance);
      return pose;
    }

    actorDepth(actor) {
      if (actor === this.caughtPose) return actor.depth;
      let distance = Infinity;
      for (const x of seamPositions) distance = Math.min(distance, Math.abs(x - actor.x));
      const throughDoor = smooth((logic.DOOR_CLEAR - distance) / 38);
      return actor.depth + (doorLane - actor.depth) * throughDoor;
    }

    actorScale(depth) { return .333 * (.99 + (1 - depth) * .065); }

    actorMotion(actor, id) {
      const previous = this.motionX[id] ?? actor.x;
      this.motionX[id] = actor.x;
      const motion = this.frames[id].motion;
      motion.depth = this.actorDepth(actor);
      motion.distance = actor.caughtEffectTimer > 0 ? 0 : Math.abs(actor.x - previous);
      motion.scale = this.actorScale(motion.depth);
      this.frames[id].motionActor = actor;
      return motion;
    }

    screenToWorldX(x) { return (x - this.originX) / this.scale; }
    yToDepth(y) { return (.971 - (y - this.originY) / this.scale / H) / .131; }
    inRoom(x, y) {
      return x >= this.originX && x <= this.originX + WORLD_WIDTH * this.scale &&
        y >= this.originY && y <= this.originY + H * this.scale + 8;
    }

    markerPosition(id) {
      return {
        x: this.originX + this.propX(id) * this.scale,
        y: this.originY + (propY[id] - markerOffset[id]) * this.scale
      };
    }

    propX(id) { return HOTSPOTS[id].x + (markerShift[id] || 0); }

    setPointer(x, y, pointerType) {
      this.pointerType = pointerType;
      this.pointerPoint.x = x;
      this.pointerPoint.y = y;
      this.pointer = pointerType === 'touch' ? null : this.pointerPoint;
    }

    markerRadius(pointerType = this.pointerType) {
      const touch = pointerType ? pointerType === 'touch' : this.coarsePointer.matches;
      const pulse = this.reducedMotion.matches ? 0 : 1 + Math.sin(this.clock * 5);
      return (touch ? 22 : 18) + pulse;
    }

    hitTestHotspot(state, x, y, pointerType) {
      return this.nearestHotspot(state, x, y, this.markerRadius(pointerType) + 6);
    }

    listHotspots(state) {
      return logic.listHotspots(state).map(spot => ({ ...spot, available: hotspotAvailable(state, spot.id) }));
    }

    nearestHotspot(state, x, y, radius) {
      if (state.phase !== 'playing' || state.finale) return null;
      let closest = radius ** 2;
      let hit = null;
      for (const id of hotspotIds) {
        if (!hotspotAvailable(state, id)) continue;
        const markerX = this.originX + this.propX(id) * this.scale;
        const markerY = this.originY + (propY[id] - markerOffset[id]) * this.scale;
        if (markerX < 0 || markerX > this.width || markerY < this.stageTop || markerY > this.stageBottom) continue;
        const dx = x - markerX;
        const dy = y - markerY;
        const distance = dx * dx + dy * dy;
        if (distance <= closest) {
          closest = distance;
          hit = id;
        }
      }
      return hit;
    }

    prop(id, x, y, ctx = this.ctx, height = propHeight[id], centerY = false, highlight = false) {
      const img = layers.props[id];
      if (!img) return;
      const w = height * img.width / img.height;
      if (highlight) {
        ctx.save();
        ctx.shadowBlur = (highlight === 'hover' ? 11 : 5) * this.dpr;
        ctx.shadowColor = '#ffdf97';
      }
      ctx.drawImage(img, x - w / 2, y - height * (centerY ? .5 : 1), w, height);
      if (highlight) ctx.restore();
    }

    drawProps(state, lo, hi) {
      const p = state.pranks;
      const world = state.world;
      const lifting = this.tima.name === 'pick_up' && this.tima.sampleTime < pickupContact;
      const placing = this.tima.name === 'place' && this.tima.sampleTime < placeContact;
      for (const id of hotspotIds) {
        const x = this.propX(id);
        if (x < lo || x > hi) continue;
        const liftingHere = lifting && this.playerActionTarget === id;
        const placingHere = placing && this.playerActionTarget === id;
        let sprite;
        switch (id) {
          case 'superglue': if (!world.superglueTaken || liftingHere) sprite = id; break;
          case 'broom_dustpan':
            if (!world.broomTaken || liftingHere) {
              const highlight = state.phase === 'playing' && !state.finale &&
                hotspotAvailable(state, id) && (this.hovered === id ? 'hover' : true);
              this.drawRestingBroom(x, propY[id], highlight);
            }
            break;
          case 'trash_bag':
            if (state.finale?.stage === 'pickup') {
              if (this.zhora.name !== 'pick_up' || !this.bagInHand(state)) {
                const floor = floorY(.42);
                this.ctx.drawImage(this.shadow, finaleBagX - 26, floor - 5, 52, 12);
                this.prop(id, finaleBagX, floor);
              }
            } else if (liftingHere || (world.landingBagAvailable &&
                (this.zhora.name !== 'drop_bag' || !this.bagInHand(state)))) sprite = id;
            break;
          case 'seed_husks': if (world.landingHusksAvailable || liftingHere) sprite = 'husks_pile'; break;
          case 'slippers':
            if (this.zhora.name === 'put_on_slippers' && this.slippersInHand()) break;
            if (p.trash_in_slippers.status === 'armed' && !placingHere) sprite = 'slippers_trash';
            else if (!state.neighbour.wearingSlippers || hotspotAvailable(state, id) || placingHere) sprite = id;
            break;
          case 'hallway_floor': if (p.banana_on_floor.status === 'armed' && !placingHere) sprite = 'banana_peel'; break;
          case 'sugar_bowl':
            if (this.zhora.name !== 'handle_sugar' || !this.sugarInHand()) {
              sprite = p.husks_in_sugar.status === 'armed' && (!placingHere || this.tima.sampleTime >= .25)
                ? 'sugar_bowl_husks' : id;
            }
            break;
          case 'tv_remote':
            if (this.zhora.name !== 'sit_tv' && this.zhora.name !== 'glue_on_remote') {
              sprite = p.glue_on_remote.status === 'armed' && !placingHere ? 'tv_remote_glue' : id;
            }
            break;
          case 'wardrobe':
            if (state.player.hiddenIn === id && this.actionTimer <= .05) this.prop('wardrobe_eyes', x, H * .686);
            break;
          case 'curtain':
            if (state.player.hiddenIn === id && this.actionTimer <= .05) this.prop('curtain_feet', x, H * .821);
            break;
        }
        if (sprite) this.prop(sprite, x, propY[id],
          this.ctx, propHeight[sprite], false, state.phase === 'playing' && !state.finale &&
          hotspotAvailable(state, id) && (this.hovered === id ? 'hover' : true));
        else if (hotspotAvailable(state, id) && ['curtain', 'kitchen_bin', 'wardrobe', 'hallway_floor'].includes(id)) {
          const y = propY[id] - markerOffset[id];
          this.ctx.drawImage(this.lampGlow, x - 31, y - 32, 62, 64);
        }
      }
      if (this.tima.name === 'sweep') {
        const p = state.player;
        const facing = this.sweepFacing(p);
        const { broomX, panX, panY, panLift, huskTravel } = root.Puppet.broomPose(p.x, floorY(p.depth), facing,
          this.tima.sampleTime, 1, this.sweepFloor);
        this.ctx.drawImage(this.shadow, broomX - 21, panY - 6, 42, 9);
        if (!panLift) {
          this.prop(this.tima.sampleTime >= scoopStart ? 'husks_dustpan' : 'dustpan', panX, panY);
        }
        if (huskTravel < 1) {
          const origin = this.propX('seed_husks');
          const kick = Math.sin(huskTravel * Math.PI);
          const x = origin + (panX - origin) * huskTravel;
          this.prop('husks_pile', x, panY - 8 * kick, this.ctx, 13 * (1 - .42 * huskTravel));
          const bits = layers.fx.seed_husk_bits;
          if (bits && kick > .3) {
            for (let i = 0; i < 3; i++) {
              this.ctx.drawImage(bits, ...debris.seed_husk_bits[i],
                x + facing * (6 + 8 * i * kick), panY - (8 + 7 * i) * kick, 8, 9);
            }
          }
        }
      }
      if (HOTSPOTS.chute.x >= lo && HOTSPOTS.chute.x <= hi) {
        if (state.finale?.stage === 'toss') this.drawChuteHatch(this.zhora.sampleTime, 1.23);
        else if (this.tima.name === 'inspect_chute') this.drawChuteHatch(this.tima.sampleTime, .94);
      }
      const seedX = ZONES[4].artX + W * .265;
      if (seedX >= lo && seedX <= hi) this.prop('seed_bowl', seedX, H * .659);
      const n = state.neighbour;
      const grab = this.grabBagStep;
      if (!state.finale && !this.bagInHand(state) && ['walk_to_hallway_bag', 'grab_bag'].includes(n.stepId) &&
          grab.x >= lo && grab.x <= hi) {
        this.prop('trash_bag', grab.x - 42, floorY(grab.depth));
      }
    }

    drawRestingBroom(x, y, highlight) {
      const ctx = this.ctx;
      const height = propHeight.broom;
      const tipX = x + height * Math.sin(broomRestTilt);
      const tipY = y + broomRestBase - height * Math.cos(broomRestTilt);
      ctx.save();
      ctx.globalAlpha *= .64;
      ctx.drawImage(this.shadow, tipX - 5, tipY - 6, 18, 26);
      ctx.drawImage(this.shadow, x - 33, y - 5, 54, 14);
      ctx.drawImage(this.shadow, x - 22, y - 2, 26, 7);
      ctx.drawImage(this.shadow, x + 15, y - 3, 31, 12);
      ctx.restore();
      ctx.save();
      ctx.translate(x, y + broomRestBase);
      ctx.rotate(broomRestTilt);
      this.prop('broom', 0, 0, ctx, height, false, highlight);
      ctx.restore();
      this.prop('dustpan', x + 30, y + 3);
    }

    drawChuteHatch(time, closeTime) {
      const open = smooth((time - .16) / .22) * smooth((closeTime - time) / .22);
      const image = this.rooms.landing;
      if (!open || !image) return;
      const { ctx } = this;
      const bounds = chuteHatch;
      const x = ZONES[1].artX + bounds.x * W;
      const y = bounds.y * H;
      const width = bounds.width * W;
      const height = bounds.height * H;
      const cover = height * (1 - .82 * open);
      const recess = ctx.createLinearGradient(x, y, x + width, y + height);
      recess.addColorStop(0, '#160f0b');
      recess.addColorStop(.58, '#31221b');
      recess.addColorStop(1, '#5b4535');
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y + cover * .6, width, height - cover * .6, [1, 1, 3, 3]);
      ctx.fillStyle = recess;
      ctx.fill();
      ctx.drawImage(image, bounds.x * image.width, bounds.y * image.height, bounds.width * image.width,
        bounds.height * image.height, x, y, width, cover);
      ctx.restore();
    }

    drawNeighbourAttachment(name, ctx, elapsed, sprite) {
      this.drawDoorGrip(this.frames.zhora, name, ctx, sprite);
      const { name: pose, sampleTime: time } = this.zhora;
      if (name === 'near_foot' && pose === 'trash_in_slippers') this.prop('trash_bag_torn', 85, 25, ctx, 127, true);
      if (name === 'far_hand' && pose === 'sit_tv') {
        this.heldProp(this.zhora, name, ctx, sprite, 'seed_cone', 97, handAnchors.seed_cone, -.12);
      }
      if (name === 'near_hand' && this.bagInHand(this.state)) {
        const scale = this.frames.zhora.scale;
        const swing = root.Puppet.clips[pose].gait ? Math.sin(this.zhora.samplePhase * 2 * Math.PI - 1) * .16 : 0;
        this.heldProp(this.zhora, name, ctx, sprite, 'trash_bag', propHeight.trash_bag / scale,
          handAnchors.trash_bag, swing);
      }
      if (name !== 'near_hand') return;
      if (pose === 'sit_tv' || pose === 'glue_on_remote') {
        const id = pose === 'sit_tv' ? 'tv_remote' : 'tv_remote_glue';
        this.heldProp(this.zhora, name, ctx, sprite, id, 66, handAnchors[id], -.9, false);
      } else if (pose === 'drink_tea' || pose === 'husks_in_sugar') {
        this.heldProp(this.zhora, name, ctx, sprite, 'tea_glass', 82, handAnchors.tea_glass, 0, true, () => {
          const steam = elapsed % 1.06 / 1.06;
          this.effect('steam_puff', -37, -70 - steam * 24, steam, .65, ctx, 57);
        });
      } else if (pose === 'put_on_slippers' && this.slippersInHand()) {
        this.heldProp(this.zhora, name, ctx, sprite, 'slippers', 69, handAnchors.slippers, .32);
      } else if (pose === 'handle_sugar' && this.sugarInHand()) {
        this.heldProp(this.zhora, name, ctx, sprite, 'sugar_bowl', 73, handAnchors.sugar_bowl, -.10);
      }
    }

    slippersInHand() { return this.zhora.sampleTime >= .48 && this.zhora.sampleTime < 1.16; }
    sugarInHand() { return this.zhora.sampleTime >= .42 && this.zhora.sampleTime < .88; }

    bagInHand(state) {
      const { name, sampleTime } = this.zhora;
      if (name === 'toss') return sampleTime < tossRelease;
      if (name === 'pick_up') {
        if (state.finale?.stage === 'pickup') return sampleTime >= pickupContact;
        if (state.neighbour.stepId === 'grab_bag') return sampleTime >= grabBagContact;
      }
      if (name === 'drop_bag') return sampleTime < dropBagContact;
      return state.neighbour.carryingBag;
    }

    heldProp(actor, name, ctx, hand, id, height, anchor, tilt, upright = true, effect) {
      const image = layers.props[id];
      if (!image) return;
      const width = height * image.width / image.height;
      ctx.save();
      const grip = root.Puppet.gripPoint(hand, this.itemGrip);
      ctx.translate(grip[0], grip[1]);
      const angle = actor.rearReach && name === 'near_hand' ? 0 : actor.transforms[actor.skeleton.byName[name].index].angle;
      ctx.rotate(tilt - (upright ? angle : 0));
      ctx.drawImage(image, -width * anchor[0], -height * anchor[1], width, height);
      if (effect) effect();
      ctx.restore();
      actor.gripFront(ctx, this.actors[actor === this.tima ? 'tima' : 'zhora'], hand,
        actor.skeleton.byName[name].part.shade);
    }

    drawPlayerAttachment(name, ctx, _elapsed, hand) {
      this.drawDoorGrip(this.frames.tima, name, ctx, hand);
      const time = this.tima.sampleTime;
      const id = this.playerItem;
      if (name !== 'near_hand' || !id) return;
      const scale = this.frames.tima.scale;
      if (this.tima.name === 'sweep') {
        if (this.frames.tima.panLift) {
          this.heldProp(this.tima, name, ctx, hand, 'husks_dustpan', 26 / scale, handAnchors.husks_dustpan, -.22);
        }
        return;
      }
      const pickup = this.tima.name === 'pick_up';
      if (pickup && time < pickupContact && this.playerActionTarget !== 'seed_husks' ||
          this.tima.name === 'place' && time >= placeContact) return;
      const swing = id === 'trash_bag' && root.Puppet.clips[this.tima.name].gait
        ? Math.sin(this.tima.samplePhase * 2 * Math.PI - 1) * .14 : 0;
      let tilt = id === 'broom' ? broomRestTilt * (1 - smooth((time - pickupContact) / .2)) : swing;
      if (this.tima.name === 'place') {
        if (this.playerActionTarget === 'tv_remote') tilt = 1.96 * smooth(time / .25);
        if (this.playerActionTarget === 'sugar_bowl') tilt = 1.08 * smooth(time / .23);
        if (this.playerActionTarget === 'slippers') tilt = .54 * smooth(time / .27);
      }
      this.heldProp(this.tima, name, ctx, hand, id, propHeight[id] / scale, handAnchors[id], tilt);
    }

    actionReach(actor, puppet, id) {
      const time = puppet.sampleTime;
      if (puppet.name === 'toss' || puppet.name === 'inspect_chute') {
        const inspection = id === 'tima';
        const weight = smooth((time - .10) / .22) * smooth((.94 - time) / .32);
        return this.setActionReach(id, HOTSPOTS.chute.x - actor.facing * (inspection && !this.playerItem ? 2 : 8),
          chuteGripY, weight, 0, -1);
      }
      if (id === 'zhora' && puppet.name === 'boil_kettle') {
        return this.setActionReach(id, kettleHandle.x, kettleHandle.y,
          smooth((time - .08) / .26) * smooth((1.24 - time) / .28), 0);
      }
      if (id === 'zhora' && puppet.name === 'handle_sugar') {
        const lift = smooth((time - .42) / .19) * smooth((.88 - time) / .16);
        return this.setActionReach(id, this.propX('sugar_bowl') - lift * 18,
          propY.sugar_bowl - propHeight.sugar_bowl * .79 + 4 * lift,
          smooth(time / .27) * smooth((1.12 - time) / .13), 0);
      }
      const finalePickup = this.state.finale?.stage === 'pickup';
      if (id === 'zhora' && puppet.name === 'pick_up' && (actor.stepId === 'grab_bag' || finalePickup)) {
        const lift = smooth((time - (finalePickup ? pickupContact : grabBagContact)) / .22);
        const x = finalePickup ? finaleBagX : this.grabBagStep.x - 42;
        const depth = finalePickup ? .42 : this.grabBagStep.depth;
        return this.setActionReach(id, x - lift * 12,
          floorY(depth) - propHeight.trash_bag * .77 - lift * 42,
          smooth(time / .22), 0);
      }
      if (id === 'zhora' && puppet.name === 'put_on_slippers') {
        const lift = smooth((time - .47) / .28) * smooth((1.2 - time) / .24);
        return this.setActionReach(id, this.propX('slippers') - 12 * lift,
          propY.slippers - propHeight.slippers * .65 - 19 * lift,
          smooth((time - .31) / .18) * smooth((1.28 - time) / .18), 0);
      }
      if (id === 'zhora' && puppet.name === 'drop_bag' && this.bagInHand(this.state)) {
        return this.setActionReach(id, this.propX('trash_bag'), propY.trash_bag - propHeight.trash_bag * .77,
          smooth((time - .07) / .50), 4);
      }
      const target = this.playerActionTarget;
      const item = this.playerItem;
      if (id !== 'tima' || !target || !item || puppet.name === 'sweep') return null;
      const pickup = puppet.name === 'pick_up';
      const contact = pickup ? pickupContact : placeContact;
      const weight = puppet.skeleton === puppet.back && this.playerActionTarget && wallActions.has(target)
        ? smooth((time - .12) / .12) * smooth((contact + .18 - time) / .18)
        : smooth((time - contact + .15) / .13) * smooth((contact + .14 - time) / .12);
      const sprite = layers.props[item];
      const height = propHeight[item];
      const anchor = handAnchors[item];
      const width = height * sprite.width / sprite.height;
      if (pickup && target === 'broom_dustpan') {
        const toGrip = height * (1 - anchor[1]);
        return this.setActionReach(id, this.propX(target) + Math.sin(broomRestTilt) * toGrip,
          propY[target] + broomRestBase - Math.cos(broomRestTilt) * toGrip, weight, 0);
      }
      if (pickup && target === 'kitchen_bin') {
        return this.setActionReach(id, this.propX(target), H * .657, weight, 0);
      }
      const x = this.propX(target) + (anchor[0] - .5) * width * actor.facing;
      const y = pickup && target !== 'seed_husks' && target !== 'kitchen_bin'
        ? propY[target] - height * (1 - anchor[1])
        : target === 'sugar_bowl' ? propY[target] - 34 :
          target === 'tv_remote' ? propY[target] - 19 :
            target === 'slippers' ? propY[target] - height * .65 : propY[target] - 12;
      return this.setActionReach(id, x, y, weight, target === 'hallway_floor' || target === 'slippers' ? 7 : 0);
    }

    setActionReach(id, x, y, weight, lean, bend) {
      const reach = this.actionReaches[id];
      reach.x = x;
      reach.y = y;
      reach.weight = weight;
      reach.lean = lean;
      reach.bend = bend;
      reach.side = 'near';
      return reach;
    }

    setFrameActor(frame, actor, refresh = false) {
      if (frame.actor === actor && !refresh) return;
      frame.actor = actor;
      frame.prepared = false;
      frame.visible = !actor.hiddenIn || frame.puppet.name === 'hide_enter';
      const motion = frame.motionActor === actor ? frame.motion : null;
      frame.depth = motion?.depth ?? this.actorDepth(actor);
      frame.ground = floorY(frame.depth);
      frame.scale = motion?.scale ?? this.actorScale(frame.depth);
    }

    prepareActor(frame, state) {
      if (frame.prepared) return;
      const { actor, puppet, id } = frame;
      const p = id === 'tima';
      const y = frame.ground;
      const pose = puppet.name;
      const time = puppet.time;
      // Seat registration is independent from the walk lane and feet baseline.
      const seated = pose === 'sit_tv' || pose === 'glue_on_remote';
      const rear = puppet.skeleton !== puppet.profile;
      const replacement = rear ? null : root.Puppet.bodyPose(puppet);
      const seat = replacement?.layers.find(layer => layer.art.seat);
      const seatY = H * .700;
      const seatBaseline = seat ? seatY + (seat.art.origin[1] - seat.art.seat[1]) * frame.scale : y;
      const stoveStep = pose === 'boil_kettle' ? 13 * smooth(time / .23) * smooth((1.36 - time) / .21) : 0;
      const tableStep = rear && p && this.playerActionTarget === 'sugar_bowl'
        ? 19 * smooth(time / .25) * smooth((.60 - time) / .15) : 0;
      const baseline = y + (seat ? (seatBaseline - y) * seat.weight : 0) - stoveStep - tableStep;
      let head = null;
      let hand = null;
      if (p) {
        head = playerHeads[pose] || (state.neighbour.noticeTimer > 0 ? 'head_scared' : null);
        if (this.playerItem) hand = 'hand_grip';
        else if (pose === 'cheer' || pose === 'sneak') hand = 'hand_fist';
        else if (pose === 'pick_up' || pose === 'place') hand = 'hand_pinch';
      } else {
        if (pose === 'startle') head = 'head_shock';
        else if (pose === 'notice' || pose === 'glue_on_remote') head = time < .48 ? 'head_shock' : 'head_angry';
        else if (pose === 'sit_tv') head = time % 1.8 < 1.43 ? 'head_chew' : null;
        else if (pose === 'scold' || pose === 'trash_in_slippers') head = 'head_shout';
        else if (pose === 'slip' || pose === 'banana_recover') head = 'head_pain';
        else if (pose === 'husks_in_sugar') head = 'head_disgust';
        else if (pose === 'finale' || pose === 'toss') head = 'head_sheepish';
        if (pose === 'scold') hand = 'hand_pinch';
        else if (this.bagInHand(state) || seated || pose === 'drink_tea' ||
            pose === 'husks_in_sugar' ||
            pose === 'put_on_slippers' && this.slippersInHand() ||
            pose === 'boil_kettle' || pose === 'handle_sugar') hand = 'hand_grip';
      }
      if (!head && time % 3.7 > 3.55) head = 'head_blink';
      frame.baseline = baseline;
      frame.head = head;
      frame.nearHand = hand;
      frame.farHand = seated ? 'hand_grip' : null;
      const atChute = pose === 'toss' || pose === 'inspect_chute';
      const floorTarget = p && ['pick_up', 'place'].includes(pose) &&
        ['trash_bag', 'hallway_floor', 'slippers'].includes(this.playerActionTarget);
      let facing = actor.facing;
      let x = actor.x - (atChute ? facing * (p ? 58 : 84) * smooth(puppet.turnProgress) : 0);
      if (floorTarget) {
        const targetX = this.propX(this.playerActionTarget);
        facing = Math.sign(targetX - actor.x) || facing;
        const distance = Math.max(22, Math.min(42, Math.abs(targetX - actor.x)));
        x += (targetX - facing * distance - x) * smooth(time / .18) * smooth((this.actionTimer + .02) / .12);
      } else if (pose === 'drop_bag') {
        x += facing * 34 * smooth(time / .39) * smooth((1.2 - time) / .32);
      } else if (pose === 'sweep') {
        facing = this.sweepFacing(actor);
        x += facing * 46 * smooth((time - .87) / .21) * smooth((1.43 - time) / .15);
      } else if (pose === 'boil_kettle') {
        facing = -1;
        x += 62 * smooth(time / .24) * smooth((1.36 - time) / .18);
      } else if (pose === 'handle_sugar') {
        x -= 52 * smooth(time / .20) * smooth((1.14 - time) / .17);
      } else if (pose === 'put_on_slippers') {
        x -= 31 * smooth(time / .31) * smooth((1.6 - time) / .22);
      } else if (rear && p && this.playerItem && this.playerActionTarget && !atChute) {
        x = this.propX(this.playerActionTarget) - 51 * smooth(puppet.turnProgress);
      }
      frame.layout = puppet.layout(x, baseline, frame.scale, facing, head, hand, frame.farHand,
        null, replacement, atChute);
      frame.seat = puppet.replacements.find(layer => layer.art.seat);
      frame.prepared = true;
      frame.reachApplied = false;
    }

    drawActor(frame) {
      const { actor, puppet, id } = frame;
      if (!this.actors || !frame.visible) return;
      this.prepareActor(frame, this.state);
      const ctx = this.ctx;
      const p = id === 'tima';
      const doorReach = this.reach[id];
      const reach = doorReach || this.actionReach(actor, puppet, id);
      const sweeping = p && puppet.name === 'sweep' && !doorReach;
      if (reach && !frame.reachApplied) {
        puppet.applyReach(reach);
        frame.reachApplied = true;
      }
      let hand = frame.nearHand;
      let farHand = frame.farHand;
      if (sweeping) {
        const holdingBroom = this.reachBroom(frame);
        hand = 'hand_grip';
        if (holdingBroom) farHand = 'hand_grip';
      }
      if (reach?.gripped || reach?.weight > .3 && reach !== doorReach && puppet.name !== 'toss') {
        if (reach.side === 'far') farHand = 'hand_grip';
        else hand = 'hand_grip';
      }
      const fading = p && actor.hiddenIn && puppet.name === 'hide_enter';
      if (fading) ctx.globalAlpha = Math.min(1, this.actionTimer / .17);
      ctx.drawImage(this.shadow, frame.layout.supportX - (p ? 35 : 51), frame.baseline - 8, p ? 70 : 102, 18);
      if (frame.seat) {
        const { art, x, y, weight, heightScale, shear } = frame.seat;
        const { tx, ty, sx, sy } = frame.layout;
        ctx.save();
        ctx.globalAlpha *= weight * .74;
        ctx.drawImage(this.shadow, tx + (x + art.seat[0] + shear * art.seat[1]) * sx - 34,
          ty + (y + art.seat[1] * heightScale) * sy - 9, 83, 17);
        ctx.restore();
      }
      if (doorReach?.gripped) frame.gripTransform = ctx.getTransform();
      puppet.drawLayout(ctx, this.actors[id], frame.head, hand, farHand, p ? this.attachPlayer : this.attachNeighbour);
      if (frame.seat) this.drawSofaArms();
      if (sweeping) this.drawBroom(frame);
      if (puppet.name === 'boil_kettle' && reach?.weight >= .93) this.drawKettleGrip(frame);
      if (fading) ctx.globalAlpha = 1;
    }

    drawDoorGrip(frame, name, ctx, hand) {
      const reach = this.reach[frame.id];
      if (!reach?.gripped || name !== reach.side + '_hand') return;
      ctx.save();
      ctx.setTransform(frame.gripTransform);
      ctx.beginPath();
      ctx.roundRect(reach.x - 6, reach.y - 3, 8, 6, 2);
      ctx.clip();
      this.drawDoorLever(reach.seam, leafRegistration(reach.seam, reach.amount, this.leafPosition));
      ctx.restore();
      frame.puppet.gripFront(ctx, this.actors[frame.id], hand, frame.puppet.skeleton.byName[name].part.shade);
    }

    drawSofaArms() {
      const image = this.rooms.living_room;
      if (!image) return;
      const { ctx } = this;
      const x = ZONES[4].artX;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x + W * .303, H * .586, W * .040, H * .204, [18, 16, 5, 5]);
      ctx.roundRect(x + W * .635, H * .579, W * .042, H * .207, [16, 18, 5, 5]);
      ctx.clip();
      ctx.drawImage(image, x, 0, W, H);
      ctx.restore();
    }

    sweepFacing(actor) { return Math.sign(this.propX('seed_husks') - actor.x) || actor.facing; }

    reachBroom(frame) {
      const { actor, puppet, ground } = frame;
      const facing = this.sweepFacing(actor);
      const { nearX, nearY, farX, farY, panX, panY, panLift } = root.Puppet.broomPose(actor.x, ground, facing,
        puppet.sampleTime, 1, frame);
      if (puppet.sampleTime >= scoopStart) {
        const lift = panLift ? smooth((puppet.sampleTime - 1.08) / .27) : 0;
        puppet.applyReach(this.setActionReach('tima', panX - facing * 49 * lift,
          panY - 14 - lift * 70, 1, 0));
        return false;
      }
      const near = this.setActionReach('tima', nearX, nearY, 1, 0);
      const far = this.sweepFarReach;
      far.x = farX;
      far.y = farY;
      puppet.applyReach(near, far);
      return true;
    }

    drawBroom(frame) {
      const ctx = this.ctx;
      ctx.save();
      ctx.translate(frame.broomX, frame.broomY);
      ctx.rotate(-frame.broomTilt);
      this.prop('broom', 0, 0, ctx, frame.broomHeight);
      ctx.restore();
      if (frame.puppet.sampleTime < scoopStart) {
        for (const side of ['near', 'far']) frame.puppet.drawGripFront(ctx, this.actors.tima, side);
      }
    }

    drawKettleGrip(frame) {
      // The kettle stays on the stove. Composite its baked handle between the
      // hand layers at the registered grip while Zhora steadies it.
      const image = this.rooms.kitchen;
      if (!image) return;
      const { x, y } = kettleHandle;
      const { ctx } = this;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x - 7, y - 3, 14, 5, 2);
      ctx.clip();
      const zone = ZONES[3];
      ctx.drawImage(image, zone.artX, 0, W, H);
      ctx.restore();
      frame.puppet.drawGripFront(ctx, this.actors.zhora, 'near');
    }

    effect(id, x, y, progress, alpha = 1, ctx = this.ctx, height = fxInfo[id][1]) {
      const img = layers.fx[id];
      if (!img) return;
      const frames = fxInfo[id][0];
      const sw = img.width / frames;
      const frame = Math.min(frames - 1, Math.floor(progress * frames));
      const width = height * sw / img.height;
      const opacity = ctx.globalAlpha;
      ctx.globalAlpha = opacity * alpha;
      ctx.drawImage(img, frame * sw, 0, sw, img.height, x - width / 2, y - height / 2, width, height);
      ctx.globalAlpha = opacity;
    }

    drawEffects(state, lo, hi) {
      const n = state.neighbour;
      const p = state.player;
      if (state.finale?.stage === 'toss' && n.x > lo - 110 && n.x < hi + 110) this.drawTossedBag(n);
      for (const e of this.effects) {
        if (e.age < 0 || e.x < lo - 100 || e.x > hi + 100) continue;
        const t = e.age;
        const x = e.x + e.vx * t;
        const y = e.y + e.vy * t + e.gravity * t * t / 2;
        const progress = t / e.life;
        const alpha = Math.min(1, (1 - progress) * 3);
        if (e.piece) {
          const image = layers.fx[e.id];
          if (!image) continue;
          const [sx, sy, width, height] = e.piece;
          const size = e.id === 'rubbish_bits' ? .27 : .39;
          const ctx = this.ctx;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(x, y);
          ctx.rotate(e.spin * t);
          ctx.drawImage(image, sx, sy, width, height, -width * size / 2, -height * size / 2, width * size, height * size);
          ctx.restore();
        } else this.effect(e.id, x, y, progress, alpha);
      }
      if (state.world.kettleBoiling && kettleX > lo && kettleX < hi) {
        const t = (this.clock % 1.2) / 1.2;
        this.effect('steam_puff', kettleX + t * 12, H * .448 - t * 43, t, .82);
      }
      if (n.x > lo - 60 && n.x < hi + 60) {
        if (n.noticeTimer > 0) this.effect('exclaim', n.x, floorY(n.depth) - 250, 0);
        if (n.mode === 'angry' || (n.mode === 'scold' && this.zhora.name !== 'startle')) {
          this.effect('anger_steam', n.x - n.facing * 12, floorY(n.depth) - 204, (this.clock * 1.6) % 1, .94);
        }
      }
      if (n.noticeTimer > 0 && p.x > lo && p.x < hi) {
        this.effect('sweat_drops', p.x - p.facing * 26, floorY(p.depth) - 192, this.clock * 2 % 1);
      }
    }

    drawTossedBag(actor) {
      if (this.zhora.sampleTime < tossRelease) return;
      const t = Math.max(0, this.zhora.time - tossRelease) / .42;
      if (t >= 1) return;
      const startX = HOTSPOTS.chute.x - actor.facing * 8;
      const startY = chuteGripY;
      const x = startX + (HOTSPOTS.chute.x - startX) * t;
      const y = startY + (propY.chute - 27 - startY) * t - 14 * Math.sin(Math.PI * t);
      const size = propHeight.trash_bag * (1 - .75 * smooth(t));
      const ctx = this.ctx;
      ctx.save();
      if (t > .58) {
        const hatch = chuteHatch;
        ctx.beginPath();
        ctx.roundRect(ZONES[1].artX + hatch.x * W, (hatch.y + .022) * H,
          hatch.width * W, (hatch.height - .022) * H, 3);
        ctx.clip();
      }
      ctx.globalAlpha = 1 - smooth((t - .66) / .34);
      ctx.translate(x, y);
      ctx.rotate(actor.facing * (-.15 + .9 * t));
      this.prop('trash_bag', 0, (1 - handAnchors.trash_bag[1]) * size, ctx, size);
      ctx.restore();
    }

    updateHover(state) {
      const pointer = this.pointer;
      this.hovered = pointer && this.hitTestHotspot(state, pointer.x, pointer.y, this.pointerType);
      this.nearby = pointer && this.nearestHotspot(state, pointer.x, pointer.y, 60);
      this.canvas.style.cursor = this.hovered ? 'pointer' : '';
    }

    drawMarkers(state) {
      const ctx = this.ctx;
      const radius = this.markerRadius();
      for (const id of hotspotIds) {
        if (!hotspotAvailable(state, id)) continue;
        if (HOTSPOTS[id].kind === 'prop' && this.actionTimer > 0 && this.playerActionTarget === id) continue;
        const { x, y } = this.markerPosition(id);
        if (x < 0 || x > this.width || y < this.stageTop || y > this.stageBottom) continue;
        const pending = state.player.pendingInteract === id;
        const hover = this.hovered === id;
        const near = this.nearby === id;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fillStyle = hover ? 'rgba(50,30,19,.65)' : 'rgba(42,26,23,.42)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(52,28,19,.84)';
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.strokeStyle = hover || near ? '#fff1c4' : pending ? '#addec4' : '#f4d087';
        ctx.lineWidth = hover || near ? 3 : 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x, y - 6);
        ctx.lineTo(x + 6, y);
        ctx.lineTo(x, y + 6);
        ctx.lineTo(x - 6, y);
        ctx.closePath();
        ctx.fillStyle = ctx.strokeStyle;
        ctx.fill();
      }
      if (this.hovered && (HOTSPOTS[this.hovered].kind !== 'prop' || !this.actionTimer || this.playerActionTarget !== this.hovered)) {
        const id = this.hovered;
        const hotspot = HOTSPOTS[id];
        const copy = root.I18N.hotspotActions;
        const action = id === 'seed_husks' ? 'sweep' : id === 'kitchen_bin' ? 'peel' :
          hotspot.kind === 'hide' ? (state.player.hiddenIn === id ? 'unhide' : 'hide') : hotspot.kind;
        const label = root.I18N.hotspots[id] + ' — ' + copy[action];
        const { x, y } = this.markerPosition(id);
        ctx.font = '600 14px system-ui, sans-serif';
        const width = Math.min(this.width - 12, ctx.measureText(label).width + 20);
        const actorX = this.originX + state.player.x * this.scale;
        const rightSide = x + 32;
        const leftSide = x - 32 - width;
        const useLeft = leftSide >= 6 && (rightSide + width > this.width - 6 || actorX > x);
        const left = Math.max(6, Math.min(this.width - width - 6, useLeft ? leftSide : rightSide));
        const top = Math.max(this.stageTop, Math.min(this.stageBottom - 30, y - 15));
        ctx.beginPath();
        ctx.roundRect(left, top, width, 30, 8);
        ctx.fillStyle = '#332122';
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#d8ac74';
        ctx.stroke();
        ctx.fillStyle = '#fff0ce';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, left + 10, top + 15, width - 20);
      }
    }

    drawFrame() {
      const ctx = this.ctx;
      const ui = this.frameArt;
      const w = this.width;
      const h = this.height;
      const curtainHeight = h * 1.03;
      const curtainWidth = this.curtainWidth;
      if (ui.curtain_left) {
        ctx.drawImage(ui.curtain_left, -curtainWidth * .34, 0, curtainWidth, curtainHeight);
        ctx.save();
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(ui.curtain_left, -curtainWidth * .34, 0, curtainWidth, curtainHeight);
        ctx.restore();
      }
      if (ui.curtain_top) ctx.drawImage(ui.curtain_top, 0, -7, w, this.valanceHeight);
      if (ui.spotlight) {
        const spot = this.portrait ? 22 : 29;
        ctx.drawImage(ui.spotlight, w * .15, 5, spot, spot * 1.36);
        ctx.save();
        ctx.translate(w * .85, 5);
        ctx.scale(-1, 1);
        ctx.drawImage(ui.spotlight, 0, 0, spot, spot * 1.36);
        ctx.restore();
      }
      const lamp = this.reducedMotion.matches || this.clock % 2.6 < 2.25 ? ui.on_air_lamp_lit : ui.on_air_lamp;
      if (lamp) ctx.drawImage(lamp, w / 2 - 20, this.portrait ? 1 : 4, 40, 28);
      const active = this.audienceTimer > 0;
      const applause = active && this.audience === 'applause';
      const laughing = active && (this.audience === 'laugh' || this.audience === 'big_laugh' || applause);
      const height = this.crowdHeight;
      const crowd = ui.audience_row;
      const cheering = ui.audience_row_cheer;
      if (crowd) {
        const scale = height / 257 * .87;
        const count = Math.max(3, Math.floor(w / (scale * 162)));
        const people = crowd.width / crowdCell;
        const edge = crowdCell * scale / 2 + 6;
        const spacing = (w - 2 * edge) / (count - 1);
        const rail = ctx.createLinearGradient(0, this.stageBottom, 0, h);
        rail.addColorStop(0, '#5f3628');
        rail.addColorStop(.1, '#352122');
        rail.addColorStop(1, '#1b1117');
        ctx.fillStyle = rail;
        ctx.fillRect(0, this.stageBottom, w, h - this.stageBottom);
        ctx.fillStyle = '#966142';
        ctx.fillRect(0, this.stageBottom, w, 2);
        for (let i = 0; i < count; i++) {
          const index = i * 7 % people;
          const phase = this.clock * (laughing ? 12 : 2.1) + i * 1.71;
          const still = this.reducedMotion.matches;
          const raised = applause && (still || Math.sin(phase * .48) > -.25);
          const sprite = raised && cheering ? cheering : crowd;
          const width = crowdCell * scale;
          const arc = 4 * Math.sin(Math.PI * (i + .5) / count);
          const bob = still ? 0 : (laughing ? 4 : 1.6) * (.5 + .5 * Math.sin(phase));
          ctx.save();
          ctx.translate(edge + i * spacing, h - 3 - arc - bob);
          if (!still && laughing) ctx.rotate(Math.sin(phase) * .047);
          ctx.drawImage(sprite, index * crowdCell, 0, crowdCell, sprite.height,
            -width / 2, -sprite.height * scale, width, sprite.height * scale);
          ctx.restore();
        }
      }
      if (laughing) {
        const t = this.clock * 1.4 % 1;
        this.effect('laugh_burst', w * .23, h - height - 11, t, .9, ctx, 31);
        this.effect('laugh_burst', w * .79, h - height - 7, (t + .34) % 1, .9, ctx, 26);
      }
    }

    drawLeaf(seam, door) {
      const leaf = layers.doors[seam.type];
      if (!leaf) return;
      const amount = door.displayAmount ?? door.amount;
      const { hingeX, hingeY, dx, dy, height } = leafRegistration(seam, amount, this.leafPosition);
      const ctx = this.ctx;
      const heavy = seam.type !== 'interior';
      const edge = heavy ? 4 : 2.5;
      ctx.save();
      ctx.transform(-dx, -dy, 0, height, hingeX + dx, hingeY + dy);
      ctx.drawImage(leaf, 0, 0, 1, 1);
      const shade = ctx.createLinearGradient(0, 0, 1, 0);
      shade.addColorStop(0, 'rgba(38,23,22,' + (.07 + .39 * Math.max(0, amount)) + ')');
      shade.addColorStop(1, 'rgba(38,23,22,' + (.24 + .43 * Math.max(0, amount)) + ')');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, 1, 1);
      ctx.restore();

      this.doorMaterial(this.walls.sill, hingeX + dx, hingeY + dy, 0, height, edge, 0);
      this.drawDoorLever(seam, this.leafPosition, true);
      if (heavy) {
        const eyeX = hingeX + dx * .48;
        const eyeY = hingeY + dy * .48 + height * .30;
        const eye = ctx.createRadialGradient(eyeX - .65, eyeY - .65, .3, eyeX, eyeY, 2.25);
        eye.addColorStop(0, '#5a3d2c');
        eye.addColorStop(.62, '#38251e');
        eye.addColorStop(.73, '#d99b58');
        eye.addColorStop(1, '#775138');
        ctx.fillStyle = eye;
        ctx.beginPath();
        ctx.arc(eyeX, eyeY, 2.25, 0, 2 * Math.PI);
        ctx.fill();
      }
    }

    drawDoorLever(seam, { x, y, dx }, shadow = false) {
      const lever = layers.doors.lever;
      if (!lever) return;
      const size = seam.type === 'interior' ? 1 : 1.13;
      const width = size * (10 - dx * .075);
      const height = size * 11;
      if (shadow) this.ctx.drawImage(this.shadow, x - width * .95, y - 2, width * 1.55, height * .94);
      this.ctx.drawImage(lever, x - width * .82, y - height * .48, width, height);
    }

    doorPath(points) {
      const ctx = this.ctx;
      ctx.beginPath();
      ctx.moveTo(points[0], points[1]);
      for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
      ctx.closePath();
    }

    doorMaterial(image, x, y, acrossX, acrossY, downX, downY, source) {
      if (!image) return;
      const ctx = this.ctx;
      ctx.save();
      ctx.transform(acrossX, acrossY, downX, downY, x, y);
      if (source) ctx.drawImage(image, ...source, 0, 0, 1, 1);
      else ctx.drawImage(image, 0, 0, 1, 1);
      ctx.restore();
    }

    drawDoorWallFace(roomId, outside, corner, top, jamb, toe, base, left) {
      const ctx = this.ctx;
      const landing = roomId === 'landing';
      const face = landing ? this.walls.landing_face :
        roomId === 'player_flat' ? this.walls.flat_face : this.walls.paper_face;
      const direction = left ? 1 : -1;
      const span = Math.abs(corner - outside);
      const floor = H * .801;
      const contact = ctx.createLinearGradient(outside - direction * 21, 0, outside, 0);
      contact.addColorStop(0, 'rgba(58,36,26,0)');
      contact.addColorStop(1, 'rgba(58,36,26,.29)');
      ctx.fillStyle = contact;
      ctx.fillRect(Math.min(outside - direction * 21, outside), 0, 21, floor + 2);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(outside, 0);
      ctx.lineTo(corner, 0);
      ctx.lineTo(corner, top);
      ctx.lineTo(jamb, top + (left ? 8 : 0));
      ctx.lineTo(jamb, toe);
      ctx.lineTo(outside, floor + 2);
      ctx.bezierCurveTo(outside + direction * 2.1, floor * .77, outside - direction * 2.4, floor * .27, outside, 0);
      ctx.closePath();
      ctx.clip();
      if (face) {
        const width = Math.min(face.width, Math.ceil((span + 4) * 3.75));
        const sx = left ? 0 : face.width - width;
        ctx.drawImage(face, sx, 0, width, face.height, Math.min(outside, corner) - 2, 0, span + 4, wallHeight);
      }

      const shade = ctx.createLinearGradient(outside, 0, corner, 0);
      shade.addColorStop(0, left ? 'rgba(58,30,21,.15)' : 'rgba(58,30,21,.23)');
      shade.addColorStop(.17, left ? 'rgba(62,36,23,.03)' : 'rgba(62,36,23,.15)');
      shade.addColorStop(.81, left ? 'rgba(70,41,24,.14)' : 'rgba(62,36,23,.18)');
      shade.addColorStop(1, left ? 'rgba(63,33,17,.31)' : 'rgba(63,33,17,.34)');
      ctx.fillStyle = shade;
      ctx.fillRect(Math.min(outside, corner) - 4, 0, span + 8, wallHeight);
      const ceiling = ctx.createLinearGradient(0, 0, 0, 39);
      ceiling.addColorStop(0, 'rgba(56,34,27,.37)');
      ceiling.addColorStop(1, 'rgba(56,34,27,0)');
      ctx.fillStyle = ceiling;
      ctx.fillRect(Math.min(outside, corner) - 4, 0, span + 8, 39);
      ctx.restore();

      const room = layers.zones[roomId];
      if (!room) return;
      const x = left ? room.width - 79 : 3;
      const skirtingHeight = landing ? 16 : 13;
      this.doorMaterial(room, outside - direction * 2, floor - skirtingHeight, jamb - outside + direction * 5,
        base - floor - 2, 0, skirtingHeight + 1, [x, room.height * .801 - skirtingHeight * 2.21, 74, skirtingHeight * 2.21]);
    }

    drawDoorPassage(seam, door, left, right, top, base, span) {
      const ctx = this.ctx;
      const index = seam.index + (door.direction > 0 ? 1 : 0);
      const roomId = ZONES[index].id;
      const room = layers.zones[roomId];
      if (room) {
        const width = room.width * .115;
        const offset = door.direction > 0 ? 0 : room.width - width;
        const floor = .801;
        const backTop = top - 25;
        const backHeight = base - top + 35;
        const wallWidth = roomId === 'landing' && !offset ? room.width * .061 : width;
        ctx.drawImage(room, offset, 0, wallWidth, room.height * floor,
          left, backTop, span, backHeight * floor);
        ctx.drawImage(room, offset, room.height * floor, width, room.height * (1 - floor),
          left, backTop + backHeight * floor, span, backHeight * (1 - floor));
      }
      const dark = ctx.createLinearGradient(0, top, 0, base);
      dark.addColorStop(0, 'rgba(29,17,14,.84)');
      dark.addColorStop(.52, 'rgba(33,21,16,.63)');
      dark.addColorStop(.8, 'rgba(41,26,19,.45)');
      dark.addColorStop(1, 'rgba(41,26,19,.18)');
      ctx.fillStyle = dark;
      ctx.fillRect(left - 2, top - 2, span + 5, base - top + 5);

      const wood = this.walls.jamb;
      this.doorMaterial(wood, left, top + 1, 0, base - top, 12, -5);
      this.doorMaterial(wood, right - 8, top, 0, base - top, 9, 0);
      const innerShadow = ctx.createLinearGradient(left, 0, right, 0);
      innerShadow.addColorStop(0, 'rgba(35,19,14,.65)');
      innerShadow.addColorStop(.20, 'rgba(38,19,13,.18)');
      innerShadow.addColorStop(.75, 'rgba(38,19,13,.05)');
      innerShadow.addColorStop(1, 'rgba(35,19,14,.75)');
      ctx.fillStyle = innerShadow;
      ctx.fillRect(left, top, span + 1, base - top + 2);
      const amount = door.displayAmount ?? door.amount;
      const hingeShadow = right - 22 - (1 - Math.max(0, amount)) * span * .4;
      ctx.drawImage(this.shadow, hingeShadow, top - 55, (right - hingeShadow) * 2, base - top + 112);
      const leaf = leafRegistration(seam, amount, this.leafPosition);
      ctx.drawImage(this.shadow, leaf.hingeX + leaf.dx - 24, top + 3, 55, base - top + 23);
    }

    drawDoorway(seam, door, front = false) {
      const { hingeX: right, hingeY: topRight, dx, dy, height } = leafRegistration(seam, 0, this.leafPosition);
      const left = right + dx;
      const topLeft = topRight + dy;
      const baseLeft = topLeft + height + 1;
      const baseRight = topRight + height + 1;
      const trim = seam.type === 'interior' ? 9 : 11;
      const ctx = this.ctx;
      const casing = this.walls.casing;
      const span = right - left;
      const across = span + trim * 2;
      const floor = .801;

      if (front) {
        // Only the exposed molding across the head remains on the front cut.
        this.doorMaterial(casing, left - trim, topLeft - trim + 1, across, -dy, 0, trim + 3);
        return;
      }

      const gapLeft = seam.x - seam.width / 2;
      for (let i = 0; i < 2; i++) {
        const room = this.rooms[ZONES[seam.index + i].id];
        if (!room) continue;
        const sample = room.width * .06;
        ctx.drawImage(room, i ? 0 : room.width - sample, room.height * floor,
          sample, room.height * (1 - floor),
          gapLeft + i * seam.width / 2 - 1, H * floor, seam.width / 2 + 2, H * (1 - floor));
      }

      const wallLeft = left - trim - 16;
      const wallRight = right + trim + 18;
      const corner = right - 9;
      ctx.drawImage(this.shadow, wallLeft - 26, H * floor - 9, 55, 35);
      ctx.drawImage(this.shadow, wallRight - 23, H * floor - 9, 53, 35);
      ctx.drawImage(this.shadow, left - 33, baseRight - 15, span + 66, 59);

      this.drawDoorWallFace(ZONES[seam.index].id, wallLeft, corner + .5, topRight, left, baseLeft + 1, baseLeft, true);
      this.drawDoorWallFace(ZONES[seam.index + 1].id, wallRight, corner, topRight, right, baseRight + 2, baseRight, false);

      const aperture = [left - 2, topLeft - 1, right + 2, topRight - 1, right + 2, baseRight + 2, left - 2, baseLeft + 3];
      ctx.save();
      this.doorPath(aperture);
      ctx.clip();
      this.drawDoorPassage(seam, door, left - 1, right + 1, topRight - 1, baseLeft + 2, span + 2);
      this.drawLeaf(seam, door);
      ctx.restore();

      this.doorMaterial(this.walls.sill, left - trim + 1, baseLeft - 5, across - 2, -dy, -2, 13);
      this.doorMaterial(casing, left - trim, topLeft - 5, 0, height + 10, trim + 2, 0);
      this.doorMaterial(casing, right + trim, topRight - 5, 0, height + 10, -trim - 2, 0);
      ctx.save();
      ctx.transform(-dx, -dy, 0, 1, left, topLeft);
      const underHead = ctx.createLinearGradient(0, 0, 0, 21);
      underHead.addColorStop(0, 'rgba(47,24,13,.71)');
      underHead.addColorStop(1, 'rgba(47,24,13,0)');
      ctx.fillStyle = underHead;
      ctx.fillRect(0, 0, 1, 21);
      ctx.restore();
    }

    overlayOpacity(progress, index, behind) {
      const delta = this.frameSeconds / .15;
      progress[index] = Math.max(0, Math.min(1, progress[index] + (behind ? delta : -delta)));
      return 1 - .65 * smooth(progress[index]);
    }

    behindOverlay(frame, x, y, w, h) {
      return frame.onScreen && !frame.actor.hiddenIn &&
        frame.actor.x + 63 > x && frame.actor.x - 63 < x + w &&
        frame.ground >= y && frame.ground - (frame.id === 'tima' ? 221 : 245) < y + h;
    }

    markerBehindOverlay(state, x, y, w, h, margin) {
      if (state.phase !== 'playing' || state.finale) return false;
      for (const id of hotspotIds) {
        const markerX = this.propX(id);
        const markerY = propY[id] - markerOffset[id];
        if (markerX > x - margin && markerX < x + w + margin &&
            markerY > y - margin && markerY < y + h + margin &&
            hotspotAvailable(state, id)) return true;
      }
      return false;
    }

    render(state) {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.fillStyle = '#27242b';
      ctx.fillRect(0, 0, w, h);
      if (!this.ready) return;
      this.state = state;
      this.updateHover(state);
      const scale = this.scale;
      const lo = this.screenToWorldX(0);
      const hi = this.screenToWorldX(w);
      if (this.city) {
        const cityW = Math.max(w * 1.7, h * 2.34);
        const pan = this.camera / WORLD_WIDTH;
        ctx.drawImage(this.city, -(cityW - w) * pan, (h - cityW / 2.334) / 2, cityW, cityW / 2.334);
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, this.stageTop, w, this.stageBottom - this.stageTop);
      ctx.clip();
      ctx.translate(this.originX, this.originY);
      ctx.scale(scale, scale);
      for (const zone of ZONES) {
        if (zone.x1 < lo || zone.x0 > hi) continue;
        const image = this.rooms[zone.id];
        if (image) ctx.drawImage(image, zone.artX, 0, W, H);
        else {
          ctx.fillStyle = '#7d7165';
          ctx.fillRect(zone.artX, 0, W, H);
          ctx.fillStyle = '#a09178';
          ctx.fillRect(zone.artX, H * .8, W, H * .2);
        }
      }
      const endWall = this.walls?.end;
      if (endWall && lo < 20) ctx.drawImage(endWall, -PARTITION_WIDTH * .65, 0, PARTITION_WIDTH * .65 + 2, H);
      if (endWall && hi > WORLD_WIDTH - 20) ctx.drawImage(endWall, WORLD_WIDTH - 2, 0, PARTITION_WIDTH * .65 + 2, H);
      for (const seam of seams) {
        const i = seam.index;
        const door = this.doors[i];
        const visible = seam.x > lo - 75 && seam.x < hi + 175;
        this.doorVisible[i] = visible;
        if (!visible) continue;
        this.drawDoorway(seam, door);
      }
      this.drawProps(state, lo - 90, hi + 90);
      const tima = this.frames.tima;
      const zhora = this.frames.zhora;
      this.setFrameActor(tima, this.doorActors.tima || this.finalePlayer || this.caughtPose || state.player);
      this.setFrameActor(zhora, this.doorActors.zhora || this.bump?.neighbour || state.neighbour);
      tima.onScreen = tima.actor.x > lo - 190 && tima.actor.x < hi + 190;
      zhora.onScreen = zhora.actor.x > lo - 190 && zhora.actor.x < hi + 190;
      const back = tima.depth >= zhora.depth ? tima : zhora;
      const front = back === tima ? zhora : tima;
      if (back.onScreen) this.drawActor(back);
      if (front.onScreen) this.drawActor(front);
      const margin = (this.markerRadius() + 6) / scale;
      for (let i = 0; i < ZONES.length; i++) {
        const zone = ZONES[i];
        if (zone.x1 < lo - 45 || zone.x0 > hi + 45) {
          this.overlayOpacity(this.frontFade, i, false);
          continue;
        }
        const image = this.front[zone.id];
        if (!image) continue;
        const shift = Math.max(-8, Math.min(8, (zone.artX + W / 2 - this.camera) * .032));
        const [left, top, width, height] = foreground[zone.id][1];
        const x = zone.artX + left * W + shift;
        const y = top * H;
        const w = width * W;
        const h = height * H;
        const behind = this.behindOverlay(tima, x, y, w, h) || this.behindOverlay(zhora, x, y, w, h) ||
          this.markerBehindOverlay(state, x, y, w, h, margin);
        ctx.globalAlpha = this.overlayOpacity(this.frontFade, i, behind);
        ctx.drawImage(image, x, y, w, h);
        ctx.globalAlpha = 1;
      }
      for (const zone of ZONES) {
        if (zone.x1 < lo || zone.x0 > hi) continue;
        ctx.drawImage(this.lampGlow, zone.artX + W * .12, -48, W * .7, H * .92);
        ctx.fillStyle = 'rgba(255,230,178,.45)';
        for (let i = 0; i < 12; i++) {
          const x = zone.artX + W * .18 + (i * 97 + this.clock * (3 + i % 4)) % (W * .64);
          const y = 42 + (i * 61 - this.clock * 7 % 260 + 260) % 260;
          ctx.fillRect(x, y, 1.9, 1.9);
        }
      }
      this.drawEffects(state, lo, hi);
      for (const seam of seams) {
        if (!this.doorVisible[seam.index]) continue;
        this.drawDoorway(seam, this.doors[seam.index], true);
      }
      if (this.bump && this.zhora.name === 'startle') {
        this.effect('exclaim', zhora.actor.x, zhora.ground - 250, 0);
      }
      ctx.restore();
      ctx.drawImage(this.vignette, 0, 0, w, h);
      this.drawFrame();
      if (state.phase === 'playing' && !state.finale) this.drawMarkers(state);
    }
  }

  root.GameRender = { Renderer, loadAssets, leafRegistration, displayDoorAmount, pullDoorStage };
})(window);
