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
    superglue: 14, broom_dustpan: 147, trash_bag: 56, trash_bag_torn: 64, husks_pile: 13,
    husks_dustpan: 19, slippers: 24, slippers_trash: 24, banana_peel: 15, sugar_bowl: 26,
    sugar_bowl_husks: 26, tv_remote: 21, tv_remote_glue: 21, seed_bowl: 17,
    seed_cone: 33, tea_glass: 28, wardrobe_eyes: 111, curtain_feet: 12
  };
  const markerOffset = {
    superglue: 13, kitchen_bin: 20, broom_dustpan: 72, trash_bag: 31, sugar_bowl: 19,
    tv_remote: 14, slippers: 15, hallway_floor: 8, seed_husks: 17, chute: 10, wardrobe: 0, curtain: 0
  };
  const hotspotIds = Object.keys(HOTSPOTS);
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
  const playerHeads = { sneak: 'head_sly', pick_up: 'head_focus', place: 'head_focus',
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
    broom_dustpan: [.59, .32], trash_bag: [.50, .23], seed_cone: [.50, .58],
    tea_glass: [.90, .46], tv_remote: [.53, .56], tv_remote_glue: [.53, .56],
    superglue: [.52, .47], banana_peel: [.49, .48], husks_dustpan: [.74, .46]
  };
  const pickupContact = .225;
  const placeContact = .37;
  const tossRelease = .36;
  const seams = ['tima_front', 'zhora_front', 'interior', 'interior'].map((type, index) =>
    ({ x: ZONES[index].x1, width: PARTITION_WIDTH, type, index }));
  const seamPositions = seams.map(seam => seam.x);
  const actorIds = ['tima', 'zhora'];
  const doorLane = .48;
  const doorTop = H * .141;
  const doorHeight = floorY(doorLane) - doorTop;
  const doorFrameWidth = 360;
  const doorFrameHeight = 620;
  const hingeX = 14;
  const handles = {
    tima_front: [[66, 385], [37, 386], [93, 387], [169, 387], [280, 388]],
    zhora_front: [[73, 380], [106, 379], [144, 379], [193, 379], [252, 382]],
    interior: [[69, 358], [100, 360], [148, 358], [197, 360], [256, 362]]
  };
  const leafFrame = amount => Math.max(0, Math.min(4, Math.round(amount * 4)));
  const leafScaleX = doorHeight / doorFrameHeight * .82;
  function leafRegistration(seam, direction, amount, out) {
    const side = -direction;
    const frame = leafFrame(amount);
    const grips = handles[seam.type];
    const progress = Math.max(0, Math.min(4, amount * 4));
    const from = grips[Math.floor(progress)];
    const to = grips[Math.ceil(progress)];
    const hx = from[0] + (to[0] - from[0]) * (progress % 1);
    const hy = grips[frame][1];
    const hinge = seam.x + side * 2;
    const skew = Math.min(0, amount) * .34;
    const xScale = leafScaleX * (hx - hingeX) / (grips[frame][0] - hingeX);
    out.frame = frame;
    out.side = side;
    out.hinge = hinge;
    out.skew = skew;
    out.xScale = xScale;
    out.x = hinge + side * ((grips[frame][0] - hingeX) * xScale + skew * hy * doorHeight / doorFrameHeight);
    out.y = doorTop + hy * doorHeight / doorFrameHeight;
    return out;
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
      this.actionReaches = { tima: {}, zhora: {} };
      this.itemGrip = [0, 0];
      this.frontFade = ZONES.map(() => 0);
      this.leafFade = seams.map(() => 0);
      this.jambFade = seams.map(() => 0);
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
      this.restartPlayer = false;
      this.doors = seams.map(() => root.Doors.closedDoor());
      this.previousX = state ? { tima: state.player.x, zhora: state.neighbour.x } : {};
      this.motionX = { ...this.previousX };
      this.reach = {};
      this.frontFade.fill(0);
      this.leafFade.fill(0);
      this.jambFade.fill(0);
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
      this.walls = {};
      for (const [id, image] of Object.entries(layers.walls)) {
        this.walls[id] = cachedImage(image, width * PARTITION_WIDTH / W);
      }
      this.city = cachedImage(layers.far.city, Math.min(1914, 3 * width));
      this.actors = {};
      for (const id of ['tima', 'zhora']) {
        const normal = {};
        const shaded = {};
        const rig = root.RIGS[id];
        for (const [key, image] of Object.entries(layers.chars[id])) {
          const w = Math.min(image.width, Math.ceil(image.width * width / W * .36));
          normal[key] = cachedImage(image, w);
        }
        for (const part of Object.values(rig.parts)) {
          if (!part.shade) continue;
          for (const sprite of [part, ...Object.values(part.variants || {})]) {
            const key = sprite.file.slice(0, -4);
            if (normal[key] && !shaded[key]) shaded[key] = cachedImage(normal[key], normal[key].width, part.shade);
          }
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
      const release = new root.Puppet.Actor(root.RIGS.zhora);
      release.name = 'toss';
      release.update('toss', tossRelease);
      this.tossGrips = {};
      for (const footwear of ['foot', 'foot_bare']) {
        release.footwear = footwear;
        this.tossGrips[footwear] = { ...release.gripPosition(release.layout(0, 0, 1, 1), 'near') };
      }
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

    spawn(id, x, y, life, vx = 0, vy = 0, gravity = 0) {
      this.effects.push({ id, x, y, life, age: 0, vx, vy, gravity });
    }

    handleEvent(event, state) {
      const n = state.neighbour;
      switch (event.type) {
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
          this.playerItem = event.swept ? 'broom_dustpan' :
            ({ broom: 'broom_dustpan', husks: 'husks_dustpan' }[item] || item);
          this.playerActionTarget = event.hotspotId;
          if (event.type === 'prank_armed') this.spawn('sparkle', event.x, propY[event.hotspotId] - 22, .8, 0, -14);
          if (event.type === 'caught') {
            this.caughtPose = { x: event.x, depth: state.player.targetDepth, facing: event.x > n.x ? -1 : 1 };
            this.focusCamera((event.x + n.x) / 2, .79);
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
      this.sampleDoorActor(tima, p, p.targetX, playerPose === 'sneak' ? 'sneak' : 'walk');
      this.sampleDoorActor(zhora, n, state.finale ?
        HOTSPOTS[state.finale.stage === 'carry' ? 'chute' : 'trash_bag'].x : routine.targetX,
        this.doorTemper ? 'slam' : 'shove');
      this.reach.tima = this.reach.zhora = null;
      for (const seam of seams) {
        const i = seam.index;
        const door = this.doors[i];
        for (const sample of this.doorSamples) {
          sample.crosses = Number.isFinite(sample.target) && (sample.target - seam.x) * sample.direction > 0;
        }
        const next = root.Doors.advance(door, seam, this.doorSamples, dt, this.doorScratch[i]);
        if (next !== door) this.doorScratch[i] = door;
        if (next.phase === 'closed') next.direction = door.direction;
        if (next.style === 'slam' && door.amount <= .08 && next.amount > .08 && next.phase !== 'closing') {
          this.doorTemper = 0;
        }
        const visible = Math.abs(seam.x - this.camera) < this.width / this.scale / 2 + 70;
        if (visible) {
          const pan = (seam.x - this.camera) * this.scale / (this.width / 2);
          if (door.amount <= .08 && next.amount > .08 && next.phase !== 'closing') {
            root.GameAudio.playDoor(next.style === 'slam' ? 'slam' : 'open', seam.type, pan);
            if (next.style === 'slam') {
              this.shake = Math.max(this.shake, .17);
              this.spawn('dust_puff', seam.x, floorY(doorLane), .35, 18 * next.direction, -17);
            }
          }
          if (door.phase === 'closing' && door.amount > .03 && next.amount <= .03) {
            root.GameAudio.playDoor('close', seam.type, pan);
          }
        }
        const previousAmount = Math.max(0, door.displayAmount || 0);
        next.displayAmount = next.amount;
        const opener = next.actor === 'tima' ? tima : next.actor === 'zhora' ? zhora : null;
        if (opener && !opener.hidden && opener.direction === next.direction &&
            (next.phase === 'opening' || next.phase === 'open' && next.time < .15)) {
          this.updateDoorGrip(state, seam, next, opener, previousAmount);
        }
        this.doors[i] = next;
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

    updateDoorGrip(state, seam, door, opener, previousAmount) {
      const id = opener.id;
      const frame = this.frames[id];
      const distance = (seam.x - opener.x) * door.direction;
      const side = (id === 'zhora' ? state.neighbour.carryingBag : this.playerItem) ? 'far' : 'near';
      const lean = door.style === 'slam' ? 18 : 12;
      const position = this.leafPosition;
      const reach = this.doorReaches[id];
      reach.side = side;
      reach.lean = lean;
      reach.gripped = false;
      if (door.phase === 'opening' && distance > 22 && door.amount > 0) {
        this.prepareActor(frame, state);
        const range = frame.puppet.gripRange(side, lean);
        door.displayAmount = previousAmount;
        // Candidate handles only need a distance test against the prepared
        // shoulder. Solve the arm once for the winning handle when drawing.
        for (let i = 0; i <= 6; i++) {
          const amount = door.amount + (previousAmount - door.amount) * i / 6;
          leafRegistration(seam, door.direction, amount, position);
          if (!frame.puppet.canGrip(range, position.x, position.y)) continue;
          reach.gripped = true;
          door.displayAmount = amount;
          break;
        }
      }
      const followThrough = door.phase === 'open' ? smooth(1 - door.time / .09) : 1;
      reach.weight = reach.gripped ? 1 : smooth((145 - distance) / 63) * smooth((distance + 15) / 38) * followThrough;
      if (reach.weight <= .01) return;
      leafRegistration(seam, door.direction, door.displayAmount, position);
      reach.x = position.x;
      reach.y = position.y;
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
      const lookAhead = p.targetX === null ? 0 : Math.max(-62, Math.min(62, (p.targetX - p.x) * .28));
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
      if (!this.actionTimer) {
        this.playerItem = null;
        this.playerActionTarget = null;
        this.caughtPose = null;
      }
      const close = Math.abs(logic.ZONES_BY_ID[p.zone].index - logic.ZONES_BY_ID[n.zone].index) <= 1;
      const walking = p.targetX !== null;
      const playerPose = this.actionTimer > 0 ? this.playerAction :
        finale ? 'cheer' : walking ? (close ? 'sneak' : 'walk') : 'idle';
      this.tima.update(playerPose, dt, this.restartPlayer, this.actorMotion(p, 'tima'));
      this.restartPlayer = false;

      let pose = 'idle';
      const step = logic.ROUTINE_STEPS[n.stepIndex];
      const motion = this.actorMotion(n, 'zhora');
      if (finale) {
        pose = finale.stage === 'toss' ? 'toss' :
          finale.stage === 'pickup' && finale.timer > 0 ? 'pick_up' : 'finale';
      } else if (n.noticeTimer > 0) pose = 'notice';
      else if (n.mode === 'scold') pose = 'scold';
      else if (n.mode === 'slip') pose = 'slip';
      else if (n.mode === 'angry') pose = n.gagPrankId === 'banana_on_floor' ? 'banana_recover' : n.gagPrankId;
      else if (step.type === 'walk') pose = n.carryingBag ? 'carry_bag' : 'shuffle';
      else if (step.id === 'watch_tv') pose = 'sit_tv';
      else if (step.id === 'put_on_slippers') pose = 'put_on_slippers';
      else if (step.id === 'drink_tea') pose = 'drink_tea';
      else if (step.id === 'grab_bag') pose = 'pick_up';
      else if (step.id === 'dump_trash' && n.stepTimer >= .85 && n.stepTimer <= 2.05) pose = 'drop_bag';
      this.zhora.footwear = n.wearingSlippers || pose === 'trash_in_slippers' ? 'foot' : 'foot_bare';
      this.zhora.update(pose, this.hitStop > 0 ? 0 : dt, false, motion);
      this.setFrameActor(this.frames.tima, this.caughtPose || p, true);
      this.setFrameActor(this.frames.zhora, n, true);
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

    actorDepth(actor) {
      let distance = Infinity;
      for (const x of seamPositions) distance = Math.min(distance, Math.abs(x - actor.x));
      const throughDoor = smooth((PARTITION_WIDTH / 2 + 38 - distance) / 38);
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

    nearestHotspot(state, x, y, radius) {
      if (state.phase !== 'playing' || state.finale) return null;
      let closest = radius ** 2;
      let hit = null;
      for (const id of hotspotIds) {
        if (!logic.isHotspotActionable(state, id)) continue;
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
      const lifting = this.tima.name === 'pick_up' && this.tima.time < pickupContact;
      const placing = this.tima.name === 'place' && this.tima.time < placeContact;
      for (const id of hotspotIds) {
        const x = this.propX(id);
        if (x < lo || x > hi) continue;
        const liftingHere = lifting && this.playerActionTarget === id;
        const placingHere = placing && this.playerActionTarget === id;
        let sprite;
        switch (id) {
          case 'superglue': if (!world.superglueTaken || liftingHere) sprite = id; break;
          case 'broom_dustpan': if (!world.broomTaken || liftingHere) sprite = id; break;
          case 'trash_bag': if (world.landingBagAvailable || liftingHere) sprite = id; break;
          case 'seed_husks': if (world.landingHusksAvailable || liftingHere) sprite = 'husks_pile'; break;
          case 'slippers':
            if (p.trash_in_slippers.status === 'armed' && !placingHere) sprite = 'slippers_trash';
            else if (!state.neighbour.wearingSlippers || logic.isHotspotActionable(state, id) || placingHere) sprite = id;
            break;
          case 'hallway_floor': if (p.banana_on_floor.status === 'armed' && !placingHere) sprite = 'banana_peel'; break;
          case 'sugar_bowl': sprite = p.husks_in_sugar.status === 'armed' && !placingHere ? 'sugar_bowl_husks' : id; break;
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
          logic.isHotspotActionable(state, id) && (this.hovered === id ? 'hover' : true));
        else if (logic.isHotspotActionable(state, id) && ['curtain', 'kitchen_bin', 'wardrobe', 'hallway_floor'].includes(id)) {
          const y = propY[id] - markerOffset[id];
          this.ctx.drawImage(this.lampGlow, x - 31, y - 32, 62, 64);
        }
      }
      const seedX = ZONES[4].artX + W * .265;
      if (seedX >= lo && seedX <= hi) this.prop('seed_bowl', seedX, H * .659);
      const n = state.neighbour;
      const grab = this.grabBagStep;
      if (!state.finale && !n.carryingBag && ['walk_to_hallway_bag', 'grab_bag'].includes(n.stepId) &&
          grab.x >= lo && grab.x <= hi) {
        this.prop('trash_bag', grab.x - 42, floorY(grab.depth));
      }
    }

    drawNeighbourAttachment(name, ctx, time, sprite) {
      const pose = this.zhora.name;
      const n = this.state.neighbour;
      if (name === 'near_foot' && pose === 'trash_in_slippers') this.prop('trash_bag_torn', 85, 25, ctx, 127, true);
      if (name === 'far_hand' && pose === 'sit_tv') {
        this.heldProp(this.zhora, name, ctx, sprite, 'seed_cone', 97, handAnchors.seed_cone, -.12, false);
      }
      if (name === 'near_hand' && (n.carryingBag || (pose === 'toss' && time < tossRelease))) {
        const scale = this.frames.zhora.scale;
        this.heldProp(this.zhora, name, ctx, sprite, 'trash_bag', propHeight.trash_bag / scale,
          handAnchors.trash_bag, pose === 'toss' ? -.15 : 0);
      }
      if (name !== 'near_hand') return;
      if (pose === 'sit_tv' || pose === 'glue_on_remote') {
        const id = pose === 'sit_tv' ? 'tv_remote' : 'tv_remote_glue';
        this.heldProp(this.zhora, name, ctx, sprite, id, 66, handAnchors[id], -.9, false);
      } else if (pose === 'drink_tea' || pose === 'husks_in_sugar') {
        this.heldProp(this.zhora, name, ctx, sprite, 'tea_glass', 82, handAnchors.tea_glass, 0, true, () => {
          const steam = time % 1.06 / 1.06;
          this.effect('steam_puff', -37, -70 - steam * 24, steam, .65, ctx, 57);
        });
      }
    }

    heldProp(actor, name, ctx, hand, id, height, anchor, tilt, upright = true, effect) {
      const image = layers.props[id];
      if (!image) return;
      const width = height * image.width / image.height;
      ctx.save();
      const grip = root.Puppet.gripPoint(hand, this.itemGrip);
      ctx.translate(grip[0], grip[1]);
      const angle = actor.transforms[actor.skeleton.byName[name].index].angle;
      ctx.rotate(tilt - (upright ? angle : 0));
      ctx.drawImage(image, -width * anchor[0], -height * anchor[1], width, height);
      if (effect) effect();
      ctx.restore();
    }

    drawPlayerAttachment(name, ctx, time, hand) {
      const id = this.playerItem;
      if (name !== 'near_hand' || !id) return;
      const pickup = this.tima.name === 'pick_up';
      if (pickup && time < pickupContact && this.playerActionTarget !== 'seed_husks' ||
          this.tima.name === 'place' && time > placeContact) return;
      const scale = this.frames.tima.scale;
      this.heldProp(this.tima, name, ctx, hand, id, propHeight[id] / scale, handAnchors[id],
        id === 'broom_dustpan' ? .22 * smooth((time - pickupContact) / .2) : 0);
    }

    actionReach(actor, puppet, id) {
      const time = puppet.time;
      if (id === 'zhora' && puppet.name === 'drop_bag' && actor.carryingBag) {
        return this.setActionReach(id, this.propX('trash_bag'), propY.trash_bag - propHeight.trash_bag * .77,
          smooth((time - .07) / .53), 12);
      }
      const target = this.playerActionTarget;
      const item = this.playerItem;
      if (id !== 'tima' || !target || !item) return null;
      const pickup = puppet.name === 'pick_up';
      const contact = pickup ? pickupContact : placeContact;
      const weight = smooth((time - contact + .15) / .13) * smooth((contact + .14 - time) / .12);
      const sprite = layers.props[item];
      const height = propHeight[item];
      const anchor = handAnchors[item];
      const width = height * sprite.width / sprite.height;
      const x = this.propX(target) + (anchor[0] - .5) * width * actor.facing;
      const y = pickup && target !== 'seed_husks' && target !== 'kitchen_bin'
        ? propY[target] - height * (1 - anchor[1])
        : target === 'seed_husks' ? propY[target] - height * .66 : propY[target] - 12;
      return this.setActionReach(id, x, y, weight, target === 'hallway_floor' || target === 'slippers' ? 30 : 0);
    }

    setActionReach(id, x, y, weight, lean) {
      const reach = this.actionReaches[id];
      reach.x = x;
      reach.y = y;
      reach.weight = weight;
      reach.lean = lean;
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
      const seated = pose === 'sit_tv';
      const blend = smooth(puppet.blend);
      const seat = seated ? blend : puppet.previousName === 'sit_tv' ? 1 - blend : 0;
      const baseline = y + (H * .828 - y) * seat;
      let head = null;
      let hand = null;
      if (p) {
        head = playerHeads[pose] || (state.neighbour.noticeTimer > 0 ? 'head_scared' : null);
        if (this.playerItem) hand = 'hand_grip';
        else if (pose === 'cheer' || pose === 'sneak') hand = 'hand_fist';
        else if (pose === 'pick_up' || pose === 'place') hand = 'hand_pinch';
      } else {
        if (pose === 'notice' || pose === 'glue_on_remote') head = time < .48 ? 'head_shock' : 'head_angry';
        else if (pose === 'sit_tv') head = time % 1.8 < 1.43 ? 'head_chew' : null;
        else if (pose === 'scold' || pose === 'trash_in_slippers') head = 'head_shout';
        else if (pose === 'slip' || pose === 'banana_recover') head = 'head_pain';
        else if (pose === 'husks_in_sugar') head = 'head_disgust';
        else if (pose === 'finale' || pose === 'toss') head = 'head_sheepish';
        if (pose === 'scold') hand = 'hand_pinch';
        else if (actor.carryingBag || seated || pose === 'glue_on_remote' || pose === 'drink_tea' ||
            pose === 'husks_in_sugar' || pose === 'toss') hand = 'hand_grip';
      }
      if (!head && time % 3.7 > 3.55) head = 'head_blink';
      frame.baseline = baseline;
      frame.head = head;
      frame.nearHand = hand;
      frame.farHand = seated ? 'hand_pinch' : null;
      frame.layout = puppet.layout(actor.x, baseline, frame.scale, actor.facing, head, hand, frame.farHand);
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
      const reach = doorReach?.gripped ? doorReach : this.actionReach(actor, puppet, id) || doorReach;
      if (reach && !frame.reachApplied) {
        puppet.applyReach(reach);
        frame.reachApplied = true;
      }
      let hand = frame.nearHand;
      let farHand = frame.farHand;
      if (reach?.gripped || reach?.weight > .3 && reach !== doorReach) {
        if (reach.side === 'far') farHand = 'hand_grip';
        else hand = 'hand_grip';
      }
      const fading = p && actor.hiddenIn && puppet.name === 'hide_enter';
      if (fading) ctx.globalAlpha = Math.min(1, this.actionTimer / .17);
      ctx.drawImage(this.shadow, frame.layout.supportX - (p ? 35 : 51), frame.baseline - 8, p ? 70 : 102, 18);
      puppet.drawLayout(ctx, this.actors[id], frame.head, hand, farHand, p ? this.attachPlayer : this.attachNeighbour);
      if (fading) ctx.globalAlpha = 1;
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
        if (e.x < lo - 100 || e.x > hi + 100) continue;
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
        if (n.mode === 'angry' || n.mode === 'scold') {
          this.effect('anger_steam', n.x - n.facing * 12, floorY(n.depth) - 204, (this.clock * 1.6) % 1, .94);
        }
      }
      if (n.noticeTimer > 0 && p.x > lo && p.x < hi) {
        this.effect('sweat_drops', p.x - p.facing * 26, floorY(p.depth) - 192, this.clock * 2 % 1);
      }
    }

    drawTossedBag(actor) {
      const t = (this.zhora.time - tossRelease) / .42;
      if (t < 0 || t >= 1) return;
      const grip = this.tossGrips[this.zhora.footwear];
      const { ground, scale } = this.frames.zhora;
      const startX = actor.x + grip.x * scale * actor.facing;
      const startY = ground + grip.y * scale;
      const x = startX + (HOTSPOTS.chute.x - startX) * t;
      const y = startY + (propY.chute - startY) * t - 44 * Math.sin(Math.PI * t);
      const size = propHeight.trash_bag * (1 - .7 * smooth(t));
      const ctx = this.ctx;
      ctx.save();
      ctx.globalAlpha = 1 - smooth((t - .7) / .3);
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
        if (!logic.isHotspotActionable(state, id)) continue;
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
      if (this.hovered) {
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
      const { frame, side, hinge, skew, xScale } = leafRegistration(seam, door.direction,
        door.displayAmount ?? door.amount, this.leafPosition);
      const ctx = this.ctx;
      ctx.save();
      ctx.translate(hinge, doorTop);
      ctx.scale(side, 1);
      ctx.transform(1, 0, skew, 1, 0, 0);
      ctx.drawImage(leaf, frame * doorFrameWidth, 0, doorFrameWidth, doorFrameHeight,
        -hingeX * xScale, 0, doorFrameWidth * xScale, doorHeight);
      ctx.restore();
    }

    drawDoorway(seam, part, alpha = 1) {
      const wall = this.walls?.[part];
      if (!wall) return;
      const x = seam.x - seam.width / 2;
      const ctx = this.ctx;
      const top = .801;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - 1, 0, seam.width + 2, H * top);
      ctx.rect(x - 1, H * .976, seam.width + 2, H * .024);
      ctx.clip();
      this.ctx.globalAlpha = alpha;
      this.ctx.drawImage(wall, x - 1, 0, seam.width + 2, H);
      ctx.restore();
      if (part === 'back') {
        const index = seam.index;
        for (let i = 0; i < 2; i++) {
          const room = this.rooms[ZONES[index + i].id];
          if (!room) continue;
          const width = room.width * .06;
          ctx.drawImage(room, i ? 0 : room.width - width, room.height * top, width, room.height * (.976 - top),
            x + i * seam.width / 2 - 1, H * top, seam.width / 2 + 2, H * (.976 - top) + 1);
        }
        ctx.fillStyle = 'rgba(64,39,26,.23)';
        ctx.fillRect(x, H * top, seam.width, H * (.976 - top));
        ctx.drawImage(this.shadow, x - 7, floorY(doorLane) - 13, seam.width + 14, 29);
      }
    }

    overlayOpacity(progress, index, behind) {
      const delta = this.frameSeconds / .15;
      progress[index] = Math.max(0, Math.min(1, progress[index] + (behind ? delta : -delta)));
      return 1 - .65 * smooth(progress[index]);
    }

    behindLeaf(frame, seam, door) {
      if (!frame.onScreen || !frame.visible || this.reach[frame.id]?.weight) return false;
      const towardLeaf = (frame.actor.x - seam.x) * -door.direction;
      return towardLeaf > -27 && towardLeaf < seam.width / 2 + 42;
    }

    behindAnyLeaf(frame) {
      for (const seam of seams) {
        const door = this.doors[seam.index];
        if (this.doorVisible[seam.index] && leafFrame(door.displayAmount ?? door.amount) >= 2 &&
            this.behindLeaf(frame, seam, door)) return true;
      }
      return false;
    }

    behindJamb(frame, seam) {
      return frame.onScreen && frame.visible &&
        (Math.abs(frame.actor.x - seam.x) < seam.width / 2 + 26 ||
         Math.abs((this.reach[frame.id]?.x ?? Infinity) - seam.x) < seam.width / 2 + 12);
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
            logic.isHotspotActionable(state, id)) return true;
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
        if (!visible) {
          this.overlayOpacity(this.leafFade, i, false);
          this.overlayOpacity(this.jambFade, i, false);
          continue;
        }
        this.drawDoorway(seam, 'back');
        if (leafFrame(door.displayAmount ?? door.amount) < 2) {
          ctx.globalAlpha = this.overlayOpacity(this.leafFade, i, false);
          this.drawLeaf(seam, door);
          ctx.globalAlpha = 1;
        }
      }
      this.drawProps(state, lo - 90, hi + 90);
      const tima = this.frames.tima;
      const zhora = this.frames.zhora;
      this.setFrameActor(tima, this.caughtPose || state.player);
      this.setFrameActor(zhora, state.neighbour);
      tima.onScreen = tima.actor.x > lo - 190 && tima.actor.x < hi + 190;
      zhora.onScreen = zhora.actor.x > lo - 190 && zhora.actor.x < hi + 190;
      const back = tima.depth >= zhora.depth ? tima : zhora;
      const front = back === tima ? zhora : tima;
      const backBehindLeaf = this.behindAnyLeaf(back);
      const frontBehindLeaf = this.behindAnyLeaf(front);
      if (backBehindLeaf) this.drawActor(back);
      if (frontBehindLeaf) this.drawActor(front);
      for (const seam of seams) {
        const i = seam.index;
        const door = this.doors[i];
        if (!this.doorVisible[i] || leafFrame(door.displayAmount ?? door.amount) < 2) continue;
        const behind = this.behindLeaf(tima, seam, door) || this.behindLeaf(zhora, seam, door);
        ctx.globalAlpha = this.overlayOpacity(this.leafFade, i, behind);
        this.drawLeaf(seam, door);
        ctx.globalAlpha = 1;
      }
      if (back.onScreen && !backBehindLeaf) this.drawActor(back);
      if (front.onScreen && !frontBehindLeaf) this.drawActor(front);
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
        const behind = this.behindJamb(tima, seam) || this.behindJamb(zhora, seam);
        this.drawDoorway(seam, 'front', this.overlayOpacity(this.jambFade, seam.index, behind));
      }
      ctx.restore();
      ctx.drawImage(this.vignette, 0, 0, w, h);
      this.drawFrame();
      if (state.phase === 'playing' && !state.finale) this.drawMarkers(state);
    }
  }

  root.GameRender = { Renderer, loadAssets };
})(window);
