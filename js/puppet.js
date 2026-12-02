(function (root) {
  'use strict';

  const RAD = Math.PI / 180;
  const POSE_FPS = 12; // Set to 0 for continuous body poses.
  const poseTime = (seconds, fps = POSE_FPS) => fps ? Math.floor(seconds * fps + 1e-8) / fps : seconds;
  const ease = t => t * t * (3 - 2 * t);
  const ramp = t => ease(Math.max(0, Math.min(1, t)));
  const mix = (a, b, t) => a + (b - a) * t;
  const difference = (a, b) => [a[0] - b[0], a[1] - b[1]];

  // Convex boundary of the opaque silhouette, in sprite coordinates. Using
  // the alpha edge excludes transparent padding around each clay cutout.
  function silhouette(width, height, pixels) {
    const points = [];
    for (let y = 0; y < height; y++) {
      let left = 0;
      let right = width - 1;
      while (left < width && pixels[(y * width + left) * 4 + 3] < 128) left++;
      if (left === width) continue;
      while (pixels[(y * width + right) * 4 + 3] < 128) right--;
      points.push([left, y], [left, y + 1], [right + 1, y], [right + 1, y + 1]);
    }
    points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    function half(sorted) {
      const hull = [];
      for (const p of sorted) {
        while (hull.length >= 2) {
          const [ax, ay] = difference(hull.at(-1), hull.at(-2));
          const [bx, by] = difference(p, hull.at(-1));
          if (ax * by - ay * bx > 0) break;
          hull.pop();
        }
        hull.push(p);
      }
      return hull.slice(0, -1);
    }
    return [...half(points), ...half(points.reverse())];
  }

  function lowest(points, pivot, sin, cos, out) {
    let y = -Infinity;
    let left = 0;
    let right = 0;
    for (const point of points) {
      const dx = point[0] - pivot[0];
      const dy = point[1] - pivot[1];
      const py = dx * sin + dy * cos;
      const px = dx * cos - dy * sin;
      if (py > y + 1e-8) {
        y = py;
        left = right = px;
      } else if (Math.abs(py - y) < 1e-8) {
        left = Math.min(left, px);
        right = Math.max(right, px);
      }
    }
    out.x = (left + right) / 2;
    out.y = y;
    return out;
  }

  function compile(rig, view) {
    const joints = [];
    const byName = Object.create(null);
    const rearParts = view === 'turn' ? rig.views?.back : null;
    function add(name) {
      if (byName[name]) return byName[name];
      const original = rig.parts[name];
      const rearPart = rearParts?.[name];
      const override = rig.views?.[view]?.[name];
      const part = rearPart || override ? { ...original, ...rearPart, ...override } : original;
      const parent = part.parent ? add(part.parent) : null;
      const joint = { name, part, parent, index: joints.length };
      joints.push(joint);
      byName[name] = joint;
      return joint;
    }
    Object.keys(rig.parts).forEach(add);
    for (const side of ['near', 'far']) {
      for (const [upper, lower] of [['upper_arm', 'forearm'], ['thigh', 'shin']]) {
        const first = byName[side + '_' + upper];
        const second = byName[side + '_' + lower];
        if (!first || !second) continue;
        first.seam = second;
        second.seam = second;
      }
    }
    const spriteKeys = new Map();
    for (const { part } of joints) {
      spriteKeys.set(part, part.file?.slice(0, -4));
      for (const variant of Object.values(part.variants || {})) spriteKeys.set(variant, variant.file.slice(0, -4));
    }
    return { rig, joints, byName, spriteKeys, drawOrder: joints.slice().sort((a, b) => a.part.drawOrder - b.part.drawOrder) };
  }

  function blendSocket(at, name, angle, replacements) {
    const { x, y } = at;
    for (const { art, weight, x: left, y: top, heightScale, shear } of replacements) {
      const anchor = art.anchors[name];
      if (!anchor) continue;
      at.x += (left + anchor[0] + shear * anchor[1] - x) * weight;
      at.y += (top + anchor[1] * heightScale - y) * weight;
      at.angle += (art.angle * RAD - angle) * weight;
    }
  }

  function solve(skeleton, angles, transforms = skeleton.joints.map(() => ({})), replacements) {
    for (const joint of skeleton.joints) {
      const { name, part, parent, index } = joint;
      const out = transforms[index];
      const angle = (part.rotationDeg + (angles[joint.name] || 0)) * RAD;
      if (parent) {
        const p = transforms[parent.index];
        const dx = part.attach[0] - parent.part.pivot[0];
        const dy = part.attach[1] - parent.part.pivot[1];
        out.x = p.x + dx * p.cos - dy * p.sin;
        out.y = p.y + dx * p.sin + dy * p.cos;
        out.angle = p.angle + angle;
      } else {
        out.x = skeleton.rig.rootPosition[0];
        out.y = skeleton.rig.rootPosition[1];
        out.angle = angle;
      }
      if (replacements?.length) blendSocket(out, name, out.angle - angle, replacements);
      out.cos = Math.cos(out.angle);
      out.sin = Math.sin(out.angle);
    }
    return transforms;
  }

  const channelNames = ['x', 'y', 'stretch', 'pelvis', 'torso', 'head',
    'near_thigh', 'near_shin', 'near_foot', 'far_thigh', 'far_shin', 'far_foot',
    'near_upper_arm', 'near_forearm', 'near_hand', 'far_upper_arm', 'far_forearm', 'far_hand'];

  function clip(duration, frames, loop = false) {
    return { duration, loop, frames };
  }

  const A = (upper, fore, hand = 0) => ({ near_upper_arm: upper, near_forearm: fore, near_hand: hand });
  const B = (upper, fore) => ({ far_upper_arm: upper, far_forearm: fore });
  const L = (thigh, shin, foot, farThigh, farShin, farFoot) => ({
    near_thigh: thigh, near_shin: shin, near_foot: foot,
    far_thigh: farThigh, far_shin: farShin, far_foot: farFoot
  });
  const idle = clip(3.3, [[0, {}], [.25, { torso: -2, head: 5, stretch: .012 }],
    [.62, { torso: 1, head: -5, y: 4, stretch: -.01 }], [1, {}]], true);

  function gait(duration, stride, lift, arm, lean) {
    return { ...clip(duration, [
      [0, { ...A(arm, -3), ...B(-arm, -10), torso: lean, head: -lean }],
      [.25, { ...A(0, -8), ...B(0, -8), torso: lean - 2, head: -lean }],
      [.5, { ...A(-arm, -10), ...B(arm, -3), torso: lean, head: -lean }],
      [.75, { ...A(0, -8), ...B(0, -8), torso: lean - 2, head: -lean }],
      [1, { ...A(arm, -3), ...B(-arm, -10), torso: lean, head: -lean }]
    ], true), gait: { stride, lift } };
  }

  const crouch = { ...L(-51, 78, -27, -38, 68, -30), x: -39, y: 43, torso: 41, head: -22 };
  const lift = { ...crouch, ...L(-67, 98, -31, -60, 95, -35), torso: 53, head: -28 };
  const floorPlace = { ...crouch, ...L(-85, 125, -40, -78, 116, -38), x: -53, torso: 69, head: -36 };
  const sit = { ...L(-71, 77, -6, -76, 79, -3), y: 97, torso: -7 };
  const scared = { ...A(-122, -28, 18), ...B(-111, -47), torso: -8, head: 9 };
  const hop = { ...L(-67, 80, -12, 3, 14, -15), ...A(-78, -38), ...B(58, -28), torso: -12, head: 14, y: -45 };
  const lying = { ...L(-16, 30, -16, -29, 42, -14), ...A(-58, -24), ...B(25, -45), pelvis: -84, torso: -6, head: 7, y: 174, x: -13 };
  const clips = {
    idle,
    walk: gait(.66, 86, 39, 20, 4),
    sneak: gait(.87, 78, 46, 12, 10),
    shuffle: gait(.83, 78, 30, 13, 2),
    inspect_chute: clip(.96, [[0, {}], [.5, { torso: -4 }], [1, {}]]),
    boil_kettle: clip(1.36, [[0, {}], [.30, { torso: 9, head: 11, ...A(-45, -28) }],
      [.65, { torso: 9, head: 11, ...A(-45, -28) }], [1, {}]]),
    handle_sugar: clip(1.14, [[0, {}], [.39, { torso: 9, head: 10, ...A(-45, -26) }],
      [.70, { torso: 6, head: 12, ...A(-30, -49) }], [1, {}]]),
    sweep: clip(1.42, [[0, { ...L(-17, 34, -17, -14, 30, -16), torso: 19, head: -10 }],
      [.25, { ...L(-20, 38, -18, -17, 34, -17), torso: 27, head: -14 }],
      [.54, { ...L(-21, 40, -19, -16, 33, -17), torso: 29, head: -15 }],
      [.76, { ...crouch, ...A(-35, -20) }], [1, { torso: 11, head: -6 }]]),
    pick_up: clip(.55, [[0, { torso: -5 }], [.43, { ...lift, ...A(-50, -18) }], [.62, { ...lift, ...A(-54, -19) }],
      [1, { ...A(-18, -37), head: 5 }]]),
    place: clip(.58, [[0, { torso: -6, ...A(-19, -40) }], [.53, { ...floorPlace, ...A(-51, -17) }],
      [.76, { ...floorPlace, ...A(-53, -15) }], [1, {}]]),
    hide_enter: clip(.29, [[0, {}], [.38, { ...crouch, ...A(-40, -60) }], [1, { ...crouch, ...A(-52, -40), x: 65 }]]),
    caught: clip(.74, [[0, {}], [.24, { ...scared, y: -12, stretch: .025 }], [.62, scared], [1, scared]]),
    cheer: clip(.9, [[0, crouch], [.38, { ...A(-155, -12), ...B(-160, -5), y: -57, stretch: .028 }], [.7, { ...crouch, y: 22, stretch: -.04 }], [1, { ...A(-124, -17), ...B(-138, -15) }]], true),
    sit_tv: clip(1.8, [[0, { ...sit, ...A(-48, -20), ...B(-17, -52) }], [.35, { ...sit, ...A(-53, -15), ...B(-37, -123), head: 8 }], [.55, { ...sit, ...A(-48, -20), ...B(-45, -108), head: -2 }], [1, { ...sit, ...A(-48, -20), ...B(-17, -52) }]], true),
    carry_bag: gait(.88, 74, 25, 5, -2),
    drop_bag: clip(1.2, [[0, {}], [.49, { ...lift, ...A(-24, -14) }],
      [.65, { ...lift, ...A(-29, -17) }], [1, {}]]),
    put_on_slippers: clip(1.6, [[0, {}], [.52, { ...lift, ...A(-35, -14) }],
      [.72, { ...floorPlace, ...A(-38, -14), torso: 55, head: -28 }], [1, {}]]),
    drink_tea: clip(2.25, [[0, { ...A(-20, -47) }], [.44, { ...A(-38, -121, 45), torso: -6, head: -13 }], [.66, { ...A(-39, -123, 39), head: -15 }], [1, { ...A(-20, -47) }]], true),
    notice: clip(1.5, [[0, {}], [.2, { ...A(15, -41), ...B(-24, -31), torso: -9, head: 12, stretch: .02 }], [.62, { ...A(-9, -41), torso: 8, head: 10 }], [1, { torso: 12, head: 2 }]]),
    startle: clip(.30, [[0, {}],
      [.30, { ...A(-37, -53), ...B(12, -43), torso: -13, head: 14, y: -13, stretch: .028 }],
      [.65, { ...A(-33, -69), ...B(8, -35), torso: -9, head: 10, y: -4 }],
      [1, { ...A(-28, -63), torso: -4 }]]),
    scold: clip(1.2, [[0, { torso: -4, ...A(-28, -63) }], [.27, { torso: 15, head: 9, ...A(-103, -5, 10) }], [.62, { torso: 8, head: -6, ...A(-96, -8) }], [1, { torso: 13, ...A(-94, -8) }]]),
    trash_in_slippers: clip(.84, [[0, { ...crouch, y: 14, stretch: -.025 }], [.37, hop], [.59, { ...hop, y: -31, torso: 8 }], [.83, { ...hop, y: 9, stretch: -.04 }], [1, { ...crouch, y: 14 }]], true),
    husks_in_sugar: clip(3.5, [[0, { ...A(-41, -111, 36), head: -9 }], [.08, { ...A(-48, -106, 38), torso: -19, head: -12, stretch: -.025 }], [.17, { ...A(-64, -10), ...B(44, -15), torso: 26, head: 23, stretch: .04 }], [.5, { ...A(-38, -30), torso: 13, head: -7 }], [1, { head: -9, torso: -5, ...A(-22, -48) }]]),
    glue_on_remote: clip(.71, [[0, { ...A(-66, -14), ...B(-45, -60), torso: -11, head: 16 }], [.28, { ...A(-107, -27, -20), torso: -17, head: -9 }], [.67, { ...A(-53, -18, 28), ...B(55, -38), torso: 9, head: 3 }], [1, { ...A(-66, -14), ...B(-45, -60), torso: -11, head: 16 }]], true),
    slip: clip(1, [[0, { torso: 10, y: 6 }], [.23, { ...L(-59, 22, 31, -48, 53, -5), ...A(-137, -21), ...B(-109, -39), pelvis: -31, y: -37, x: 47 }], [.47, { ...lying, pelvis: -74, y: 140, stretch: .037 }], [.58, { ...lying, y: 177, stretch: -.05 }], [.72, { ...lying, y: 155 }], [1, lying]]),
    banana_recover: clip(2.5, [[0, lying], [.35, { ...crouch, ...A(14, -32), pelvis: -20, y: 90, stretch: -.025 }], [.68, { ...A(-45, -36), torso: 8, head: -10 }], [1, {}]]),
    finale: gait(1.01, 74, 25, 6, 4),
    toss: clip(.8, [[0, { ...A(-26, -45) }], [.47, { ...A(-95, -22), torso: 9 }], [.72, { ...A(-123, -8), head: -10 }], [1, {}]])
  };

  function sample(animation, seconds, output) {
    const fraction = seconds / animation.duration;
    const t = animation.loop ? fraction % 1 : Math.min(1, fraction);
    const frames = animation.frames;
    let i = 1;
    while (frames[i][0] < t) i++;
    const [start, a] = frames[i - 1];
    const [end, b] = frames[i];
    const weight = ease((t - start) / (end - start));
    for (const key of channelNames) output[key] = (a[key] || 0) * (1 - weight) + (b[key] || 0) * weight;
  }

  function chainGeometry(upper, lower, a, b) {
    const first = Math.hypot(a[0], a[1]);
    const second = Math.hypot(b[0], b[1]);
    return { upper, lower, first, second, min: Math.abs(first - second) + .01, max: first + second - .01,
      firstAngle: Math.atan2(a[1], a[0]), secondAngle: Math.atan2(b[1], b[0]) };
  }

  function bendChain(pose, chain, base, parentAngle, x, y, bend, weight = 1) {
    const { upper, lower, first, second, min, max, firstAngle, secondAngle } = chain;
    const dx = x - base.x;
    const dy = y - base.y;
    const d = Math.max(min, Math.min(max, Math.hypot(dx, dy)));
    const direction = Math.atan2(dy, dx);
    const upperAxis = direction - bend * Math.acos((first ** 2 + d ** 2 - second ** 2) / (2 * first * d));
    const lowerAxis = direction + bend * Math.acos((second ** 2 + d ** 2 - first ** 2) / (2 * second * d));
    const upperAngle = upperAxis - firstAngle;
    const lowerAngle = lowerAxis - secondAngle;
    mixAngle(pose, upper, (upperAngle - parentAngle) / RAD, weight);
    mixAngle(pose, lower, (lowerAngle - upperAngle) / RAD, weight);
    return lowerAngle;
  }

  function mixAngle(pose, joint, angle, weight) {
    const delta = angle - joint.part.rotationDeg - pose[joint.name];
    pose[joint.name] += Math.atan2(Math.sin(delta * RAD), Math.cos(delta * RAD)) / RAD * weight;
  }

  function gripPoint(sprite, out = [0, 0]) {
    out[0] = (sprite.grip?.[0] ?? sprite.size[0] * .64) - sprite.pivot[0];
    out[1] = (sprite.grip?.[1] ?? sprite.size[1] * .51) - sprite.pivot[1];
    return out;
  }

  const bodyWindows = {
    pick_up: ['lift', .14, .50, .10], place: ['place', .19, .53, .10],
    sweep: ['scoop', .88, 1.41, .13], drop_bag: ['lift', .27, 1.10, .16],
    put_on_slippers: ['slippers', .31, 1.51, .18]
  };
  const bodyParts = new Set(['torso', 'pelvis', 'far_thigh', 'far_shin', 'far_foot',
    'near_thigh', 'near_shin', 'near_foot']);
  const reachAnchor = { size: [0, 0], pivot: [0, 0], grip: [0, 0], front: false };
  const palmCenter = { tima: [.46, .48], zhora: [.41, .48] };

  function featherElbow(ctx, width, height) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    const feather = ctx.createLinearGradient(0, 0, 0, height);
    feather.addColorStop(0, 'transparent');
    feather.addColorStop(.13, 'rgba(0,0,0,.16)');
    feather.addColorStop(.27, 'rgba(0,0,0,.88)');
    feather.addColorStop(.36, 'black');
    ctx.fillStyle = feather;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  function bodyTarget(name, time) {
    if (name === 'sit_tv' || name === 'glue_on_remote') return ['seat', 1];
    const timing = bodyWindows[name];
    if (!timing) return [];
    const [id, begin, end, blend] = timing;
    return [id, ramp((time - begin) / blend) * ramp((end - time) / blend)];
  }

  function bodyPose(actor) {
    const layers = actor.bodyWeights.filter(layer => layer.weight > 0).map(({ art, weight }) => ({ art, weight }));
    if (!layers.length) return null;
    const primary = layers.reduce((a, b) => a.weight >= b.weight ? a : b);
    return { art: primary.art, weight: primary.weight, layers };
  }

  function broomPose(x, floor, facing, seconds, unit = 1, out = {}) {
    const wave = Math.sin(seconds * 2 * Math.PI / .56);
    const finish = ease(Math.max(0, Math.min(1, (seconds - .67) / .26)));
    const park = ease(Math.max(0, Math.min(1, (seconds - .93) / .15)));
    const tilt = (.34 + .09 * wave) * (1 - finish) + .45 * finish + .92 * park;
    out.broomTilt = facing * tilt;
    out.broomHeight = 143 * unit;
    out.broomX = x + facing * ((89 + 16 * wave) * (1 - finish) + 107 * finish + 13 * park) * unit;
    out.broomY = floor + (1 - 7 * Math.sin(tilt)) * unit;
    const dx = Math.sin(out.broomTilt) * out.broomHeight;
    const dy = Math.cos(out.broomTilt) * out.broomHeight;
    out.nearX = out.broomX - dx * .94;
    out.nearY = out.broomY - dy * .94;
    out.farX = out.broomX - dx * .70;
    out.farY = out.broomY - dy * .70;
    out.panX = x + facing * 116 * unit;
    out.panY = floor + 2 * unit;
    out.panLift = seconds >= 1.08;
    out.huskTravel = ease(Math.max(0, Math.min(1, (seconds - .20) / .73)));
    return out;
  }

  // Cut both clay overlaps through the same plane. As the joint bends, the
  // plane bisects the two bones so the visible trouser piping turns with it.
  function clipSeam(ctx, joint, transforms) {
    const seam = joint.seam;
    const lower = transforms[seam.index];
    const upper = transforms[seam.parent.index];
    const delta = lower.angle - upper.angle;
    const angle = upper.angle + Math.atan2(Math.sin(delta), Math.cos(delta)) / 2;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const depth = joint === seam ? 420 : -420;
    const overlap = joint === seam ? -1.25 : 1.25;
    const x = lower.x - dy * overlap;
    const y = lower.y + dx * overlap;
    ctx.beginPath();
    ctx.moveTo(x - dx * 420, y - dy * 420);
    ctx.lineTo(x + dx * 420, y + dy * 420);
    ctx.lineTo(x + dx * 420 - dy * depth, y + dy * 420 + dx * depth);
    ctx.lineTo(x - dx * 420 - dy * depth, y - dy * 420 + dx * depth);
    ctx.closePath();
    ctx.clip();
  }

  function seamAngle(joint, transforms) {
    const { seam } = joint;
    const delta = transforms[seam.index].angle - transforms[seam.parent.index].angle;
    return Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta)));
  }

  function armGeometry(byName, side, palm) {
    const upper = byName[side + '_upper_arm'];
    const fore = byName[side + '_forearm'];
    const hand = byName[side + '_hand'];
    const a = difference(fore.part.attach, upper.part.pivot);
    const wrist = difference(hand.part.attach, fore.part.pivot);
    const grip = gripPoint(hand.part.variants.hand_grip);
    const b = [wrist[0] + grip[0], wrist[1] + grip[1]];
    const attach = difference(upper.part.attach, upper.parent.part.pivot);
    const open = hand.part.variants.hand_open || hand.part;
    const palmGrip = open && palm ? difference(open.size.map((size, i) => size * palm[i]), open.pivot) : grip;
    const palmEnd = [wrist[0] + palmGrip[0], wrist[1] + palmGrip[1]];
    return { chain: chainGeometry(upper, fore, a, b), palmChain: chainGeometry(upper, fore, a, palmEnd),
      wristChain: chainGeometry(upper, fore, a, wrist), hand, grip, palmGrip, attach };
  }

  class Actor {
    constructor(rig) {
      this.profile = compile(rig);
      this.back = rig.views?.back ? compile(rig, 'back') : this.profile;
      this.threeQuarter = rig.views?.turn ? compile(rig, 'turn') : this.back;
      this.skeleton = this.profile;
      this.transforms = this.skeleton.joints.map(() => ({}));
      this.pose = {};
      this.rearPose = {};
      this.bodyAngles = {};
      this.bodyWeights = Object.entries(rig.substitutions || {}).map(([key, art]) => ({ key, art }));
      this.replacements = [];
      this.previous = {};
      this.reachPose = {};
      this.layoutResult = {};
      this.lowestPoint = {};
      this.edge = {};
      this.shoulder = {};
      this.grip = {};
      for (const skeleton of new Set([this.profile, this.threeQuarter, this.back])) {
        const { byName } = skeleton;
        skeleton.feet = [byName.near_foot, byName.far_foot];
        skeleton.arms = byName.near_upper_arm ? {
          near: armGeometry(byName, 'near', palmCenter[rig.id]), far: armGeometry(byName, 'far', palmCenter[rig.id])
        } : null;
      }
      this.reset();
      if (rig.silhouettes) this.setArt(rig.silhouettes);
    }

    get arms() { return this.skeleton.arms; }

    turn(back, dt) {
      const delta = dt / .24;
      this.turnProgress = back ? Math.min(1, this.turnProgress + delta) : Math.max(0, this.turnProgress - delta);
      this.skeleton = this.turnProgress >= .80 ? this.back :
        this.turnProgress >= .42 ? this.threeQuarter : this.profile;
    }

    setArt(art) {
      this.art = art;
      const { byName } = this.skeleton;
      const rest = solve(this.skeleton, {});
      this.legs = ['near', 'far'].map(side => {
        const thigh = byName[side + '_thigh'];
        const shin = byName[side + '_shin'];
        const foot = byName[side + '_foot'];
        const a = difference(shin.part.attach, thigh.part.pivot);
        const b = difference(foot.part.attach, shin.part.pivot);
        const soles = Object.fromEntries([foot.part, ...Object.values(foot.part.variants || {})].map(sprite => {
          const id = sprite.file.slice(0, -4);
          return [id, lowest(art[id], sprite.pivot, 0, 1, {})];
        }));
        const chain = chainGeometry(thigh, shin, a, b);
        return { thigh, foot, chain, reach: chain.first + chain.second - 2, soles, offset: rest[foot.index].x,
          x: 0, y: 0 };
      });
    }

    reset() {
      this.turnProgress = 0;
      this.skeleton = this.profile;
      this.name = 'idle';
      this.previousName = 'idle';
      this.footwear = 'foot';
      this.time = 0;
      this.sampleTime = 0;
      this.phase = 0;
      this.samplePhase = 0;
      this.blend = 1;
      for (const layer of this.bodyWeights) layer.weight = layer.previous = 0;
      for (const key of channelNames) this.pose[key] = this.previous[key] = 0;
    }

    update(name, dt, restart = false, motion, allowBody = true) {
      const animation = clips[name];
      if (name !== this.name || restart) {
        for (const key of channelNames) this.previous[key] = this.pose[key];
        for (const layer of this.bodyWeights) layer.previous = layer.weight;
        this.previousName = this.name;
        if (!clips[this.name].gait) this.phase = 0;
        this.name = name;
        this.time = 0;
        this.blend = 0;
        this.sampleTime = -1;
        this.samplePhase = this.phase;
      }
      this.time += dt;
      const sampleTime = poseTime(this.time);
      this.blend = Math.min(1, this.blend + dt / .12);
      if (animation.gait) {
        const stride = animation.gait.stride;
        this.phase = (this.phase + (motion ? motion.distance / stride : dt / animation.duration)) % 1;
        if (sampleTime !== this.sampleTime) this.samplePhase = this.phase;
        sample(animation, this.samplePhase * animation.duration, this.pose);
      } else {
        sample(animation, sampleTime, this.pose);
      }
      this.sampleTime = sampleTime;
      const weight = ease(this.blend);
      if (this.bodyWeights.length) {
        // Use the same transition clock as the joints, with the weight at
        // interruption as the starting point for each piece of art.
        const [key, target] = allowBody ? bodyTarget(name, sampleTime) : [];
        for (const layer of this.bodyWeights) layer.weight = mix(layer.previous, layer.key === key ? target : 0, weight);
      }
      for (const key of channelNames) this.pose[key] = this.previous[key] * (1 - weight) + this.pose[key] * weight;
      // Stance constraints follow world distance on every render. The upper
      // body holds its pose between exposures, while planted soles stay put.
      if (animation.gait && this.legs && this.skeleton === this.profile) {
        this.plantFeet(animation.gait, motion?.scale || .34, ease(this.blend));
      }
    }

    plantFeet(gait, scale, weight) {
      const { rig } = this.skeleton;
      const pose = this.pose;
      solve(this.skeleton, pose, this.transforms);
      const stride = gait.stride / scale;
      let rootDrop = 0;
      for (let i = 0; i < this.legs.length; i++) {
        const leg = this.legs[i];
        const sole = leg.soles[this.footwear];
        const phase = (this.phase + i * .5) % 1;
        const swing = Math.max(0, 2 * phase - 1);
        // During stance the sole moves back by exactly the distance the
        // actor travels. During swing it returns along an elevated arc.
        const travel = phase < .5 ? stride * (.25 - phase) : stride * (ease(swing) - .5) / 2;
        const x = rig.rootPosition[0] + ((leg.offset + sole.x - rig.rootPosition[0]) * .34 / scale) + travel - sole.x;
        const lift = gait.lift * Math.sin(Math.PI * swing) ** 2;
        const hip = this.transforms[leg.thigh.index];
        const ankleY = rig.footBaselinePx - sole.y - lift;
        const descent = Math.sqrt(Math.max(1, leg.reach ** 2 - (x - hip.x) ** 2));
        rootDrop = Math.max(rootDrop, ankleY - hip.y - descent);
        leg.x = x;
        leg.y = ankleY;
      }
      rootDrop += 3;
      for (const { thigh, foot, chain, x, y } of this.legs) {
        const lower = bendChain(pose, chain, this.transforms[thigh.index],
          this.transforms[thigh.parent.index].angle, x, y - rootDrop, 1, weight);
        mixAngle(pose, foot, -lower / RAD, weight);
      }
    }

    support(body, head, nearHand, farHand) {
      const lowestPoint = this.lowestPoint;
      lowestPoint.x = this.skeleton.rig.rootPosition[0];
      lowestPoint.y = this.skeleton.rig.footBaselinePx;
      if (!this.art) return lowestPoint;
      lowestPoint.y = -Infinity;
      const joints = body ? this.skeleton.joints : this.skeleton.feet;
      for (const { part, name, index } of joints) {
        const sprite = variantOf(part, name, head, nearHand, farHand, this.footwear);
        const at = this.transforms[index];
        const edge = lowest(this.art[this.skeleton.spriteKeys.get(sprite)], sprite.pivot, at.sin, at.cos, this.edge);
        if (at.y + edge.y > lowestPoint.y) {
          lowestPoint.x = at.x + edge.x;
          lowestPoint.y = at.y + edge.y;
        }
      }
      return lowestPoint;
    }

    layout(x, y, scale, facing, head, nearHand, farHand, reach, bodyVariant, mirrorRear = false) {
      const { rig } = this.skeleton;
      const back = this.skeleton !== this.profile;
      let pose = this.pose;
      this.rearReach = null;
      this.replacement = null;
      const replacements = this.replacements;
      replacements.length = 0;
      const layers = back || !bodyVariant ? [] : bodyVariant.layers;
      if (back) {
        pose = this.rearPose;
        for (const key of channelNames) pose[key] = this.pose[key];
        for (const key of ['pelvis', 'near_thigh', 'near_shin', 'near_foot', 'far_thigh', 'far_shin', 'far_foot']) {
          pose[key] = 0;
        }
        for (const key of ['near_upper_arm', 'near_forearm', 'near_hand', 'far_upper_arm', 'far_forearm', 'far_hand']) {
          pose[key] = 0;
        }
        pose.torso *= .20;
        pose.head *= .42;
        pose.x *= .2;
      } else if (layers.some(layer => !layer.art.seat)) {
        pose = this.bodyAngles;
        for (const key of channelNames) pose[key] = this.pose[key];
        for (const { art, weight } of layers) {
          if (art.seat) continue;
          const deep = art.angle > 65;
          pose.far_upper_arm += ((deep ? -67 : -35) - this.pose.far_upper_arm) * weight;
          pose.far_forearm += ((deep ? -42 : -22) - this.pose.far_forearm) * weight;
        }
      }
      this.layoutPose = pose;
      const turn = 1 - .10 * Math.sin(Math.PI * this.turnProgress);
      const viewFacing = this.skeleton === this.back && back && !mirrorRear ? 1 : facing;
      const sx = scale * viewFacing * (1 - pose.stretch * .6) * turn;
      const sy = scale * (1 + pose.stretch);
      solve(this.skeleton, pose, this.transforms);
      const body = this.name === 'slip' || this.name === 'banana_recover';
      const support = this.support(body, head, nearHand, farHand);
      let baseline = support.y;
      if (this.name === 'slip' && this.time < .43) baseline = Math.max(baseline, rig.footBaselinePx - pose.y);
      if (this.name === 'cheer' || this.name === 'trash_in_slippers') baseline -= Math.min(0, pose.y);
      let supportX = support.x;
      if (layers.length) {
        const oldNeck = this.transforms[this.skeleton.byName.head.index];
        for (const { art, weight } of layers) {
          const { origin, anchors } = art;
          const blend = ramp(weight);
          const neckToSole = origin[1] - anchors.head[1];
          const oldHeight = (baseline - oldNeck.y) / neckToSole;
          const heightScale = mix(Math.max(.78, Math.min(1.25, oldHeight)), 1, blend);
          const neckAlignedX = mix(oldNeck.x - anchors.head[0], rig.rootPosition[0] - origin[0], blend);
          // During a seat transition, bring the shoes toward the articulated
          // stance while keeping the neck registered to the body.
          const shear = art.seat ? (support.x - neckAlignedX - art.contactX) * (1 - weight ** 2) / neckToSole : 0;
          const x = neckAlignedX - shear * anchors.head[1];
          const y = baseline - origin[1] * heightScale;
          const replacement = { art, weight, x, y, heightScale, shear };
          replacements.push(replacement);
          if (art === bodyVariant.art) this.replacement = replacement;
          supportX += (x + art.contactX + shear * origin[1] - support.x) * weight;
        }
        solve(this.skeleton, pose, this.transforms, replacements);
      }
      const tx = x + (pose.x - rig.rootPosition[0]) * sx;
      const ty = y - baseline * sy;
      const result = this.layoutResult;
      result.tx = tx;
      result.ty = ty;
      result.sx = sx;
      result.sy = sy;
      result.supportX = tx + supportX * sx;
      result.supportY = ty + support.y * sy;
      if (reach) this.applyReach(reach);
      return result;
    }

    gripRange(side, lean, openPalm = false, handAngle) {
      const arm = this.arms[side];
      const { attach } = arm;
      const chain = handAngle !== undefined ? arm.wristChain : openPalm ? arm.palmChain : arm.chain;
      const torso = this.transforms[chain.upper.parent.index];
      const angle = torso.angle + lean * RAD;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const out = this.shoulder;
      out.x = torso.x + attach[0] * cos - attach[1] * sin;
      out.y = torso.y + attach[0] * sin + attach[1] * cos;
      out.angle = angle;
      if (this.replacements.length) blendSocket(out, chain.upper.name, angle, this.replacements);
      const [gx, gy] = openPalm ? arm.palmGrip : arm.grip;
      const handCos = Math.cos(handAngle ?? 0);
      const handSin = Math.sin(handAngle ?? 0);
      out.gripX = handAngle === undefined ? 0 : gx * handCos - gy * handSin;
      out.gripY = handAngle === undefined ? 0 : gx * handSin + gy * handCos;
      out.minSquared = chain.min ** 2;
      out.maxSquared = chain.max ** 2;
      return out;
    }

    canGrip(range, x, y) {
      const { tx, ty, sx, sy } = this.layoutResult;
      const distanceSquared = ((x - tx) / sx - range.x - range.gripX) ** 2 +
        ((y - ty) / sy - range.y - range.gripY) ** 2;
      return distanceSquared >= range.minSquared && distanceSquared <= range.maxSquared;
    }

    applyReach(reach, second) {
      const { tx, ty, sx, sy } = this.layoutResult;
      const { weight, side = 'near' } = reach;
      const lean = reach.lean * weight;
      const handAngle = reach.contact ? reach.handAngle : undefined;
      const base = this.gripRange(side, lean, reach.openPalm, handAngle);
      const { chain, palmChain, wristChain, hand } = this.arms[side];
      const pose = this.reachPose;
      for (const key of channelNames) pose[key] = this.layoutPose[key];
      pose.torso += lean;
      pose.head -= lean * .55;
      const targetX = (reach.x - tx) / sx;
      const targetY = (reach.y - ty) / sy;
      const rearArt = this.skeleton === this.back && side === 'near' && this.back.rig.rearReach;
      if (rearArt) {
        if (weight >= .5 && targetX > base.x + 5) {
          this.rearReach = { art: rearArt, x: base.x, y: base.y, targetX, targetY };
        }
        return;
      }
      const arm = handAngle !== undefined ? wristChain : reach.openPalm ? palmChain : chain;
      const lowerAngle = bendChain(pose, arm, base, base.angle, targetX - base.gripX, targetY - base.gripY,
        reach.bend ?? -1, weight);
      mixAngle(pose, hand, handAngle === undefined ? 0 : (handAngle - lowerAngle) / RAD, weight);
      if (second) {
        const arm = this.arms[second.side];
        const other = this.gripRange(second.side, lean);
        bendChain(pose, arm.chain, other, other.angle, (second.x - tx) / sx, (second.y - ty) / sy,
          second.bend ?? -1, second.weight);
        mixAngle(pose, arm.hand, 0, second.weight);
      }
      solve(this.skeleton, pose, this.transforms, this.replacements);
    }

    gripPosition(layout, side, openPalm = false) {
      if (side === 'near' && this.rearReach) {
        this.grip.x = layout.tx + this.rearReach.targetX * layout.sx;
        this.grip.y = layout.ty + this.rearReach.targetY * layout.sy;
        return this.grip;
      }
      const { hand, grip, palmGrip } = this.arms[side];
      const [x, y] = openPalm ? palmGrip : grip;
      const at = this.transforms[hand.index];
      this.grip.x = layout.tx + (at.x + x * at.cos - y * at.sin) * layout.sx;
      this.grip.y = layout.ty + (at.y + x * at.sin + y * at.cos) * layout.sy;
      return this.grip;
    }

    draw(ctx, sprites, x, y, scale, facing, head, nearHand, farHand, attachments, reach, before) {
      if (!sprites) return;
      const layout = this.layout(x, y, scale, facing, head, nearHand, farHand, reach);
      if (before) before(layout);
      this.drawLayout(ctx, sprites, head, nearHand, farHand, attachments);
    }

    drawLayout(ctx, sprites, head, nearHand, farHand, attachments) {
      const { drawOrder, spriteKeys } = this.skeleton;
      const layout = this.layoutResult;
      ctx.save();
      ctx.translate(layout.tx, layout.ty);
      ctx.scale(layout.sx, layout.sy);
      for (const joint of drawOrder) {
        const { name } = joint;
        if (this.rearReach && name.startsWith('near_') && /(?:arm|hand)$/.test(name)) {
          if (name === 'near_hand') this.drawRearReach(ctx, sprites, attachments);
          continue;
        }
        if (this.replacements.length && bodyParts.has(name)) {
          if (name === 'torso') this.drawBody(ctx, sprites);
        } else {
          this.drawJoint(ctx, sprites, joint, spriteKeys, head, nearHand, farHand, attachments);
        }
      }
      ctx.restore();
    }

    drawJoint(ctx, sprites, joint, spriteKeys, head, nearHand, farHand, attachments) {
      const { part, name, index } = joint;
      const bend = joint.seam ? seamAngle(joint, this.transforms) : 0;
      const sprite = (bend >= (clips[this.name].gait ? 54 : 25) * RAD && part.variants?.fold) ||
        variantOf(part, name, head, nearHand, farHand, this.footwear);
      const image = (part.shade ? sprites.shaded : sprites.normal)[spriteKeys.get(sprite)];
      if (!image) return;
      const at = this.transforms[index];
      ctx.save();
      if (bend > .015 && joint.seam.name.endsWith('_shin')) clipSeam(ctx, joint, this.transforms);
      ctx.translate(at.x, at.y);
      ctx.rotate(at.angle);
      if (part.mirrorX) ctx.scale(-1, 1);
      ctx.drawImage(image, -sprite.pivot[0], -sprite.pivot[1], sprite.size[0], sprite.size[1]);
      if (attachments) attachments(name, ctx, this.time, sprite);
      ctx.restore();
    }

    drawBody(ctx, sprites) {
      const { drawOrder, spriteKeys, rig } = this.skeleton;
      const profileWeight = Math.max(0, 1 - this.replacements.reduce((sum, layer) => sum + layer.weight, 0));
      const drawCutout = (target, { art, x, y, heightScale, shear }) => {
        target.save();
        target.transform(1, 0, shear / heightScale, 1, x, y);
        target.drawImage(sprites.normal[art.file.slice(0, -4)], 0, 0, art.size[0], art.size[1] * heightScale);
        target.restore();
      };
      if (this.replacements[0].weight === 1) {
        drawCutout(ctx, this.replacements[0]);
        return;
      }

      // Blend the two opaque bodies before putting them over the room.
      // Source-over at fractional opacity would expose the sofa through both.
      const size = rig.heightPx;
      const left = rig.rootPosition[0] - size;
      const top = rig.rootPosition[1] - size;
      if (!this.bodyCanvas) {
        this.bodyCanvas = root.document.createElement('canvas');
        this.bodyCanvas.width = this.bodyCanvas.height = size;
      }
      const body = this.bodyCanvas.getContext('2d');
      body.clearRect(0, 0, size, size);
      body.save();
      body.scale(.5, .5);
      body.translate(-left, -top);
      if (profileWeight > 0) {
        for (const joint of drawOrder) {
          if (bodyParts.has(joint.name)) this.drawJoint(body, sprites, joint, spriteKeys);
        }
        body.globalCompositeOperation = 'destination-in';
        body.globalAlpha = profileWeight;
        body.fillRect(left, top, size * 2, size * 2);
      }
      body.globalCompositeOperation = 'lighter';
      for (const replacement of this.replacements) {
        body.globalAlpha = replacement.weight;
        drawCutout(body, replacement);
      }
      body.restore();
      ctx.drawImage(this.bodyCanvas, left, top, size * 2, size * 2);
    }

    drawRearReach(ctx, sprites, attachments) {
      const { art, x, y, targetX, targetY } = this.rearReach;
      const [gx, gy] = gripPoint(art);
      const dx = targetX - x;
      const dy = targetY - y;
      const axis = Math.atan2(gy, gx);
      const direction = Math.atan2(dy, dx);
      const length = Math.hypot(dx, dy) / Math.hypot(gx, gy);
      const width = Math.min(1, length);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(direction);
      ctx.scale(length, width);
      ctx.rotate(-axis);
      ctx.translate(-art.pivot[0], -art.pivot[1]);
      ctx.drawImage(sprites.normal[art.file.slice(0, -4)], 0, 0, ...art.size);
      if (attachments) {
        ctx.save();
        ctx.translate(...art.grip);
        ctx.rotate(axis);
        ctx.scale(1 / length, 1 / width);
        ctx.rotate(-direction);
        attachments('near_hand', ctx, this.time, reachAnchor);
        ctx.restore();
        ctx.drawImage(sprites.normal[art.front], 0, 0, ...art.size);
      }
      ctx.restore();
    }

    drawGripFront(ctx, sprites, side) {
      const { hand } = this.arms[side];
      const at = this.transforms[hand.index];
      const layout = this.layoutResult;
      ctx.save();
      ctx.translate(layout.tx + at.x * layout.sx, layout.ty + at.y * layout.sy);
      ctx.scale(layout.sx, layout.sy);
      ctx.rotate(at.angle);
      this.gripFront(ctx, sprites, hand.part.variants.hand_grip, hand.part.shade);
      ctx.restore();
    }

    gripFront(ctx, sprites, sprite, shade) {
      if (sprite.front === false) return;
      const image = (shade ? sprites.shaded : sprites.normal)[sprite.front || 'hand_grip_front'];
      if (image) ctx.drawImage(image, -sprite.pivot[0], -sprite.pivot[1], sprite.size[0], sprite.size[1]);
    }
  }

  function variantOf(part, name, head, nearHand, farHand, footwear) {
    const variant = name === 'head' ? head : name === 'near_hand' ? nearHand : name === 'far_hand' ? farHand :
      name.endsWith('_foot') ? footwear : null;
    return part.variants?.[variant] || part;
  }

  const api = { Actor, compile, solve, clips, silhouette, gripPoint, poseTime, broomPose, bodyPose, featherElbow };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Puppet = api;
})(globalThis);
