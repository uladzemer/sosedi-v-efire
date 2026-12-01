(function (root) {
  'use strict';

  const RAD = Math.PI / 180;
  const ease = t => t * t * (3 - 2 * t);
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

  function compile(rig) {
    const joints = [];
    const byName = Object.create(null);
    function add(name) {
      if (byName[name]) return byName[name];
      const part = rig.parts[name];
      const parent = part.parent ? add(part.parent) : null;
      const joint = { name, part, parent, index: joints.length };
      joints.push(joint);
      byName[name] = joint;
      return joint;
    }
    Object.keys(rig.parts).forEach(add);
    const spriteKeys = new Map();
    for (const { part } of joints) {
      spriteKeys.set(part, part.file?.slice(0, -4));
      for (const variant of Object.values(part.variants || {})) spriteKeys.set(variant, variant.file.slice(0, -4));
    }
    return { rig, joints, byName, spriteKeys, drawOrder: joints.slice().sort((a, b) => a.part.drawOrder - b.part.drawOrder) };
  }

  function solve(skeleton, angles, transforms = skeleton.joints.map(() => ({}))) {
    for (const joint of skeleton.joints) {
      const { part, parent, index } = joint;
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

  const crouch = { ...L(-35, 57, -22, -31, 58, -27), y: 60, torso: 23, head: -13 };
  const sit = { ...L(-71, 77, -6, -76, 79, -3), y: 97, torso: -7 };
  const scared = { ...A(-122, -28, 18), ...B(-111, -47), torso: -8, head: 9 };
  const hop = { ...L(-67, 80, -12, 3, 14, -15), ...A(-78, -38), ...B(58, -28), torso: -12, head: 14, y: -45 };
  const lying = { ...L(-16, 30, -16, -29, 42, -14), ...A(-58, -24), ...B(25, -45), pelvis: -84, torso: -6, head: 7, y: 174, x: -13 };
  const clips = {
    idle,
    walk: gait(.66, 86, 39, 20, 4),
    sneak: gait(.87, 78, 46, 12, 10),
    shuffle: gait(.83, 78, 30, 13, 2),
    pick_up: clip(.55, [[0, { torso: -5 }], [.48, { ...crouch, ...A(-56, -18) }], [.65, { ...crouch, ...A(-63, -19) }], [1, { ...A(-18, -37), head: 5 }]]),
    place: clip(.58, [[0, { torso: -6, ...A(-19, -40) }], [.58, { ...crouch, ...A(-61, -16) }], [.76, { ...crouch, ...A(-68, -13) }], [1, {}]]),
    hide_enter: clip(.29, [[0, {}], [.38, { ...crouch, ...A(-40, -60) }], [1, { ...crouch, ...A(-52, -40), x: 65 }]]),
    caught: clip(.74, [[0, {}], [.24, { ...scared, y: -12, stretch: .025 }], [.62, scared], [1, scared]]),
    cheer: clip(.9, [[0, crouch], [.38, { ...A(-155, -12), ...B(-160, -5), y: -57, stretch: .028 }], [.7, { ...crouch, y: 22, stretch: -.04 }], [1, { ...A(-124, -17), ...B(-138, -15) }]], true),
    sit_tv: clip(1.8, [[0, { ...sit, ...A(-48, -20), ...B(-17, -52) }], [.35, { ...sit, ...A(-53, -15), ...B(-37, -123), head: 8 }], [.55, { ...sit, ...A(-48, -20), ...B(-45, -108), head: -2 }], [1, { ...sit, ...A(-48, -20), ...B(-17, -52) }]], true),
    carry_bag: gait(.88, 74, 25, 5, -2),
    drop_bag: clip(1.2, [[0, {}], [.52, { ...crouch, ...A(14, -12), torso: 42, head: -21 }],
      [.65, { ...crouch, ...A(10, -17), torso: 41, head: -20 }], [1, {}]]),
    put_on_slippers: clip(1.6, [[0, {}], [.57, { ...crouch, ...A(-48, -14) }], [.78, { ...crouch, ...L(-40, 64, -25, -28, 53, -23), ...A(-48, -14) }], [1, {}]]),
    drink_tea: clip(2.25, [[0, { ...A(-20, -47) }], [.44, { ...A(-38, -121, 45), torso: -6, head: -13 }], [.66, { ...A(-39, -123, 39), head: -15 }], [1, { ...A(-20, -47) }]], true),
    notice: clip(1.5, [[0, {}], [.2, { ...A(15, -41), ...B(-24, -31), torso: -9, head: 12, stretch: .02 }], [.62, { ...A(-9, -41), torso: 8, head: 10 }], [1, { torso: 12, head: 2 }]]),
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
    out[0] = sprite.size[0] * .64 - sprite.pivot[0];
    out[1] = sprite.size[1] * .51 - sprite.pivot[1];
    return out;
  }

  function armGeometry(byName, side) {
    const upper = byName[side + '_upper_arm'];
    const fore = byName[side + '_forearm'];
    const hand = byName[side + '_hand'];
    const a = difference(fore.part.attach, upper.part.pivot);
    const wrist = difference(hand.part.attach, fore.part.pivot);
    const grip = gripPoint(hand.part.variants.hand_grip);
    const b = [wrist[0] + grip[0], wrist[1] + grip[1]];
    const attach = difference(upper.part.attach, upper.parent.part.pivot);
    return { chain: chainGeometry(upper, fore, a, b), hand, grip, attach };
  }

  class Actor {
    constructor(rig) {
      this.skeleton = compile(rig);
      this.transforms = this.skeleton.joints.map(() => ({}));
      this.pose = {};
      this.previous = {};
      this.reachPose = {};
      this.layoutResult = {};
      this.lowestPoint = {};
      this.edge = {};
      this.shoulder = {};
      this.grip = {};
      const { byName } = this.skeleton;
      this.arms = byName.near_upper_arm ? {
        near: armGeometry(byName, 'near'), far: armGeometry(byName, 'far')
      } : null;
      this.reset();
      if (rig.silhouettes) this.setArt(rig.silhouettes);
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
      this.feet = this.legs.map(leg => leg.foot);
    }

    reset() {
      this.name = 'idle';
      this.previousName = 'idle';
      this.footwear = 'foot';
      this.time = 0;
      this.phase = 0;
      this.blend = 1;
      for (const key of channelNames) this.pose[key] = this.previous[key] = 0;
    }

    update(name, dt, restart = false, motion) {
      const animation = clips[name];
      if (name !== this.name || restart) {
        for (const key of channelNames) this.previous[key] = this.pose[key];
        this.previousName = this.name;
        if (!clips[this.name].gait) this.phase = 0;
        this.name = name;
        this.time = 0;
        this.blend = 0;
      }
      this.time += dt;
      this.blend = Math.min(1, this.blend + dt / .12);
      if (animation.gait) {
        const stride = animation.gait.stride;
        this.phase = (this.phase + (motion ? motion.distance / stride : dt / animation.duration)) % 1;
        sample(animation, this.phase * animation.duration, this.pose);
        if (this.legs) this.plantFeet(animation.gait, motion?.scale || .34);
      } else {
        sample(animation, this.time, this.pose);
      }
      const weight = ease(this.blend);
      for (const key of channelNames) this.pose[key] = this.previous[key] * (1 - weight) + this.pose[key] * weight;
    }

    plantFeet(gait, scale) {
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
          this.transforms[thigh.parent.index].angle, x, y - rootDrop, 1);
        mixAngle(pose, foot, -lower / RAD, 1);
      }
    }

    support(body, head, nearHand, farHand) {
      const lowestPoint = this.lowestPoint;
      lowestPoint.x = this.skeleton.rig.rootPosition[0];
      lowestPoint.y = this.skeleton.rig.footBaselinePx;
      if (!this.art) return lowestPoint;
      lowestPoint.y = -Infinity;
      const joints = body ? this.skeleton.joints : this.feet;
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

    layout(x, y, scale, facing, head, nearHand, farHand, reach) {
      const { rig } = this.skeleton;
      const pose = this.pose;
      const sx = scale * facing * (1 - pose.stretch * .6);
      const sy = scale * (1 + pose.stretch);
      solve(this.skeleton, pose, this.transforms);
      const body = this.name === 'slip' || this.name === 'banana_recover';
      const support = this.support(body, head, nearHand, farHand);
      let baseline = support.y;
      if (this.name === 'slip' && this.time < .43) baseline = Math.max(baseline, rig.footBaselinePx - pose.y);
      if (this.name === 'cheer' || this.name === 'trash_in_slippers') baseline -= Math.min(0, pose.y);
      const tx = x + (pose.x - rig.rootPosition[0]) * sx;
      const ty = y - baseline * sy;
      const result = this.layoutResult;
      result.tx = tx;
      result.ty = ty;
      result.sx = sx;
      result.sy = sy;
      result.supportX = tx + support.x * sx;
      result.supportY = ty + support.y * sy;
      if (reach) this.applyReach(reach);
      return result;
    }

    gripRange(side, lean) {
      const { chain, attach } = this.arms[side];
      const torso = this.transforms[chain.upper.parent.index];
      const angle = torso.angle + lean * RAD;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const out = this.shoulder;
      out.x = torso.x + attach[0] * cos - attach[1] * sin;
      out.y = torso.y + attach[0] * sin + attach[1] * cos;
      out.angle = angle;
      out.minSquared = chain.min ** 2;
      out.maxSquared = chain.max ** 2;
      return out;
    }

    canGrip(range, x, y) {
      const { tx, ty, sx, sy } = this.layoutResult;
      const distanceSquared = ((x - tx) / sx - range.x) ** 2 + ((y - ty) / sy - range.y) ** 2;
      return distanceSquared >= range.minSquared && distanceSquared <= range.maxSquared;
    }

    applyReach(reach) {
      const { tx, ty, sx, sy } = this.layoutResult;
      const { weight, side = 'near' } = reach;
      const lean = reach.lean * weight;
      const base = this.gripRange(side, lean);
      const { chain, hand } = this.arms[side];
      const pose = this.reachPose;
      for (const key of channelNames) pose[key] = this.pose[key];
      pose.torso += lean;
      pose.head -= lean * .55;
      bendChain(pose, chain, base, base.angle, (reach.x - tx) / sx, (reach.y - ty) / sy, -1, weight);
      mixAngle(pose, hand, 0, weight);
      solve(this.skeleton, pose, this.transforms);
    }

    gripPosition(layout, side) {
      const { hand, grip: [x, y] } = this.arms[side];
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
        const { part, name, index } = joint;
        const sprite = variantOf(part, name, head, nearHand, farHand, this.footwear);
        const images = part.shade ? sprites.shaded : sprites.normal;
        const image = images[spriteKeys.get(sprite)];
        if (!image) continue;
        const at = this.transforms[index];
        ctx.save();
        ctx.translate(at.x, at.y);
        ctx.rotate(at.angle);
        ctx.drawImage(image, -sprite.pivot[0], -sprite.pivot[1], sprite.size[0], sprite.size[1]);
        if (attachments) attachments(name, ctx, this.time, sprite);
        ctx.restore();
      }
      ctx.restore();
    }
  }

  function variantOf(part, name, head, nearHand, farHand, footwear) {
    const variant = name === 'head' ? head : name === 'near_hand' ? nearHand : name === 'far_hand' ? farHand :
      name.endsWith('_foot') ? footwear : null;
    return part.variants?.[variant] || part;
  }

  const api = { Actor, compile, solve, clips, silhouette, gripPoint };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Puppet = api;
})(globalThis);
