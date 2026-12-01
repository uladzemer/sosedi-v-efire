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
    chute: H * .59, slippers: H * .82, broom_dustpan: H * .844,
    trash_bag: H * .857, seed_husks: H * .871, hallway_floor: H * .901
  };
  const propHeight = {
    superglue: 14, broom_dustpan: 147, trash_bag: 64, trash_bag_torn: 64, husks_pile: 9,
    husks_dustpan: 19, slippers: 24, slippers_trash: 24, banana_peel: 15, sugar_bowl: 26,
    sugar_bowl_husks: 26, tv_remote: 21, tv_remote_glue: 21, seed_bowl: 17,
    seed_cone: 33, tea_glass: 28, wardrobe_eyes: 111, curtain_feet: 12
  };
  const markerOffset = {
    superglue: 13, kitchen_bin: 20, broom_dustpan: 72, trash_bag: 31, sugar_bowl: 19,
    tv_remote: 14, slippers: 15, hallway_floor: 8, seed_husks: 9, chute: 10, wardrobe: 0, curtain: 0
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
  const markerShift = { seed_husks: 19, trash_bag: -10 };
  const seams = ['tima_front', 'zhora_front', 'interior', 'interior'].map((type, index) =>
    ({ x: ZONES[index].x1, width: PARTITION_WIDTH, type }));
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
  const leafFrame = door => Math.max(0, Math.min(4, Math.round(door.amount * 4)));
  const leafHinge = seam => seam.x - 12;
  const leafScaleX = doorHeight / doorFrameHeight * .82;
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
      this.caughtPose = null;
      this.restartPlayer = false;
      this.doors = seams.map(root.Doors.closedDoor);
      this.previousX = state ? { tima: state.player.x, zhora: state.neighbour.x } : {};
      this.reach = {};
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
      const landscapeRooms = Math.max(1.6, Math.min(2.2, 1.58 + (this.width / this.height - 1.5) * .37));
      this.baseScale = portrait
        ? Math.min((this.height - 52) / H, this.width / (W * .76))
        : Math.min((this.height - 42) / H, this.width / (W * landscapeRooms));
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
        this.front[zone.id] = cachedImage(layers.front[zone.id], Math.min(1680, width));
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
          const w = Math.min(image.width, image.width * width / W * .355);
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
      this.curtainWidth = Math.min(this.width * .114, this.height * .277);
      this.crowdHeight = Math.min(this.height * .15, this.portrait ? 62 : 84);
      this.valanceHeight = Math.min(61, this.width * .113);
      const ui = layers.ui;
      this.frameArt = {
        ...ui,
        curtain_left: cachedImage(ui.curtain_left, Math.min(294, Math.max(this.curtainWidth, this.height * 294 / 921) * this.dpr)),
        curtain_top: cachedImage(ui.curtain_top, Math.min(1628, this.width * this.dpr))
      };
      for (const id of ['audience_row', 'audience_row_cheer']) {
        const image = ui[id];
        if (!image) continue;
        const width = Math.max(this.width * 1.02, this.crowdHeight * 1.12 * image.width / image.height);
        this.frameArt[id] = cachedImage(image, Math.min(image.width, width * this.dpr));
      }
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
          this.playerItem = event.swept ? 'broom_dustpan' : event.itemId === 'broom' ? 'broom_dustpan' : null;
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
      const samples = [
        { id: 'tima', actor: p, target: p.targetX, style: playerPose === 'sneak' ? 'sneak' : 'walk' },
        { id: 'zhora', actor: n, target: state.finale ? logic.HOTSPOTS.trash_bag.x : routine.targetX,
          style: this.doorTemper ? 'slam' : 'shove' }
      ].map(({ id, actor, target, style }) => {
        // Being caught teleports Tima home; that jump must not count as walking through doors.
        const previousX = actor.caughtEffectTimer > 0 ? actor.x : (this.previousX[id] ?? actor.x);
        const direction = Math.sign(actor.x - previousX);
        this.previousX[id] = actor.x;
        return { id, x: actor.x, previousX, direction, target, style, hidden: Boolean(actor.hiddenIn) };
      }).filter(actor => !actor.hidden);
      this.reach = {};
      this.doors = this.doors.map((door, index) => {
        const seam = seams[index];
        const actors = samples.map(actor => ({ ...actor,
          crosses: Number.isFinite(actor.target) && (actor.target - seam.x) * actor.direction > 0 }));
        const next = root.Doors.advance(door, seam, actors, dt);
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
        const opener = actors.find(actor => actor.id === next.actor && actor.direction === next.direction);
        if (opener && (next.phase === 'opening' || next.phase === 'open' && next.time < .15)) {
          const distance = (seam.x - opener.x) * next.direction;
          const anticipation = smooth((137 - distance) / 65);
          const release = smooth((distance + 15) / 58);
          const followThrough = next.phase === 'open' ? smooth(1 - next.time / .15) : 1;
          const weight = anticipation * release * followThrough;
          if (weight > .01) {
            const [hx, hy] = handles[seam.type][leafFrame(next)];
            this.reach[opener.id] = {
              x: leafHinge(seam) - (hx - hingeX) * leafScaleX, y: doorTop + hy * doorHeight / doorFrameHeight,
              weight, lean: next.style === 'slam' ? 19 : next.style === 'sneak' ? 12 : 8
            };
          }
        }
        return next;
      });
    }

    updateVisuals(state, dt, realDt) {
      this.clock += realDt;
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
      const center = Math.max(viewLeft - endMargin, Math.min(WORLD_WIDTH - viewLeft + endMargin, target));
      this.camera += (center - this.camera) * (1 - Math.exp(-realDt * (focus ? 12 : 8)));
      const shake = this.reducedMotion.matches ? 0 : Math.sin(this.clock * 107) * this.shake * 15;
      this.originX = this.width / 2 - this.camera * this.scale + shake;
      this.originY = (this.height - H * this.scale) / 2 - (this.portrait ? 2 : 7);

      this.actionTimer = Math.max(0, this.actionTimer - dt);
      if (!this.actionTimer) {
        this.playerItem = null;
        this.caughtPose = null;
      }
      const close = Math.abs(logic.ZONES_BY_ID[p.zone].index - logic.ZONES_BY_ID[n.zone].index) <= 1;
      const walking = p.targetX !== null;
      const playerPose = this.actionTimer > 0 ? this.playerAction :
        finale ? 'cheer' : walking ? (close ? 'sneak' : 'walk') : 'idle';
      if (state.phase === 'playing') this.updateDoors(state, dt, playerPose);
      this.tima.update(playerPose, dt, this.restartPlayer);
      this.restartPlayer = false;

      let pose = 'idle';
      const step = logic.ROUTINE_STEPS[n.stepIndex];
      if (finale) {
        pose = finale.stage === 'toss' ? 'toss' : 'finale';
      } else if (n.noticeTimer > 0) pose = 'notice';
      else if (n.mode === 'scold') pose = 'scold';
      else if (n.mode === 'slip') pose = 'slip';
      else if (n.mode === 'angry') pose = n.gagPrankId === 'banana_on_floor' ? 'banana_recover' : n.gagPrankId;
      else if (n.carryingBag) pose = 'carry_bag';
      else if (step.type === 'walk') pose = 'shuffle';
      else if (step.id === 'watch_tv') pose = 'sit_tv';
      else if (step.id === 'put_on_slippers') pose = 'put_on_slippers';
      else if (step.id === 'drink_tea') pose = 'drink_tea';
      else if (step.id === 'grab_bag') pose = 'pick_up';
      this.zhora.update(pose, this.hitStop > 0 ? 0 : dt);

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

    screenToWorldX(x) { return (x - this.originX) / this.scale; }
    yToDepth(y) { return (.971 - (y - this.originY) / this.scale / H) / .131; }
    inRoom(x, y) {
      return x >= this.originX && x <= this.originX + WORLD_WIDTH * this.scale &&
        y >= this.originY && y <= this.originY + H * this.scale + 8;
    }

    hitTestHotspot(state, x, y) {
      let closest = 24 * 24;
      let hit = null;
      for (const id of hotspotIds) {
        if (!logic.isHotspotActionable(state, id)) continue;
        const dx = x - (this.originX + (HOTSPOTS[id].x + (markerShift[id] || 0)) * this.scale);
        const dy = y - (this.originY + (propY[id] - markerOffset[id]) * this.scale);
        const distance = dx * dx + dy * dy;
        if (distance <= closest) {
          closest = distance;
          hit = id;
        }
      }
      return hit;
    }

    prop(id, x, y, ctx = this.ctx, height = propHeight[id], centerY = false) {
      const img = layers.props[id];
      if (!img) return;
      const w = height * img.width / img.height;
      ctx.drawImage(img, x - w / 2, y - height * (centerY ? .5 : 1), w, height);
    }

    drawProps(state, lo, hi) {
      const p = state.pranks;
      const world = state.world;
      for (const id of hotspotIds) {
        const { x } = HOTSPOTS[id];
        if (x < lo || x > hi) continue;
        let sprite;
        switch (id) {
          case 'superglue': if (!world.superglueTaken) sprite = id; break;
          case 'broom_dustpan': if (!world.broomTaken) sprite = id; break;
          case 'trash_bag': if (world.landingBagAvailable) sprite = id; break;
          case 'seed_husks': if (world.landingHusksAvailable) sprite = 'husks_pile'; break;
          case 'slippers': sprite = p.trash_in_slippers.status === 'armed' ? 'slippers_trash' : id; break;
          case 'hallway_floor': if (p.banana_on_floor.status === 'armed') sprite = 'banana_peel'; break;
          case 'sugar_bowl': sprite = p.husks_in_sugar.status === 'armed' ? 'sugar_bowl_husks' : id; break;
          case 'tv_remote':
            if (this.zhora.name !== 'sit_tv' && this.zhora.name !== 'glue_on_remote') {
              sprite = p.glue_on_remote.status === 'armed' ? 'tv_remote_glue' : id;
            }
            break;
          case 'wardrobe':
            if (state.player.hiddenIn === id && this.actionTimer <= .05) this.prop('wardrobe_eyes', x, H * .686);
            break;
          case 'curtain':
            if (state.player.hiddenIn === id && this.actionTimer <= .05) this.prop('curtain_feet', x, H * .821);
            break;
        }
        if (sprite) this.prop(sprite, x, propY[id]);
      }
      const seedX = ZONES[4].artX + W * .265;
      if (seedX >= lo && seedX <= hi) this.prop('seed_bowl', seedX, H * .659);
    }

    drawNeighbourAttachment(name, ctx, time) {
      const pose = this.zhora.name;
      const n = this.state.neighbour;
      if (name === 'near_foot' && pose === 'trash_in_slippers') this.prop('trash_bag_torn', 85, 25, ctx, 127, true);
      if (name === 'far_hand' && pose === 'sit_tv') {
        this.prop('seed_cone', 24, 31, ctx, 97, true);
      }
      const bagHand = this.reach.zhora?.weight > .3 ? 'far_hand' : 'near_hand';
      if (name === bagHand && (n.carryingBag || (pose === 'toss' && time < .36))) {
        ctx.save();
        ctx.translate(26, 43);
        ctx.rotate(-this.zhora.transforms[this.zhora.skeleton.byName[name].index].angle);
        this.prop('trash_bag', 8, 144, ctx, 151);
        ctx.restore();
      }
      if (name !== 'near_hand') return;
      if (pose === 'sit_tv' || pose === 'glue_on_remote') {
        this.prop(pose === 'sit_tv' ? 'tv_remote' : 'tv_remote_glue', 28, 37, ctx, 66, true);
      } else if (pose === 'drink_tea' || pose === 'husks_in_sugar') {
        ctx.save();
        ctx.translate(32, 34);
        ctx.rotate(-this.zhora.transforms[this.zhora.skeleton.byName.near_hand.index].angle);
        this.prop('tea_glass', 29, 28, ctx, 82, true);
        this.effect('steam_puff', 34, -32 - (time % 1.06) * 27, (time % 1.06) / 1.06, .7, ctx, 68);
        ctx.restore();
      }
    }

    drawPlayerAttachment(name, ctx) {
      if (name !== (this.reach.tima?.weight > .3 ? 'far_hand' : 'near_hand')) return;
      const sprite = this.playerItem || (this.state.selectedItem === 'broom' ? 'broom_dustpan' : null);
      if (!sprite) return;
      ctx.save();
      ctx.translate(15, 37);
      ctx.rotate(-this.tima.transforms[this.tima.skeleton.byName[name].index].angle + .23);
      this.prop(sprite, 24, 138, ctx, 281);
      ctx.restore();
    }

    drawActor(actor, puppet, id) {
      if (!this.actors) return;
      const p = id === 'tima';
      if (p && actor.hiddenIn && puppet.name !== 'hide_enter') return;
      const ctx = this.ctx;
      const distance = Math.min(...seams.map(seam => Math.abs(seam.x - actor.x)));
      const throughDoor = smooth((PARTITION_WIDTH / 2 + 38 - distance) / 38);
      const depth = actor.depth + (doorLane - actor.depth) * throughDoor;
      const y = floorY(depth);
      const pose = puppet.name;
      const time = puppet.time;
      // Seat registration is independent from the walk lane and feet baseline.
      const seated = pose === 'sit_tv';
      const baseline = seated ? H * .819 : y;
      const scale = .333 * (.99 + (1 - depth) * .065);
      const shadowX = pose === 'slip' || pose === 'banana_recover' ? actor.x - actor.facing * 49 : actor.x;
      if (!seated) ctx.drawImage(this.shadow, shadowX - (p ? 35 : 51), y - 8, p ? 70 : 102, 18);
      let head = null;
      let hand = null;
      if (p) {
        head = playerHeads[pose] || (this.state.neighbour.noticeTimer > 0 ? 'head_scared' : null);
        if (this.playerItem || this.state.selectedItem === 'broom') hand = 'hand_grip';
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
        else if (pose === 'glue_on_remote') hand = 'hand_fist';
        else if (actor.carryingBag || seated || pose === 'drink_tea' || pose === 'husks_in_sugar') hand = 'hand_grip';
      }
      if (!head && time % 3.7 > 3.55) head = 'head_blink';
      const reach = this.reach[id];
      let farHand = seated ? 'hand_pinch' : null;
      if (reach?.weight > .3) {
        if (hand === 'hand_grip') farHand = hand;
        hand = 'hand_grip';
      }
      const fading = p && actor.hiddenIn && pose === 'hide_enter';
      if (fading) ctx.globalAlpha = Math.min(1, this.actionTimer / .17);
      puppet.draw(ctx, this.actors[id], actor.x, baseline, scale, actor.facing, head, hand,
        farHand, p ? this.attachPlayer : this.attachNeighbour, reach);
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

    drawMarkers(state) {
      const ctx = this.ctx;
      const pulse = this.reducedMotion.matches ? 0 : (1 + Math.sin(this.clock * 5)) / 2;
      for (const id of hotspotIds) {
        if (!logic.isHotspotActionable(state, id)) continue;
        const x = this.originX + (HOTSPOTS[id].x + (markerShift[id] || 0)) * this.scale;
        if (x < -18 || x > this.width + 18) continue;
        const y = this.originY + (propY[id] - markerOffset[id]) * this.scale;
        const pending = state.player.pendingInteract === id;
        ctx.beginPath();
        ctx.arc(x, y, 8 + pulse * 4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(240,199,110,.22)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, pending ? 7 : 5, 0, Math.PI * 2);
        ctx.fillStyle = pending ? '#addec4' : '#fce2a1';
        ctx.fill();
        ctx.strokeStyle = '#513928';
        ctx.lineWidth = 1.4;
        ctx.stroke();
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
      const crowd = applause ? ui.audience_row_cheer : ui.audience_row;
      const height = this.crowdHeight * (applause ? 1.12 : 1);
      const bounce = laughing && !this.reducedMotion.matches ? Math.abs(Math.sin(this.clock * 14)) * 8 : 0;
      if (crowd) {
        const width = Math.max(w * 1.02, height * crowd.width / crowd.height);
        const top = h - height - bounce + 5;
        ctx.fillStyle = '#22161a';
        ctx.fillRect(0, h - 9, w, 9);
        ctx.drawImage(crowd, (w - width) / 2, top, width, width * crowd.height / crowd.width);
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
      const settle = Math.min(0, door.amount);
      const ctx = this.ctx;
      ctx.save();
      ctx.translate(leafHinge(seam), doorTop);
      ctx.scale(-1, 1);
      ctx.transform(1, 0, settle * .34, 1, 0, 0);
      ctx.drawImage(leaf, leafFrame(door) * doorFrameWidth, 0, doorFrameWidth, doorFrameHeight,
        -hingeX * leafScaleX, 0, doorFrameWidth * leafScaleX, doorHeight);
      ctx.restore();
    }

    drawDoorway(seam, part) {
      const wall = this.walls?.[part];
      if (!wall) return;
      const x = seam.x - seam.width / 2;
      this.ctx.drawImage(wall, x - 1, 0, seam.width + 2, H);
      if (part === 'back') {
        this.ctx.drawImage(this.shadow, x - 6, H * .803, seam.width + 12, H * .17);
      }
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
      const scale = this.scale;
      const lo = this.screenToWorldX(0);
      const hi = this.screenToWorldX(w);
      if (this.city) {
        const cityW = Math.max(w * 1.7, h * 2.34);
        const pan = this.camera / WORLD_WIDTH;
        ctx.drawImage(this.city, -(cityW - w) * pan, (h - cityW / 2.334) / 2, cityW, cityW / 2.334);
      }
      ctx.save();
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
      const doorways = seams.map((seam, i) => ({ seam, door: this.doors[i] }))
        .filter(({ seam }) => seam.x > lo - 75 && seam.x < hi + 175);
      const endWall = this.walls?.end;
      if (endWall && lo < 20) ctx.drawImage(endWall, -PARTITION_WIDTH * .65, 0, PARTITION_WIDTH * .65 + 2, H);
      if (endWall && hi > WORLD_WIDTH - 20) ctx.drawImage(endWall, WORLD_WIDTH - 2, 0, PARTITION_WIDTH * .65 + 2, H);
      for (const { seam, door } of doorways) {
        this.drawDoorway(seam, 'back');
        if (leafFrame(door) < 2) this.drawLeaf(seam, door);
      }
      this.drawProps(state, lo - 90, hi + 90);
      const p = this.caughtPose || state.player;
      const n = state.neighbour;
      const actors = [[p, this.tima, 'tima'], [n, this.zhora, 'zhora']]
        .filter(([actor]) => actor.x > lo - 190 && actor.x < hi + 190)
        .sort(([a], [b]) => b.depth - a.depth);
      const foregroundLeaves = doorways.filter(({ door }) => leafFrame(door) >= 2);
      const behindLeaf = ([actor, , id]) => foregroundLeaves.some(({ seam }) => {
        const offset = actor.x - seam.x;
        return offset > -seam.width / 2 - 28 && offset < 38 &&
          !(this.reach[id]?.weight > .34 && Math.abs(offset) > 26);
      });
      for (const entry of actors.filter(behindLeaf)) this.drawActor(...entry);
      for (const { seam, door } of foregroundLeaves) this.drawLeaf(seam, door);
      for (const entry of actors.filter(actor => !behindLeaf(actor))) this.drawActor(...entry);
      for (const zone of ZONES) {
        if (zone.x1 < lo - 45 || zone.x0 > hi + 45) continue;
        const image = this.front[zone.id];
        const shift = Math.max(-48, Math.min(48, (zone.artX + W / 2 - this.camera) * .073));
        if (!image) continue;
        ctx.save();
        ctx.beginPath();
        ctx.rect(zone.artX, 0, W, H);
        ctx.clip();
        ctx.drawImage(image, zone.artX + shift, 0, W, H);
        ctx.restore();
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
      for (const { seam } of doorways) this.drawDoorway(seam, 'front');
      ctx.restore();
      ctx.drawImage(this.vignette, 0, 0, w, h);
      this.drawFrame();
      if (state.phase === 'playing' && !state.finale) this.drawMarkers(state);
    }
  }

  root.GameRender = { Renderer, loadAssets };
})(window);
