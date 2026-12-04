(function (root) {
  'use strict';

  const assets = root.ASSETS;
  const logic = root.GameLogic;
  const { ROOM_WIDTH: W, ROOM_HEIGHT: H, WORLD_WIDTH, PARTITION_WIDTH, HOTSPOTS, ZONES, BAG_TIMING, CABINET_TIMING } = logic;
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

  const wardrobe = { left: 1094, right: 1262, top: 179, bottom: 378, seam: 1177,
    faceX: 1123, faceY: 200, faceWidth: 108, faceHeight: 141 };

  function cacheWardrobeOpening(room) {
    if (!room) return null;
    const { left, right, top, bottom, seam } = wardrobe;
    const plate = buffer(right - left, bottom - top);
    const ctx = plate.getContext('2d');
    const sample = room.width / 1680;
    const gap = new Path2D();
    const leftEdge = [];
    const rightEdge = [];
    // Bend only the inside edges, returning to the painted seam at both tips.
    for (let y = top; y < bottom; y += 1) {
      const flare = Math.sin(Math.PI * (y - top) / (bottom - top)) ** 2;
      const a = seam - 2 - 11 * flare;
      const b = seam + 2 + 15 * flare;
      const row = y - top;
      leftEdge.push([a, y]);
      rightEdge.push([b, y]);
      if (flare < .015) {
        ctx.drawImage(room, left * sample, y * sample, plate.width * sample, sample,
          0, row, plate.width, 1);
        continue;
      }
      const inner = ctx.createLinearGradient(a - left, 0, b - left, 0);
      inner.addColorStop(0, '#6b3315');
      inner.addColorStop(.22, '#35170b');
      inner.addColorStop(.69, '#221209');
      inner.addColorStop(.85, '#48220f');
      inner.addColorStop(1, '#9c5423');
      ctx.fillStyle = inner;
      ctx.fillRect(Math.floor(a - left), row, Math.ceil(b - left) - Math.floor(a - left), 1);
      ctx.drawImage(room, left * sample, y * sample, (seam - 2 - left) * sample, sample,
        0, row, a - left, 1);
      ctx.drawImage(room, (seam + 2) * sample, y * sample, (right - seam - 2) * sample, sample,
        b - left, row, right - b, 1);
    }
    gap.moveTo(...leftEdge[0]);
    for (const point of leftEdge) gap.lineTo(...point);
    for (const point of rightEdge.reverse()) gap.lineTo(...point);
    gap.closePath();
    const fade = ctx.createLinearGradient(0, 0, 0, plate.height);
    fade.addColorStop(0, 'transparent');
    fade.addColorStop(.14, 'black');
    fade.addColorStop(.86, 'black');
    fade.addColorStop(1, 'transparent');
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, plate.width, plate.height);
    return { plate, gap };
  }

  function cacheWardrobeFeatures(face) {
    if (!face) return null;
    const atlas = buffer(face.width, face.height);
    const ctx = atlas.getContext('2d');
    const cell = face.width / 4;
    // Trace the exposed forelock, rims and nose in the source atlas coordinates.
    const curls = new Path2D();
    curls.moveTo(24, 22);
    curls.bezierCurveTo(46, -4, 107, -2, 120, 17);
    curls.bezierCurveTo(128, 26, 117, 44, 105, 53);
    curls.bezierCurveTo(92, 58, 87, 70, 76, 73);
    curls.bezierCurveTo(64, 79, 54, 66, 43, 65);
    curls.bezierCurveTo(31, 64, 17, 38, 24, 22);
    curls.closePath();
    const features = new Path2D();
    features.moveTo(10, 126);
    features.bezierCurveTo(11, 105, 27, 96, 45, 97);
    features.bezierCurveTo(62, 97, 72, 109, 76, 120);
    features.quadraticCurveTo(80, 116, 85, 120);
    features.bezierCurveTo(89, 106, 101, 96, 116, 97);
    features.bezierCurveTo(136, 97, 148, 111, 149, 131);
    features.bezierCurveTo(150, 151, 134, 169, 108, 168);
    features.bezierCurveTo(112, 188, 97, 201, 80, 202);
    features.bezierCurveTo(62, 202, 48, 187, 52, 168);
    features.bezierCurveTo(28, 170, 10, 152, 10, 126);
    features.closePath();
    for (let frame = 0; frame < 4; frame += 1) {
      ctx.save();
      ctx.translate(frame * cell, 0);
      ctx.scale(cell / 160, face.height / 204);
      ctx.save();
      ctx.translate(0, 7);
      ctx.clip(curls);
      ctx.drawImage(face, frame * cell, 0, cell, face.height, 0, 0, 160, 204);
      ctx.restore();
      ctx.clip(features);
      ctx.drawImage(face, frame * cell, 0, cell, face.height, 0, 0, 160, 204);
      ctx.restore();
    }
    return atlas;
  }

  function cacheCabinetUpperArm(image) {
    if (!image) return null;
    const canvas = cachedImage(image, image.width);
    const ctx = canvas.getContext('2d');
    // Use the original arm's coordinates for both the straight and folded cutouts.
    ctx.scale(canvas.width / 108, canvas.height / 189);

    // Tone down the baked rim light that would rotate across the painted shoulder.
    ctx.globalCompositeOperation = 'source-atop';
    const shade = ctx.createLinearGradient(10, 0, 48, 0);
    shade.addColorStop(0, 'rgba(132,76,41,.48)');
    shade.addColorStop(.35, 'rgba(132,76,41,.45)');
    shade.addColorStop(.66, 'rgba(132,76,41,.10)');
    shade.addColorStop(1, 'rgba(132,76,41,0)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 108, 189);

    // Let the stationary shoulder show through the cap, then blend into the arm.
    ctx.globalCompositeOperation = 'destination-in';
    const feather = ctx.createLinearGradient(0, 18, 0, 87);
    feather.addColorStop(0, 'transparent');
    feather.addColorStop(.35, 'rgba(0,0,0,.2)');
    feather.addColorStop(.65, 'rgba(0,0,0,.8)');
    feather.addColorStop(1, 'black');
    ctx.fillStyle = feather;
    ctx.fillRect(0, 0, 108, 189);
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
    seed_cone: 33, tea_glass: 28
  };
  const markerOffset = {
    superglue: 13, kitchen_bin: 20, broom_dustpan: 72, trash_bag: 31, sugar_bowl: 19,
    tv_remote: 14, slippers: 15, hallway_floor: 8, seed_husks: 17, chute: 10, wardrobe: -H * .122, curtain: 0
  };
  const hotspotIds = Object.keys(HOTSPOTS);
  const hotspotAvailable = (state, id) => HOTSPOTS[id].kind === 'prop'
    ? logic.isHotspotVisible(state, id) : logic.isHotspotActionable(state, id);
  const fxInfo = {
    dust_puff: [5, 24], impact_star: [4, 70], steam_puff: [5, 26],
    anger_steam: [4, 25], sweat_drops: [3, 14], sparkle: [4, 32],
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
  const kettleHandle = { x: ZONES[3].artX + W * .335, y: H * .418 };
  const playerHeads = { sneak: 'head_sly', pick_up: 'head_focus', place: 'head_focus', sweep: 'head_focus',
    hide_enter: 'head_focus', caught: 'head_scared', cheer: 'head_cheer' };
  const markerShift = { seed_husks: 82 };
  // Source rectangles trim transparent room-sized margins. Destination
  // rectangles leave room for props, routine stops and the open door leaves.
  const IDLE_WATCH_SECONDS = 1.5;
  const foreground = {
    player_flat: [[0, 559, 275, 386], [.02, .64, .135, .36]],
    landing: [[1427, 656, 252, 289], [.528, .83, .112, .17]],
    hallway: [[94, 0, 180, 163], [.17, 0, .1, .169]],
    kitchen: [[5, 648, 301, 297], [.06, .72, .15, .28]],
    living_room: [[1363, 779, 316, 166], [.884, .875, .095, .125]]
  };

  const crowdCell = 288;
  const crowdCoats = ['#ad772f', '#63766b', '#754e59', '#85715f', '#656b78', '#a8583d', '#568178', '#8b633f'];


  function valanceTiles(width, height, aspect) {
    const count = Math.max(1, Math.ceil(width / (height * aspect)));
    const tileWidth = width / count;
    return { count, width: tileWidth, height: tileWidth / aspect };
  }

  function audienceSeats(width, height, portrait) {
    const columns = Math.max(2, Math.floor(width / (height * (portrait ? .90 : .78))));
    const pitch = width / columns;
    const seats = [];
    for (let row = 0; row < 2; row++) {
      for (let column = 0; column < columns - 1 + row; column++) {
        // Stable per-seat timing, independent of the frame rate and other seats.
        const seed = ((Math.imul(7429 + column + row * 139, 2654435761) >>> 0) % 997) / 997;
        const x = pitch * (column + (row ? .5 : 1));
        const size = Math.min(pitch * .91, height * (row ? .74 : .55)) * (.94 + .12 * seed);
        seats.push({
          row, x, size, y: height * (row ? .98 : .62),
          cast: ((column + (row ? columns - 1 : 0)) * 3) % crowdCoats.length,
          phase: seed * Math.PI * 2,
          pace: .9 + 1.4 * seed,
          shiftPeriod: 4 + 7 * seed,
          travel: x / width * .64 + row * .19 + seed * .12
        });
      }
    }
    return seats;
  }

  function cacheDrape(image, width, height, top, dpr) {
    if (!image) return null;
    const scale = width / image.width;
    const length = image.height * scale;
    const hem = Math.floor(image.height * .78);
    const band = image.height - hem;
    const step = band * scale;
    const shadow = Math.max(6, width * .14);
    const cloth = buffer(Math.ceil(width * dpr), Math.ceil(height * dpr));
    const paint = cloth.getContext('2d');
    paint.scale(dpr, dpr);
    paint.drawImage(image, 0, top, width, length);
    if (top + length < height) {
      // Reflect a lower fold band on each repeat so the edges meet at the same contour.
      for (let y = top + length, flip = true; y < height; y += step, flip = !flip) {
        paint.save();
        paint.translate(0, flip ? y + step : y);
        if (flip) paint.scale(1, -1);
        paint.drawImage(image, 0, hem, image.width, band, 0, 0, width, step);
        paint.restore();
      }
    }
    const result = buffer(Math.ceil((width + shadow * 2) * dpr), cloth.height);
    const ctx = result.getContext('2d');
    ctx.shadowColor = 'rgba(27,9,12,.72)';
    ctx.shadowBlur = shadow * dpr;
    ctx.shadowOffsetX = shadow * .42 * dpr;
    ctx.drawImage(cloth, 0, 0);
    return { image: result };
  }

  function cacheValance(image, width, height, dpr) {
    const result = buffer(width * dpr, Math.ceil(height * dpr));
    const ctx = result.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#37151b';
    ctx.fillRect(0, 0, width, height);
    if (image) {
      const tile = valanceTiles(width, height, image.width / image.height);
      // Fill the thin header above the swags with their own fabric.
      const top = height - tile.height;
      ctx.fillStyle = '#591b21';
      ctx.fillRect(0, 0, width, top + 1);
      for (let i = 0; i < tile.count; i++) {
        ctx.drawImage(image, i * tile.width, top, tile.width, tile.height);
      }
    }
    return result;
  }

  function cacheSleeves(image, shade) {
    return image && crowdCoats.map(coat => {
      const sleeve = cachedImage(image, image.width);
      const ctx = sleeve.getContext('2d');
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = coat;
      ctx.globalAlpha = .67;
      ctx.fillRect(0, 0, sleeve.width, sleeve.height);
      ctx.globalAlpha = 1 - shade;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, sleeve.width, sleeve.height);
      return sleeve;
    });
  }

  function drawSleeve(ctx, sleeve, x, y, jointX, jointY, overlap) {
    const dx = jointX - x;
    const dy = jointY - y;
    const length = Math.hypot(dx, dy) + overlap;
    const width = length * sleeve.width / sleeve.height;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(-dx, dy));
    ctx.drawImage(sleeve, -width / 2, -overlap / 2, width, length);
    ctx.restore();
  }
  const handAnchors = {
    broom: [.50, .39], trash_bag: [.50, .23], seed_cone: [.50, .70], slippers: [.50, .44],
    tea_glass: [.90, .48], tv_remote: [.36, .66], tv_remote_glue: [.36, .66],
    superglue: [.36, .62], banana_peel: [.50, .30], husks_dustpan: [.82, .22],
    sugar_bowl: [.50, .88]
  };
  const teaRim = [.375, .12];
  const thoughtTailX = .028;

  function headEffectPosition(head, width, height, side = 0) {
    if (side) {
      return {
        x: (side < 0 ? head.left : head.right) + side * (width / 2 + 2),
        y: head.top + (head.bottom - head.top) * .26
      };
    }
    return { x: head.x, y: head.top - height / 2 - 5 };
  }

  function thoughtPosition(head, width, height, facing) {
    // The last dot is at the lower left of the art. Extend the tail's diagonal to the crown.
    const gap = 5;
    const tailLead = (gap + height * .04) * .7;
    return { x: head.x + facing * (tailLead - width * thoughtTailX), y: head.top - height - gap };
  }
  const pickupContact = .25;
  const broomRestTilt = -.24;
  const broomRestBase = -.75;
  const placeContact = .37;
  const scoopStart = .95;
  const chuteGripY = H * .527;
  const chuteHatch = { x: .443, y: .503, width: .056, height: .117 };
  const wallActions = new Set(['superglue', 'kitchen_bin', 'sugar_bowl', 'tv_remote', 'wardrobe', 'curtain', 'chute']);
  const floorActions = new Set(['trash_bag', 'hallway_floor', 'slippers', 'seed_husks', 'broom_dustpan']);
  // Positions registered to the 1680 × 945 kitchen plate.
  const plateScale = W / 1680;
  const cabinet = { hingeX: ZONES[3].artX + 1024 * plateScale, top: 517 * plateScale,
    width: 155 * plateScale, height: 220 * plateScale, handleY: 573 * plateScale,
    rim: 592 * plateScale, knot: 548 * plateScale };
  const bagInBin = { x: HOTSPOTS.kitchen_bin.x, y: cabinet.knot };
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
      this.lampGlow = glow(0, 'rgba(255,209,121,.19)', 'rgba(255,209,121,0)');
      this.shadow = glow(0, 'rgba(32,18,17,.55)', 'rgba(32,18,17,0)');
      this.reset();
      this.attachNeighbour = this.drawNeighbourAttachment.bind(this);
      this.attachPlayer = this.drawPlayerAttachment.bind(this);
    }

    reset(state) {
      this.camera = state ? state.player.x : W / 2;
      this.shake = 0;
      this.hitStop = 0;
      this.gagBeat = 0;
      this.gagImpacted = false;
      this.cameraFocus = 0;
      this.idleSeconds = 0;
      this.playerHasActed = false;
      this.clock = 0;
      this.audience = 'idle';
      this.audienceTimer = 0;
      this.audienceSince = 0;
      this.effects = [];
      this.playerAction = '';
      this.actionTimer = 0;
      this.playerItem = null;
      this.playerActionTarget = null;
      this.caughtPose = null;
      this.bump = null;
      this.finalePlayer = null;
      this.cutawayFrom = null;
      this.cutawayRejoined = false;
      this.restartPlayer = false;
      this.doors = seams.map(() => root.Doors.closedDoor());
      this.previousX = state ? { tima: state.player.x, zhora: state.neighbour.x } : {};
      this.motionX = { ...this.previousX };
      this.reach = {};
      this.doorActors.tima = this.doorActors.zhora = null;
      this.doorShifts.tima = this.doorShifts.zhora = null;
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
      this.curtainWidth = Math.min(this.width * (portrait ? .064 : .106), this.height * .23);
      this.crowdHeight = Math.min(portrait ? 94 : 248, this.height * (portrait ? .18 : .226));
      this.valanceHeight = Math.min(portrait ? 52 : 101, this.height * (portrait ? .115 : .132));
      this.stageTop = this.valanceHeight;
      this.stageBottom = this.height - this.crowdHeight;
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
      this.wardrobeOpening = cacheWardrobeOpening(this.rooms.hallway);
      this.wardrobeFeatures = cacheWardrobeFeatures(layers.props.wardrobe_peek);
      // Pre-darkened copy for the face inside the gap: canvas filters are not available in every browser.
      this.wardrobeShade = layers.props.wardrobe_peek &&
        cachedImage(layers.props.wardrobe_peek, layers.props.wardrobe_peek.width, .42);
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
        for (const frontKey of ['hand_grip_front', 'hand_fist_front']) {
          if (normal[frontKey]) {
            const front = normal[frontKey];
            shaded[frontKey] = cachedImage(front, front.width, rig.parts.far_hand.shade);
          }
        }
        this.actors[id] = { normal, shaded };
        if (id === 'zhora') {
          // The far arm still draws from the original shaded sprites.
          this.zhoraCabinetSprites = {
            normal: {
              ...normal,
              upper_arm: cacheCabinetUpperArm(normal.upper_arm),
              upper_arm_fold: cacheCabinetUpperArm(normal.upper_arm_fold)
            },
            shaded
          };
        }
      }
    }

    cacheFrame() {
      if (!this.ready) return;
      const key = this.width + '/' + this.height + '/' + this.dpr + '/' + this.portrait;
      if (key === this.frameCacheKey) return;
      this.frameCacheKey = key;
      const ui = layers.ui;
      this.frameArt = {
        drape: cacheDrape(ui.curtain_drape, this.curtainWidth, this.stageBottom, this.valanceHeight * .88, this.dpr),
        valance: cacheValance(ui.curtain_swag, this.width, this.valanceHeight, this.dpr)
      };
      const canvas = buffer(this.width * this.dpr, Math.ceil(this.crowdHeight * this.dpr));
      const ctx = canvas.getContext('2d', { alpha: false });
      ctx.scale(this.dpr, this.dpr);
      const rail = ctx.createLinearGradient(0, 0, 0, this.crowdHeight);
      rail.addColorStop(0, '#3c2527');
      rail.addColorStop(.44, '#2b1a22');
      rail.addColorStop(1, '#1d131a');
      this.audienceArt = {
        canvas, ctx, rail, seats: audienceSeats(this.width, this.crowdHeight, this.portrait),
        cast: [cachedImage(ui.audience_cast, crowdCell * 4, .74), ui.audience_cast],
        chair: [cachedImage(ui.audience_seat, ui.audience_seat?.width, .69), ui.audience_seat],
        hands: [cachedImage(ui.audience_hands, ui.audience_hands?.width, .74), ui.audience_hands],
        sleeves: [cacheSleeves(ui.audience_sleeve, .74), cacheSleeves(ui.audience_sleeve, 1)],
        tick: -1, since: -1, mode: '', still: false
      };
    }

    start() {
      this.ready = true;
      this.cache();
      this.cacheFrame();
    }

    focusCamera(x, time) {
      this.focusX = x;
      this.cameraFocus = time;
    }

    triggerAudience(mode, duration) {
      this.audience = mode;
      this.audienceTimer = duration;
      this.audienceSince = this.clock;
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
        case 'cutaway_start':
          this.cutawayFrom = this.camera;
          this.cameraFocus = 0;
          break;
        case 'cutaway_end':
          this.cutawayRejoined = true;
          this.cutawayFrom = null;
          break;
        case 'action_start':
          this.actionTimer = 0;
          this.playerActionTarget = event.hotspotId;
          this.playerItem = event.hotspotId === 'kitchen_bin' ? 'banana_peel' : 'trash_bag';
          this.restartPlayer = true;
          break;
        case 'pickup':
        case 'prank_armed':
        case 'hide':
        case 'caught':
          if (state.player.action?.id === event.hotspotId &&
              (event.type === 'pickup' || event.type === 'prank_armed')) {
            if (event.type === 'prank_armed') {
              this.spawn('sparkle', event.x + 18, propY[event.hotspotId] - 22, .72, 0, -14);
            }
            break;
          }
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
      this.sampleDoorActor(tima, p, p.yielding || p.action ? null : p.targetX, playerPose === 'sneak' ? 'sneak' : 'walk');
      tima.hidden ||= Boolean(p.yielding || this.caughtPose);
      this.sampleDoorActor(zhora, n, state.finale ?
        state.finale.stage === 'think' ? n.x :
        HOTSPOTS[state.finale.stage === 'carry' || state.finale.stage === 'toss' ? 'chute' : state.finale.bagSpot].x : routine.targetX,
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
      reach.handVariant = pushing ? 'hand_open' : 'hand_fist';
      reach.handAngle = pushing ? -.88 - door.displayAmount * .18 : undefined;
      reach.seam = seam;
      reach.amount = door.displayAmount;
      const palmInset = .085;
      reach.x = position.x - (pushing ? position.dx * palmInset : 0);
      reach.y = position.y + (pushing ? 25 - position.dy * palmInset : 0);
      reach.contact = false;
      if (door.gripState !== 'released' && distance > (pushing ? 8 : 11) && door.displayAmount < .94) {
        this.prepareActor(frame, state);
        const range = frame.puppet.gripRange(side, lean, pushing, reach.handAngle, !pushing);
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

    // Once the hero has stood still (or sat in a hiding place) for a moment, the show follows the
    // neighbour. The wait also lets the audience see where the hero hid before the camera leaves.
    // Any new order (walk, action) brings the camera straight back. The opening shot stays
    // on the hero until the player has given the first order.
    watchesNeighbour(state, dt, staged = false) {
      const p = state.player;
      const busy = p.targetX !== null || p.action || p.pendingInteract || p.yielding || p.leavingFlat ||
        p.caughtEffectTimer > 0;
      if (busy) this.playerHasActed = true;
      // A staged shot (finale, gag focus, cutaway) restarts the wait, so the camera settles on the hero first.
      const held = staged || this.onboardingHoldsCamera || state.phase !== 'playing';
      this.idleSeconds = busy || held ? 0 : this.idleSeconds + dt;
      if (held) return false;
      return this.playerHasActed && this.idleSeconds >= IDLE_WATCH_SECONDS;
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
      const cutaway = state.cutaway;
      const focus = finale || this.cameraFocus > 0;
      this.scale = this.baseScale;
      const viewLeft = this.width / (2 * this.scale);
      const lookAhead = p.targetX === null || p.yielding ? 0 : Math.max(-62, Math.min(62, (p.targetX - p.x) * .28));
      const watching = this.watchesNeighbour(state, this.paused ? 0 : dt, Boolean(finale || focus || cutaway));
      const target = finale || watching ? n.x : focus ? this.focusX : p.x + lookAhead;
      const endMargin = PARTITION_WIDTH * .64;
      const minCamera = viewLeft - endMargin;
      const maxCamera = WORLD_WIDTH - viewLeft + endMargin;
      const clampCamera = x => Math.max(minCamera, Math.min(maxCamera, x));
      if (cutaway) {
        const neighbour = clampCamera(n.x);
        const player = clampCamera(p.x);
        const progress = this.reducedMotion.matches ? 1 : smooth(cutaway.timer / cutaway.duration);
        if (cutaway.phase === 'lead') {
          const from = clampCamera(this.cutawayFrom ?? this.camera);
          this.camera = from + (neighbour - from) * progress;
        } else if (cutaway.phase === 'return') {
          this.camera = neighbour + (player - neighbour) * progress;
        } else {
          this.camera = neighbour;
        }
      } else if (this.cutawayRejoined) {
        this.camera = clampCamera(p.x);
        this.cutawayRejoined = false;
      } else {
        this.camera += (clampCamera(target) - this.camera) * (1 - Math.exp(-realDt * (focus ? 12 : watching ? 3 : 8)));
      }
      this.camera = Math.max(minCamera, Math.min(maxCamera, this.camera));
      const shake = this.reducedMotion.matches ? 0 : Math.sin(this.clock * 107) * this.shake * 15;
      this.originX = this.width / 2 - this.camera * this.scale + shake;
      this.originY = this.portrait ? (this.stageTop + this.stageBottom - H * this.scale) / 2 :
        this.stageBottom - H * this.scale;

      const action = p.action?.result?.reason === 'caught' ? null : p.action;
      const walking = !cutaway && !action && p.targetX !== null && !p.yielding;
      if (!cutaway) this.actionTimer = Math.max(0, this.actionTimer - dt);
      if ((walking || p.yielding && !cutaway) && !this.caughtPose) this.actionTimer = 0;
      if (!this.actionTimer && !action) {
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
      const retreating = !cutaway && p.yielding && playerMotion.distance > .01;
      const playerPose = action ? { kitchen_bin: 'cabinet', trash_bag: 'pick_up', slippers: 'place' }[action.id] :
        this.actionTimer > 0 ? this.playerAction :
        finale ? (stagedPlayer && stagedPlayer.x !== cheerX ? 'walk' : 'cheer') :
          retreating ? 'walk' : walking ? (close ? 'sneak' : 'walk') : 'idle';
      const approachingDoor = walking && seamPositions.some(x => Math.abs(p.x - x) < 150 &&
        (p.x - x) * (p.targetX - x) < 0);
      const settling = playerPose === 'idle' && (this.tima.name !== 'idle' || this.tima.blend < 1);
      const playerDt = cutaway && !settling ? 0 : dt;
      this.tima.turn(Boolean(p.yielding) || (!walking && wallActions.has(this.playerActionTarget)), approachingDoor ? .24 : playerDt);
      this.tima.update(playerPose, bump && this.hitStop > 0 ? 0 : playerDt, this.restartPlayer, playerMotion,
        floorActions.has(this.playerActionTarget), action?.time ?? null);
      this.restartPlayer = false;

      let pose = 'idle';
      const step = logic.ROUTINE_STEPS[n.stepIndex];
      const stagedNeighbour = bump?.neighbour || n;
      const motion = this.actorMotion(stagedNeighbour, 'zhora');
      let poseTime = null;
      if (finale) {
        if (finale.stage === 'think') {
          pose = 'think';
          poseTime = finale.timer;
        } else if (finale.stage === 'toss') {
          pose = 'toss';
          poseTime = finale.timer;
        } else if (finale.stage === 'pickup' && finale.timer > 0) {
          pose = 'pick_up';
          poseTime = finale.timer;
        } else {
          pose = finale.stage === 'carry' ? 'carry_bag' : 'finale';
        }
      } else if (cutaway?.phase === 'lead') {
        if (n.gagPrankId === 'glue_on_remote') pose = 'sit_tv';
        if (n.gagPrankId === 'husks_in_sugar') pose = 'drink_tea';
        // Hold the pose he was already in, so nothing pops before the gag starts.
        if (n.gagPrankId === 'trash_in_slippers') pose = 'put_on_slippers';
        if (n.gagPrankId === 'banana_on_floor') pose = n.carryingBag ? 'carry_bag' : 'shuffle';
      } else if (cutaway?.phase === 'return') {
        pose = 'idle';
      } else if (n.noticeTimer > 0) pose = 'notice';
      else if (n.mode === 'scold') pose = bump && bump.elapsed < root.Puppet.clips.startle.duration ? 'startle' : 'scold';
      else if (n.mode === 'slip') {
        pose = 'slip';
        poseTime = cutaway?.timer ?? null;
      } else if (n.mode === 'angry') {
        pose = n.gagPrankId === 'banana_on_floor' ? 'banana_recover' : n.gagPrankId;
        poseTime = cutaway ? cutaway.timer - (pose === 'banana_recover' ? root.Puppet.clips.slip.duration : 0) : null;
      } else if (step.id === 'take_bin_bag') {
        pose = 'cabinet';
        poseTime = n.stepTimer;
      } else if (step.id === 'dump_trash' && n.stepTimer >= BAG_TIMING.dropStart &&
                 (n.carryingBag || n.cycleCount === 0) && n.stepTimer <= BAG_TIMING.dropStart + 1.2) {
        pose = 'drop_bag';
        poseTime = n.stepTimer - BAG_TIMING.dropStart;
      } else if (step.type === 'walk') pose = n.carryingBag ? 'carry_bag' : 'shuffle';
      else if (step.id === 'watch_tv') pose = 'sit_tv';
      else if (step.id === 'boil_kettle' && n.stepTimer < root.Puppet.clips.boil_kettle.duration) pose = 'boil_kettle';
      else if (step.id === 'put_on_slippers') pose = 'put_on_slippers';
      else if (step.id === 'drink_tea') pose = n.stepTimer < root.Puppet.clips.handle_sugar.duration ? 'handle_sugar' : 'drink_tea';
      this.zhora.footwear = n.wearingSlippers || pose === 'trash_in_slippers' ? 'foot' : 'foot_bare';
      this.zhora.turn(pose === 'toss', this.hitStop > 0 ? 0 : dt);
      this.zhora.update(pose, this.hitStop > 0 ? 0 : dt, false, motion, true, poseTime);
      if (bump && this.hitStop <= 0) bump.elapsed += dt;
      this.setFrameActor(this.frames.tima, stagedPlayer || this.caughtPose || p, true);
      this.setFrameActor(this.frames.zhora, stagedNeighbour, true);
      if (state.phase === 'playing' && !cutaway) this.updateDoors(state, dt, playerPose);

      if (cutaway?.phase === 'gag' && !this.gagImpacted) {
        this.gagBeat = cutaway.timer;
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

    floorPosition(x, depth) {
      return { x: this.originX + x * this.scale, y: this.originY + floorY(depth) * this.scale };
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
      if (state.phase !== 'playing' || state.finale || state.cutaway) return null;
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

    drawWardrobeHide(x, neighbourX, time) {
      const face = layers.props.wardrobe_peek;
      const opening = this.wardrobeOpening;
      const features = this.wardrobeFeatures;
      if (!opening || !features) return;
      let frame = 0;
      if (time !== null) {
        const blink = time % 3.7;
        frame = neighbourX < x ? 1 : 2;
        if (blink >= 3.27 && blink < 3.48) frame = 3;
      }
      const bob = time === null ? 0 : Math.sin(time * 4.2) * 1.7;
      const cell = face.width / 4;
      const { left, top, faceX, faceY, faceWidth, faceHeight } = wardrobe;
      const sprite = [frame * cell, 0, cell, face.height, faceX, faceY + bob, faceWidth, faceHeight];
      const ctx = this.ctx;
      ctx.save();
      ctx.translate(x - W * .7, 0);
      ctx.scale(W / 1680, H / 945);
      ctx.drawImage(opening.plate, left, top);
      ctx.save();
      ctx.clip(opening.gap);
      ctx.globalAlpha = .44;
      ctx.drawImage(this.wardrobeShade, ...sprite);
      ctx.restore();
      // Only the raised features cross the bevel and cast a shadow on the doors.
      ctx.shadowColor = 'rgba(57,25,11,.7)';
      ctx.shadowOffsetX = 1.2 * this.dpr;
      ctx.shadowOffsetY = 1.6 * this.dpr;
      ctx.shadowBlur = 4 * this.dpr;
      ctx.drawImage(features, ...sprite);
      ctx.restore();
    }

    drawCurtainHide(x, time) {
      const cloth = layers.props.curtain_bulge;
      const legs = layers.props.curtain_legs;
      if (!cloth || !legs) return;
      const ctx = this.ctx;
      const sway = time === null ? 0 : Math.sin(time * 3.8);
      const shuffle = time === null ? 0 : Math.sin(time * 2.4) ** 7;
      ctx.save();
      ctx.translate(x - W * .81, 0);
      ctx.scale(W / 1680, H / 945);
      ctx.drawImage(this.shadow, 1220, 773, 286, 38);
      const half = legs.width / 2;
      const left = Math.max(0, shuffle);
      const right = Math.max(0, -shuffle);
      ctx.drawImage(this.shadow, 1299, 806, 124, 22);
      ctx.drawImage(legs, 0, 0, half, legs.height, 1305 - 4 * left, 746 - 2 * left, 56, 76);
      ctx.drawImage(legs, half, 0, half, legs.height, 1361 + 4 * right, 746 - 2 * right, 56, 76);
      // Anchor the blend to the hanging folds and let only the hem travel.
      ctx.translate(1210, 456);
      ctx.transform(1, 0, sway * .014, 1 + sway * .008, 0, 0);
      ctx.drawImage(cloth, 0, 0, 300, 343);
      ctx.restore();
    }

    drawProps(state, lo, hi) {
      const p = state.pranks;
      const world = state.world;
      const lifting = this.tima.name === 'pick_up' && this.tima.sampleTime < pickupContact;
      const placing = this.tima.name === 'place' && this.tima.sampleTime < placeContact;
      const hideTime = this.reducedMotion.matches ? null : root.Puppet.poseTime(this.clock);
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
            if (world.bagLocation === 'landing') sprite = id;
            break;
          case 'seed_husks': if (world.landingHusksAvailable || liftingHere) sprite = 'husks_pile'; break;
          case 'slippers':
            if (world.bagLocation === 'slippers') {
              this.prop(this.bagSprite(state), x - 15, propY.slippers);
            }
            if (this.zhora.name === 'put_on_slippers' && this.slippersInHand()) break;
            if (p.trash_in_slippers.status === 'armed' && !placingHere) sprite = 'slippers_trash';
            else if (!state.neighbour.wearingSlippers || hotspotAvailable(state, id) || placingHere) sprite = id;
            break;
          case 'hallway_floor': if ((p.banana_on_floor.status === 'armed' ||
              state.cutaway?.phase === 'lead' && state.neighbour.gagPrankId === 'banana_on_floor') && !placingHere) sprite = 'banana_peel'; break;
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
            if (state.player.hiddenIn === id && this.actionTimer <= .05) this.drawWardrobeHide(x, state.neighbour.x, hideTime);
            break;
          case 'curtain':
            if (state.player.hiddenIn === id && this.actionTimer <= .05) this.drawCurtainHide(x, hideTime);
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
    }

    cabinetLeaf(amount) {
      const angle = amount * Math.PI * .61;
      return { width: cabinet.width * Math.cos(angle), rise: Math.sin(angle) * 4 };
    }

    drawCabinet(state) {
      const { ctx } = this;
      const { amount } = logic.cabinetState(state);
      const recess = layers.props.cabinet_recess;
      const leaf = layers.props.cabinet_leaf;
      if (!recess || !leaf) return;
      ctx.drawImage(recess, ZONES[3].artX + 972 * plateScale, 502 * plateScale,
        recess.width * plateScale, recess.height * plateScale);
      if (amount > 0) this.drawCabinetContents(state);
      const { width, rise } = this.cabinetLeaf(amount);
      ctx.save();
      ctx.transform(-width / leaf.width, rise / leaf.width, 0, cabinet.height / leaf.height,
        cabinet.hingeX, cabinet.top);
      ctx.translate(leaf.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(leaf, 0, 0);
      ctx.restore();
    }

    drawCabinetContents(state) {
      const { ctx } = this;
      if (state.world.bagLocation === 'bin') {
        ctx.save();
        ctx.beginPath();
        ctx.rect(bagInBin.x - 24, cabinet.top, 48, cabinet.rim - cabinet.top);
        ctx.clip();
        this.prop('trash_bag', bagInBin.x, bagInBin.y + propHeight.trash_bag * .77);
        ctx.restore();
      }
      if (!state.world.bananaTaken) {
        this.prop('banana_peel', HOTSPOTS.kitchen_bin.x + 12, cabinet.rim, ctx, 11);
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
      if (name === 'far_hand' && pose === 'sit_tv') {
        this.heldProp(this.zhora, name, ctx, sprite, 'seed_cone', 114, handAnchors.seed_cone, Math.PI / 2 + .12, false);
      }
      if (name === 'near_hand' && this.bagInHand(this.state)) {
        const scale = this.frames.zhora.scale;
        const swing = root.Puppet.clips[pose].gait ? Math.sin(this.zhora.samplePhase * 2 * Math.PI - 1) * .16 : 0;
        const liftingFromBin = pose === 'cabinet' && time < CABINET_TIMING.take + .26;
        this.heldProp(this.zhora, name, ctx, sprite, this.bagSprite(this.state), propHeight.trash_bag / scale,
          handAnchors.trash_bag, swing, true, null, liftingFromBin ? this.frames.zhora.binTransform : null);
      }
      if (name !== 'near_hand') return;
      if (pose === 'sit_tv' || pose === 'glue_on_remote') {
        const id = pose === 'sit_tv' ? 'tv_remote' : 'tv_remote_glue';
        this.heldProp(this.zhora, name, ctx, sprite, id, 78, handAnchors[id], 1.72, false);
      } else if (pose === 'drink_tea' || pose === 'husks_in_sugar') {
        this.heldProp(this.zhora, name, ctx, sprite, 'tea_glass', 92, handAnchors.tea_glass, Math.PI / 2, false, (width, height, angle) => {
          const steam = elapsed % 1.06 / 1.06;
          ctx.translate(width * (teaRim[0] - handAnchors.tea_glass[0]), height * (teaRim[1] - handAnchors.tea_glass[1]));
          ctx.rotate(-angle);
          this.effect('steam_puff', 0, -12 - steam * 22, steam, .65, ctx, 40);
        });
      } else if (pose === 'put_on_slippers' && this.slippersInHand()) {
        this.heldProp(this.zhora, name, ctx, sprite, 'slippers', 72, handAnchors.slippers, .22);
      } else if (pose === 'handle_sugar' && this.sugarInHand()) {
        this.heldProp(this.zhora, name, ctx, sprite, 'sugar_bowl', 76, handAnchors.sugar_bowl, -.08);
      }
    }

    slippersInHand() { return this.zhora.sampleTime >= .48 && this.zhora.sampleTime < 1.16; }
    sugarInHand() { return this.zhora.sampleTime >= .42 && this.zhora.sampleTime < .88; }

    bagInHand(state) { return state.world.bagLocation === 'neighbour'; }
    bagSprite(state) { return state.world.bagTorn ? 'trash_bag_torn' : 'trash_bag'; }

    heldProp(actor, name, ctx, hand, id, height, anchor, tilt, upright = true, effect, binTransform) {
      const image = layers.props[id];
      if (!image) return;
      const width = height * image.width / image.height;
      ctx.save();
      if (binTransform) {
        const handTransform = ctx.getTransform();
        ctx.setTransform(binTransform);
        ctx.beginPath();
        ctx.rect(bagInBin.x - 55, cabinet.top - 50, 110, cabinet.rim - cabinet.top + 50);
        ctx.clip();
        ctx.setTransform(handTransform);
      }
      const grip = root.Puppet.gripPoint(hand, this.itemGrip);
      ctx.translate(grip[0], grip[1]);
      const angle = actor.rearReach && name === 'near_hand' ? 0 : actor.transforms[actor.skeleton.byName[name].index].angle;
      const rotation = tilt - (upright ? angle : 0);
      ctx.rotate(rotation);
      ctx.drawImage(image, -width * anchor[0], -height * anchor[1], width, height);
      if (effect) effect(width, height, angle + rotation);
      ctx.restore();
      actor.gripFront(ctx, this.actors[actor === this.tima ? 'tima' : 'zhora'], hand,
        actor.skeleton.byName[name].part.shade);
    }

    drawPlayerAttachment(name, ctx, _elapsed, hand) {
      this.drawDoorGrip(this.frames.tima, name, ctx, hand);
      const time = this.tima.sampleTime;
      const id = this.playerItem;
      const scale = this.frames.tima.scale;
      const carrying = this.state.world.bagLocation === 'player';
      if (name === 'far_hand' && carrying && id !== 'trash_bag') {
        this.heldProp(this.tima, name, ctx, hand, 'trash_bag', propHeight.trash_bag / scale, handAnchors.trash_bag, 0);
      }
      if (name !== 'near_hand' || !id) return;
      if (id === 'trash_bag' && !carrying) return;
      if (this.tima.name === 'cabinet' && time < CABINET_TIMING.take) return;
      if (this.tima.name === 'sweep') {
        if (this.frames.tima.panLift) {
          this.heldProp(this.tima, name, ctx, hand, 'husks_dustpan', 29 / scale, handAnchors.husks_dustpan, -.10);
        }
        return;
      }
      const pickup = this.tima.name === 'pick_up';
      if (id !== 'trash_bag' && (pickup && time < pickupContact && this.playerActionTarget !== 'seed_husks' ||
          this.tima.name === 'place' && time >= placeContact)) return;
      const swing = id === 'trash_bag' && root.Puppet.clips[this.tima.name].gait
        ? Math.sin(this.tima.samplePhase * 2 * Math.PI - 1) * .14 : 0;
      let tilt = id === 'broom' ? broomRestTilt * (1 - smooth((time - pickupContact) / .2)) : swing;
      if (this.tima.name === 'place') {
        if (this.playerActionTarget === 'tv_remote') tilt = 2.05 * smooth(time / .25);
        if (this.playerActionTarget === 'sugar_bowl') tilt = -.95 * smooth(time / .23);
      }
      this.heldProp(this.tima, name, ctx, hand, id, propHeight[id] / scale, handAnchors[id], tilt);
    }

    actionReach(actor, puppet, id) {
      const time = puppet.sampleTime;
      if (puppet.name === 'toss' || puppet.name === 'inspect_chute') {
        const inspection = id === 'tima';
        const end = inspection ? .94 : .68;
        const weight = smooth((time - .10) / .22) * smooth((end - time) / .24);
        return this.setActionReach(id, HOTSPOTS.chute.x - actor.facing * (inspection && !this.playerItem ? 2 : 8),
          chuteGripY, weight, 0, -1);
      }
      if (id === 'zhora' && puppet.name === 'boil_kettle') {
        return this.setActionReach(id, kettleHandle.x, kettleHandle.y,
          smooth((time - .08) / .26) * smooth((1.24 - time) / .28), 0, -1, 'near', 'hand_fist');
      }
      if (id === 'zhora' && puppet.name === 'handle_sugar') {
        const lift = smooth((time - .42) / .19) * smooth((.88 - time) / .16);
        const reach = this.setActionReach(id, this.propX('sugar_bowl') - lift * 14,
          propY.sugar_bowl - 4 - 14 * lift,
          smooth(time / .27) * smooth((1.12 - time) / .13), 0, -1, 'near', 'hand_open');
        reach.openPalm = true;
        reach.alignHand = true;
        reach.handAngle = -1.92;
        return reach;
      }
      if (puppet.name === 'cabinet') {
        if (time >= 5 / 12 && time < 14 / 12) {
          const take = CABINET_TIMING.take;
          const lift = smooth((time - take) / .26);
          const x = bagInBin.x + (id === 'tima' ? 12 : 4);
          const y = (id === 'tima' ? cabinet.rim - 7 - lift * 30 : bagInBin.y + 8 - lift * 10);
          return this.setActionReach(id, x - lift * (id === 'tima' ? 14 : 6), y,
            smooth((time - 5 / 12) / (2 / 12)) * smooth((14 / 12 - time) / (2 / 12)), 0, -1);
        }
        // Zhora closes the leaf with the free hand while keeping the bag upright.
        const { width } = this.cabinetLeaf(logic.cabinetState(this.state).amount);
        const useFar = id === 'zhora' && this.bagInHand(this.state);
        const reach = this.setActionReach(id, cabinet.hingeX - width * .88, cabinet.handleY,
          time < CABINET_TIMING.open ? smooth(time / .15) : smooth((CABINET_TIMING.end - time) / .16),
          0, -1, useFar ? 'far' : 'near', useFar ? 'hand_open' : 'hand_fist');
        if (useFar) reach.openPalm = true;
        return reach;
      }
      const finalePickup = this.state.finale?.stage === 'pickup';
      if (id === 'zhora' && puppet.name === 'pick_up' && finalePickup) {
        const lift = smooth((time - BAG_TIMING.pickup) / .24);
        const target = this.state.finale.bagSpot;
        const x = this.propX(target) - (target === 'slippers' ? 15 : 0);
        return this.setActionReach(id, x - lift * 12,
          propY[target] - propHeight.trash_bag * .77 - lift * 42, smooth(time / .22), 0, -1);
      }
      if (id === 'zhora' && puppet.name === 'put_on_slippers') {
        const lift = smooth((time - .47) / .28) * smooth((1.2 - time) / .24);
        return this.setActionReach(id, this.propX('slippers') - 12 * lift,
          propY.slippers - propHeight.slippers * .65 - 19 * lift,
          smooth((time - .31) / .18) * smooth((1.28 - time) / .18), 0, -1, 'near', 'hand_fist');
      }
      if (id === 'zhora' && puppet.name === 'drop_bag' && this.bagInHand(this.state)) {
        return this.setActionReach(id, this.propX('trash_bag'), propY.trash_bag - propHeight.trash_bag * .77,
          smooth((time - .07) / .50), 4, -1);
      }
      const target = this.playerActionTarget;
      const item = this.playerItem;
      if (id !== 'tima' || !target || !item || puppet.name === 'sweep') return null;
      const pickup = puppet.name === 'pick_up';
      const contact = item === 'trash_bag' ? (pickup ? BAG_TIMING.pickup : BAG_TIMING.place) :
        pickup ? pickupContact : placeContact;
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
          propY[target] + broomRestBase - Math.cos(broomRestTilt) * toGrip, weight, 0, -1, 'near', 'hand_fist');
      }
      const x = this.propX(target) - (target === 'slippers' ? 15 : 0) + (anchor[0] - .5) * width * actor.facing;
      const y = pickup && target !== 'seed_husks' && target !== 'kitchen_bin'
        ? propY[target] - height * (1 - anchor[1])
        : target === 'sugar_bowl' ? propY[target] - 34 :
          target === 'tv_remote' ? propY[target] - 19 :
            target === 'slippers' ? propY[target] - height * .77 : propY[target] - 12;
      const hv = item === 'banana_peel' || item === 'superglue' ? 'hand_pinch' : item === 'trash_bag' ? 'hand_grip' : 'hand_fist';
      return this.setActionReach(id, x, y, weight, target === 'hallway_floor' || target === 'slippers' ? 7 : 0, -1, 'near', hv);
    }

    setActionReach(id, x, y, weight, lean, bend = -1, side = 'near', handVariant = 'hand_grip') {
      const reach = this.actionReaches[id];
      reach.x = x;
      reach.y = y;
      reach.weight = weight;
      reach.lean = lean;
      reach.bend = bend;
      reach.side = side;
      reach.handVariant = handVariant;
      reach.openPalm = false;
      reach.alignHand = false;
      reach.handAngle = undefined;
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
      const stoveStep = pose === 'boil_kettle' ? 6 * smooth(time / .23) * smooth((1.36 - time) / .21) : 0;
      const tableStep = rear && p && this.playerActionTarget === 'sugar_bowl'
        ? 19 * smooth(time / .25) * smooth((.60 - time) / .15) : 0;
      const baseline = y + (seat ? (seatBaseline - y) * seat.weight : 0) - stoveStep - tableStep;
      let head = null;
      let hand = null;
      if (p) {
        head = playerHeads[pose] || (state.neighbour.noticeTimer > 0 ? 'head_scared' : null);
        if (this.playerItem) {
          hand = this.playerItem === 'trash_bag' ? 'hand_grip' :
            (this.playerItem === 'banana_peel' || this.playerItem === 'superglue') ? 'hand_pinch' : 'hand_fist';
        } else if (pose === 'cheer' || pose === 'sneak') hand = 'hand_fist';
        else if (pose === 'pick_up' || pose === 'place') hand = 'hand_pinch';
      } else {
        if (pose === 'startle') head = 'head_shock';
        else if (pose === 'notice' || pose === 'glue_on_remote') head = time < .48 ? 'head_shock' : 'head_angry';
        else if (pose === 'sit_tv') head = time % 1.8 < 1.43 ? 'head_chew' : null;
        else if (pose === 'scold' || pose === 'trash_in_slippers') head = 'head_shout';
        else if (pose === 'slip' || pose === 'banana_recover') head = 'head_pain';
        else if (pose === 'husks_in_sugar') head = 'head_disgust';
        else if (pose === 'think') head = time < .45 ? 'head_sheepish' : 'head_shock';
        else if (pose === 'finale' || pose === 'toss') head = 'head_sheepish';
        if (pose === 'handle_sugar') hand = 'hand_open';
        else if (this.bagInHand(state)) hand = 'hand_grip';
        else if (pose === 'scold' || seated || pose === 'drink_tea' ||
            pose === 'husks_in_sugar' ||
            pose === 'put_on_slippers' && this.slippersInHand() ||
            pose === 'boil_kettle') hand = 'hand_fist';
      }
      if (!head && time % 3.7 > 3.55) head = 'head_blink';
      frame.baseline = baseline;
      frame.head = head;
      frame.nearHand = hand;
      frame.farHand = seated ? 'hand_fist' : p && state.world.bagLocation === 'player' &&
        this.playerItem !== 'trash_bag' ? 'hand_grip' : null;
      const atChute = pose === 'toss' || pose === 'inspect_chute';
      const floorTarget = p && ['pick_up', 'place'].includes(pose) &&
        ['trash_bag', 'hallway_floor', 'slippers', 'broom_dustpan'].includes(this.playerActionTarget);
      let facing = actor.facing;
      let x = actor.x - (atChute ? facing * (p ? 58 : 84) * smooth(puppet.turnProgress) : 0);
      if (pose === 'cabinet') {
        facing = 1;
        x -= (p ? 22 : 72) * smooth(time / .22) * smooth((CABINET_TIMING.end - time) / .18);
      } else if (pose === 'pick_up' && !p && state.finale) {
        const target = state.finale.bagSpot;
        x += (target === 'slippers' ? -15 : 0) - facing * 43 * smooth(time / .20);
      } else if (floorTarget) {
        const targetX = this.propX(this.playerActionTarget);
        facing = Math.sign(targetX - actor.x) || facing;
        const distance = this.playerActionTarget === 'broom_dustpan' ? 68 : Math.max(32, Math.min(42, Math.abs(targetX - actor.x)));
        x += (targetX - facing * distance - x) * smooth(time / .18) * smooth(((state.player.action ? state.player.action.duration - state.player.action.time : this.actionTimer) + .02) / .12);
      } else if (pose === 'drop_bag') {
        x -= facing * 51 * smooth(time / .39) * smooth((1.2 - time) / .32);
      } else if (pose === 'sweep') {
        facing = this.sweepFacing(actor);
        x += facing * 46 * smooth((time - .87) / .21) * smooth((1.43 - time) / .15);
      } else if (pose === 'boil_kettle') {
        facing = -1;
        x += 46 * smooth(time / .24) * smooth((1.36 - time) / .18);
      } else if (pose === 'handle_sugar') {
        x -= 64 * smooth(time / .20) * smooth((1.14 - time) / .17);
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
        hand = 'hand_fist';
        if (holdingBroom) farHand = 'hand_fist';
      }
      if (reach?.gripped || reach?.weight > .3 && reach !== doorReach && puppet.name !== 'toss') {
        const variant = reach.openPalm ? 'hand_open' : (reach.handVariant || 'hand_grip');
        if (reach.side === 'far') farHand = variant;
        else hand = variant;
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
      if (!p && puppet.name === 'cabinet') frame.binTransform = ctx.getTransform();
      const sprites = id === 'zhora' && puppet.name === 'cabinet' && puppet.replacement
        ? this.zhoraCabinetSprites : this.actors[id];
      puppet.drawLayout(ctx, sprites, frame.head, hand, farHand, p ? this.attachPlayer : this.attachNeighbour);
      if (p && this.state.neighbour.noticeTimer > 0) {
        const head = puppet.headBounds(frame.head);
        const progress = this.clock * 2 % 1;
        this.headEffect('sweat_drops', head, progress, 1, -1);
        this.headEffect('sweat_drops', head, progress, 1, 1);
      }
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
          panY - 14 - lift * 70, 1, 0, -1, 'near', 'hand_fist'));
        return false;
      }
      const shaftHand = -Math.PI / 2 - frame.broomTilt * facing;
      const near = this.setActionReach('tima', nearX, nearY, 1, 0, -1, 'near', 'hand_fist');
      near.alignHand = true;
      near.handAngle = shaftHand;
      const far = this.sweepFarReach;
      far.x = farX;
      far.y = farY;
      far.handVariant = 'hand_fist';
      far.alignHand = false;
      far.handAngle = undefined;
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
        for (const side of ['near', 'far']) frame.puppet.drawGripFront(ctx, this.actors.tima, side, 'hand_fist');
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
      ctx.roundRect(x - 5, y - 1.1, 10, 2.2, 1);
      ctx.clip();
      const zone = ZONES[3];
      ctx.drawImage(image, zone.artX, 0, W, H);
      ctx.restore();
      frame.puppet.drawGripFront(ctx, this.actors.zhora, 'near', 'hand_fist');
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

    headEffect(id, head, progress, alpha = 1, side = 0) {
      const image = layers.fx[id];
      if (!image) return;
      const [frames, height] = fxInfo[id];
      const width = height * image.width / (frames * image.height);
      const { x, y } = headEffectPosition(head, width, height, side);
      const { ctx } = this;
      if (side > 0) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(-1, 1);
        this.effect(id, 0, 0, progress, alpha);
        ctx.restore();
      } else this.effect(id, x, y, progress, alpha);
    }

    visibleHead(frame) {
      if (frame.visible && frame.onScreen && frame.prepared) return frame.puppet.headBounds(frame.head);
    }

    drawEffects(state, lo, hi) {
      const n = state.neighbour;
      const thinking = state.finale?.stage === 'think';
      const angry = n.mode === 'angry' || (n.mode === 'scold' && this.zhora.name !== 'startle');
      const neighbourHead = (thinking || angry || n.noticeTimer > 0) && this.visibleHead(this.frames.zhora);
      if (state.world.bagLocation === 'flight') this.drawTossedBag(n, state.finale.timer);
      if (thinking && neighbourHead) this.drawThought(neighbourHead, Math.sign(this.frames.zhora.layout.sx), state.finale.timer);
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
      if (neighbourHead) {
        if (n.noticeTimer > 0) this.headEffect('exclaim', neighbourHead, 0);
        if (angry) this.headEffect('anger_steam', neighbourHead, (this.clock * 1.6) % 1, .94);
      }
    }

    drawThought(head, facing, timer) {
      const image = layers.fx.thought_chute;
      if (!image) return;
      const time = Math.floor(timer * 12 + 1e-8) / 12;
      const pop = smooth((logic.FINALE_THINK - time) / .20);
      const scale = (.75 + .25 * smooth(time / .32)) * (.6 + .4 * pop);
      const width = 152 * scale;
      const height = width * image.height / image.width;
      const { x, y } = thoughtPosition(head, width, height, facing);
      const { ctx } = this;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(facing, 1);
      ctx.beginPath();
      const reveal = Math.min(1, (1 + Math.floor(time * 12)) / 4);
      ctx.rect(0, height * (1 - reveal), width, height * reveal);
      ctx.clip();
      ctx.globalAlpha = pop;
      ctx.drawImage(image, 0, 0, width, height);
      ctx.restore();
    }

    drawTossedBag(actor, timer) {
      const t = Math.max(0, timer - BAG_TIMING.toss) / BAG_TIMING.flight;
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
      ctx.translate(x, y);
      ctx.rotate(actor.facing * (-.15 + .9 * t));
      this.prop(this.bagSprite(this.state), 0, (1 - handAnchors.trash_bag[1]) * size, ctx, size);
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
      const w = this.width;
      const { drape, valance } = this.frameArt;
      if (drape) {
        // The stage curtains hang still; markers are drawn over them.
        const width = drape.image.width / this.dpr;
        const height = drape.image.height / this.dpr;
        ctx.drawImage(drape.image, 0, 0, width, height);
        ctx.save();
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(drape.image, 0, 0, width, height);
        ctx.restore();
      }
      ctx.drawImage(valance, 0, 0, valance.width / this.dpr, valance.height / this.dpr);
      const ui = layers.ui;
      const still = this.reducedMotion.matches;
      const lamp = still || this.clock % 2.6 < 2.25 ? ui.on_air_lamp_lit : ui.on_air_lamp;
      if (lamp) {
        const width = this.portrait ? 44 : 54;
        ctx.drawImage(lamp, (w - width) / 2, this.portrait ? 6 : 9, width, width * lamp.height / lamp.width);
      }
      this.drawAudience(still);
    }

    drawAudience(still) {
      const art = this.audienceArt;
      const mode = this.audienceTimer > 0 ? this.audience : 'idle';
      const tick = still ? 0 : root.Puppet.poseTime(this.clock);
      if (art.tick !== tick || art.mode !== mode || art.since !== this.audienceSince || art.still !== still) {
        art.tick = tick;
        art.mode = mode;
        art.since = this.audienceSince;
        art.still = still;
        this.paintAudience(art, tick, mode, still);
      }
      this.ctx.drawImage(art.canvas, 0, this.stageBottom,
        art.canvas.width / this.dpr, art.canvas.height / this.dpr);
    }

    paintAudience(art, time, mode, still) {
      const { ctx, rail } = art;
      ctx.fillStyle = rail;
      ctx.fillRect(0, 0, this.width, this.crowdHeight + 1);
      ctx.fillStyle = '#a66a48';
      ctx.fillRect(0, 0, this.width, 2);
      ctx.fillStyle = '#602f2c';
      ctx.fillRect(0, 2, this.width, 4);

      const age = still ? .72 : Math.max(0, time - this.audienceSince);
      const applause = mode === 'applause';
      const laughing = mode === 'laugh' || mode === 'big_laugh';
      const flinch = mode === 'boo' || mode === 'gasp' || mode === 'ooh';
      for (const seat of art.seats) {
        const { row, x, y, size, cast, phase, pace, shiftPeriod, travel } = seat;
        const breath = still ? 0 : Math.sin(time * pace + phase);
        const shift = still ? 0 : Math.pow(Math.max(0, Math.sin(time * 6.283 / shiftPeriod + phase)), 10);
        const direction = cast % 2 ? 1 : -1;
        let tilt = breath * .026 + shift * direction * .11;
        let bob = breath * size * .015 - shift * size * .018;
        let lean = shift * direction * size * .036;
        // Applause runs across the house. A gasp hits almost together before the seats settle.
        const local = age - travel * (flinch ? .21 : 1);
        if (local > 0 && !still) {
          if (laughing) {
            const strong = mode === 'big_laugh' ? 1.4 : 1;
            const shake = Math.sin(local * (17 + pace) + phase);
            const throwBack = cast % 3 === 0 ? Math.pow(Math.max(0, Math.sin(local * 4 + phase)), 4) : 0;
            const force = smooth(local * 8) * strong;
            bob -= (shake * .036 + throwBack * .074) * size * force;
            tilt += (shake * .053 + throwBack * direction * .15) * force;
          } else if (flinch) {
            const recoil = smooth(local * 20) * Math.exp(-local * (mode === 'boo' ? 2.4 : 3.6));
            bob -= size * .13 * recoil;
            lean -= size * .13 * recoil;
            tilt -= .32 * recoil;
            if (mode === 'boo') tilt += Math.sin(local * 15 + phase) * .1 * Math.exp(-local);
          }
        }

        const sprite = art.cast[row];
        if (sprite) {
          ctx.save();
          ctx.translate(x + lean, y + bob);
          ctx.rotate(tilt);
          if (applause && local > 0) {
            const lift = still ? .88 : smooth(local * 4) * (.73 + .27 * Math.sin(local * 5 - travel * 3));
            const clap = still ? 0 : .5 + .5 * Math.cos(local * (15 + pace) + phase);
            this.drawClappingHands(art, seat, lift, clap);
          }
          ctx.drawImage(sprite, cast % 4 * crowdCell, Math.floor(cast / 4) * crowdCell, crowdCell, crowdCell,
            -size / 2, -size, size, size);
          ctx.restore();
        }

        const chair = art.chair[row];
        if (chair) {
          const width = size * 1.04;
          ctx.drawImage(chair, x - width / 2, y - size * .28, width, width * chair.height / chair.width);
        }
      }
    }

    drawClappingHands(art, { row, y, size, cast }, lift, clap) {
      const hands = art.hands[row];
      const sleeve = art.sleeves[row]?.[cast];
      if (!hands || !sleeve) return;
      const ctx = art.ctx;
      const wristX = size * (.44 - .21 * clap);
      const wristY = -Math.min(size * (.33 + .48 * lift), y - size * .36 - 6);
      const handHeight = size * .34;
      const handWidth = handHeight * (hands.width / 2) / hands.height;
      const elbowY = -size * (.29 + .14 * lift);
      const overlap = size * .10;
      for (let side = -1; side <= 1; side += 2) {
        const elbowX = side * size * .43;
        drawSleeve(ctx, sleeve, elbowX, elbowY, side * size * .18, -size * .20, overlap);
        drawSleeve(ctx, sleeve, side * wristX, wristY, elbowX, elbowY, overlap);
        ctx.save();
        ctx.translate(side * wristX, wristY);
        ctx.scale(-side, 1);
        ctx.rotate(.13 + .66 * clap);
        ctx.drawImage(hands, cast % 2 * hands.width / 2, 0, hands.width / 2, hands.height,
          -handWidth / 2, -handHeight + size * .04, handWidth, handHeight);
        ctx.restore();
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
        if (image) {
          ctx.drawImage(image, zone.artX, 0, W, H);
          if (zone.id === 'kitchen') this.drawCabinet(state);
        }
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
      // The kettle stands behind whoever is at the stove, so its steam goes under the actors.
      if (state.world.kettleBoiling && kettleX > lo && kettleX < hi) {
        const t = (this.clock % 1.2) / 1.2;
        this.effect('steam_puff', kettleX + t * 12, H * .448 - t * 43, t, .82);
      }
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
      // Foreground art stays solid: an actor walking behind it is simply covered.
      for (const zone of ZONES) {
        if (zone.x1 < lo - 45 || zone.x0 > hi + 45) continue;
        const image = this.front[zone.id];
        if (!image) continue;
        const shift = Math.max(-8, Math.min(8, (zone.artX + W / 2 - this.camera) * .032));
        const [left, top, width, height] = foreground[zone.id][1];
        ctx.drawImage(image, zone.artX + left * W + shift, top * H, width * W, height * H);
      }
      for (const zone of ZONES) {
        if (zone.x1 < lo || zone.x0 > hi) continue;
        ctx.drawImage(this.lampGlow, zone.artX + W * .12, -48, W * .7, H * .92);
        ctx.fillStyle = 'rgba(255,230,178,.45)';
        const peekX = zone.id === 'hallway' && state.player.hiddenIn === 'wardrobe' && this.actionTimer <= .05
          ? this.propX('wardrobe') : Infinity;
        for (let i = 0; i < 12; i++) {
          const x = zone.artX + W * .18 + (i * 97 + this.clock * (3 + i % 4)) % (W * .64);
          const y = 42 + (i * 61 - this.clock * 7 % 260 + 260) % 260;
          // Keep room glints from reading as specks on the seam or Tima's face.
          const peekWidth = y >= wardrobe.top * plateScale && y <= wardrobe.bottom * plateScale
            ? wardrobe.faceWidth * plateScale / 2 : 7;
          if (Math.abs(x - peekX) < peekWidth) continue;
          ctx.fillRect(x, y, 1.9, 1.9);
        }
      }
      this.drawEffects(state, lo, hi);
      for (const seam of seams) {
        if (!this.doorVisible[seam.index]) continue;
        this.drawDoorway(seam, this.doors[seam.index], true);
      }
      if (this.bump && this.zhora.name === 'startle') {
        const head = this.visibleHead(zhora);
        if (head) this.headEffect('exclaim', head, 0);
      }
      ctx.restore();
      ctx.drawImage(this.vignette, 0, 0, w, h);
      this.drawFrame();
      if (state.phase === 'playing' && !state.finale && !state.cutaway) this.drawMarkers(state);
    }
  }

  root.GameRender = { Renderer, loadAssets, leafRegistration, displayDoorAmount, pullDoorStage, valanceTiles, audienceSeats,
    handAnchors, headEffectPosition, thoughtPosition };
})(window);
