(function (root) {
  'use strict';

  const RAD = Math.PI / 180;
  const ease = t => t * t * (3 - 2 * t);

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
    return { rig, joints, byName, drawOrder: joints.slice().sort((a, b) => a.part.drawOrder - b.part.drawOrder) };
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
        [out.x, out.y] = skeleton.rig.rootPosition;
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

  function gait(duration, swing, lift, arm, lean) {
    return clip(duration, [
      [0, { ...L(-swing, 8, swing - 8, swing, 12, -swing - 18), ...A(arm, -10), ...B(-arm, -19), torso: lean, head: -lean, y: 10 }],
      [.25, { ...L(-5, 9, 0, 5, lift, -19), ...A(0, -16), ...B(0, -16), torso: lean - 3, y: -4, stretch: .018 }],
      [.5, { ...L(swing, 12, -swing - 18, -swing, 8, swing - 8), ...A(-arm, -19), ...B(arm, -10), torso: lean, head: -lean, y: 10 }],
      [.75, { ...L(5, lift, -19, -5, 9, 0), ...A(0, -16), ...B(0, -16), torso: lean - 3, y: -4, stretch: .018 }],
      [1, { ...L(-swing, 8, swing - 8, swing, 12, -swing - 18), ...A(arm, -10), ...B(-arm, -19), torso: lean, head: -lean, y: 10 }]
    ], true);
  }

  const crouch = { ...L(-35, 57, -22, -31, 58, -27), y: 60, torso: 23, head: -13 };
  const sit = { ...L(-71, 77, -6, -76, 79, -3), y: 97, torso: -7 };
  const scared = { ...A(-122, -28, 18), ...B(-111, -47), torso: -8, head: 9 };
  const hop = { ...L(-67, 80, -12, 3, 14, -15), ...A(-78, -38), ...B(58, -28), torso: -12, head: 14, y: -45 };
  const lying = { ...L(-16, 30, -16, -29, 42, -14), ...A(-58, -24), ...B(25, -45), pelvis: -84, torso: -6, head: 7, y: 174, x: -13 };
  const clips = {
    idle,
    walk: gait(.66, 25, 46, 27, 5),
    sneak: gait(.87, 33, 54, 14, 15),
    shuffle: gait(.83, 21, 30, 17, 4),
    pick_up: clip(.55, [[0, { torso: -5 }], [.48, { ...crouch, ...A(-56, -18) }], [.65, { ...crouch, ...A(-63, -19) }], [1, { ...A(-18, -37), head: 5 }]]),
    place: clip(.58, [[0, { torso: -6, ...A(-19, -40) }], [.58, { ...crouch, ...A(-61, -16) }], [.76, { ...crouch, ...A(-68, -13) }], [1, {}]]),
    hide_enter: clip(.29, [[0, {}], [.38, { ...crouch, ...A(-40, -60) }], [1, { ...crouch, ...A(-52, -40), x: 65 }]]),
    caught: clip(.74, [[0, {}], [.24, { ...scared, y: -12, stretch: .025 }], [.62, scared], [1, scared]]),
    cheer: clip(.9, [[0, crouch], [.38, { ...A(-155, -12), ...B(-160, -5), y: -57, stretch: .028 }], [.7, { ...crouch, y: 22, stretch: -.04 }], [1, { ...A(-124, -17), ...B(-138, -15) }]], true),
    sit_tv: clip(1.8, [[0, { ...sit, ...A(-48, -20), ...B(-17, -52) }], [.35, { ...sit, ...A(-53, -15), ...B(-37, -123), head: 8 }], [.55, { ...sit, ...A(-48, -20), ...B(-45, -108), head: -2 }], [1, { ...sit, ...A(-48, -20), ...B(-17, -52) }]], true),
    carry_bag: gait(.88, 18, 25, 6, -3),
    put_on_slippers: clip(1.6, [[0, {}], [.57, { ...crouch, ...A(-48, -14) }], [.78, { ...crouch, ...L(-40, 64, -25, -28, 53, -23), ...A(-48, -14) }], [1, {}]]),
    drink_tea: clip(2.25, [[0, { ...A(-20, -47) }], [.44, { ...A(-38, -121, 45), torso: -6, head: -13 }], [.66, { ...A(-39, -123, 39), head: -15 }], [1, { ...A(-20, -47) }]], true),
    notice: clip(1.5, [[0, {}], [.2, { ...A(15, -41), ...B(-24, -31), torso: -9, head: 12, stretch: .02 }], [.62, { ...A(-9, -41), torso: 8, head: 10 }], [1, { torso: 12, head: 2 }]]),
    scold: clip(1.2, [[0, { torso: -4, ...A(-28, -63) }], [.27, { torso: 15, head: 9, ...A(-103, -5, 10) }], [.62, { torso: 8, head: -6, ...A(-96, -8) }], [1, { torso: 13, ...A(-94, -8) }]]),
    trash_in_slippers: clip(.84, [[0, { ...crouch, y: 14, stretch: -.025 }], [.37, hop], [.59, { ...hop, y: -31, torso: 8 }], [.83, { ...hop, y: 9, stretch: -.04 }], [1, { ...crouch, y: 14 }]], true),
    husks_in_sugar: clip(3.5, [[0, { ...A(-41, -111, 36), head: -9 }], [.08, { ...A(-48, -106, 38), torso: -19, head: -12, stretch: -.025 }], [.17, { ...A(-64, -10), ...B(44, -15), torso: 26, head: 23, stretch: .04 }], [.5, { ...A(-38, -30), torso: 13, head: -7 }], [1, { head: -9, torso: -5, ...A(-22, -48) }]]),
    glue_on_remote: clip(.71, [[0, { ...A(-66, -14), ...B(-45, -60), torso: -11, head: 16 }], [.28, { ...A(-107, -27, -20), torso: -17, head: -9 }], [.67, { ...A(-53, -18, 28), ...B(55, -38), torso: 9, head: 3 }], [1, { ...A(-66, -14), ...B(-45, -60), torso: -11, head: 16 }]], true),
    slip: clip(1, [[0, { torso: 10, y: 6 }], [.23, { ...L(-59, 22, 31, -48, 53, -5), ...A(-137, -21), ...B(-109, -39), pelvis: -31, y: -37, x: 47 }], [.47, { ...lying, pelvis: -74, y: 140, stretch: .037 }], [.58, { ...lying, y: 177, stretch: -.05 }], [.72, { ...lying, y: 155 }], [1, lying]]),
    banana_recover: clip(2.5, [[0, lying], [.35, { ...crouch, ...A(14, -32), pelvis: -20, y: 90, stretch: -.025 }], [.68, { ...A(-45, -36), torso: 8, head: -10 }], [1, {}]]),
    finale: gait(1.01, 18, 25, 6, 8),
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

  function aimGrip(skeleton, pose, transforms, x, y, weight) {
    const { byName } = skeleton;
    const upper = byName.near_upper_arm;
    const fore = byName.near_forearm;
    const hand = byName.near_hand;
    solve(skeleton, pose, transforms);
    const shoulder = transforms[upper.index];
    const dx = x - shoulder.x;
    const dy = y - shoulder.y;
    const ux = fore.part.attach[0] - upper.part.pivot[0];
    const uy = fore.part.attach[1] - upper.part.pivot[1];
    const grip = hand.part.variants.hand_grip;
    // The closed fingers sit off the wrist axis in both of the clay hand cutouts.
    const fingerX = grip.size[0] * .64 - grip.pivot[0];
    const fingerY = grip.size[1] * .51 - grip.pivot[1];
    const fx = hand.part.attach[0] - fore.part.pivot[0] + fingerX;
    const fy = hand.part.attach[1] - fore.part.pivot[1] + fingerY;
    const first = Math.hypot(ux, uy);
    const second = Math.hypot(fx, fy);
    const distance = Math.max(Math.abs(first - second) + .01, Math.min(first + second - .01, Math.hypot(dx, dy)));
    const a = Math.atan2(dy, dx) + Math.acos((first ** 2 + distance ** 2 - second ** 2) / (2 * first * distance));
    const b = a - Math.acos((distance ** 2 - first ** 2 - second ** 2) / (2 * first * second));
    const upperAngle = a - Math.atan2(uy, ux);
    const foreAngle = b - Math.atan2(fy, fx);
    const targetUpper = (upperAngle - transforms[upper.parent.index].angle) / RAD - upper.part.rotationDeg;
    const targetFore = (foreAngle - upperAngle) / RAD - fore.part.rotationDeg;
    pose.near_upper_arm += (targetUpper - pose.near_upper_arm) * weight;
    pose.near_forearm += (targetFore - pose.near_forearm) * weight;
    pose.near_hand += (-hand.part.rotationDeg - pose.near_hand) * weight;
  }

  class Actor {
    constructor(rig) {
      this.skeleton = compile(rig);
      this.transforms = this.skeleton.joints.map(() => ({}));
      this.pose = {};
      this.previous = {};
      this.reset();
    }

    reset() {
      this.name = 'idle';
      this.time = 0;
      this.blend = 1;
      for (const key of channelNames) this.pose[key] = this.previous[key] = 0;
    }

    update(name, dt, restart = false) {
      if (name !== this.name || restart) {
        for (const key of channelNames) this.previous[key] = this.pose[key];
        this.name = name;
        this.time = 0;
        this.blend = 0;
      }
      this.time += dt;
      this.blend = Math.min(1, this.blend + dt / .12);
      sample(clips[name], this.time, this.pose);
      const weight = ease(this.blend);
      for (const key of channelNames) this.pose[key] = this.previous[key] * (1 - weight) + this.pose[key] * weight;
    }

    draw(ctx, sprites, x, y, scale, facing, head, nearHand, farHand, attachments, reach) {
      const { rig, drawOrder } = this.skeleton;
      if (!sprites) return;
      const pose = reach ? { ...this.pose } : this.pose;
      const sx = scale * facing * (1 - pose.stretch * .6);
      const sy = scale * (1 + pose.stretch);
      if (reach) {
        pose.torso += reach.lean * reach.weight;
        pose.head -= reach.lean * reach.weight * .55;
        const targetX = rig.rootPosition[0] + (reach.x - x) / sx - pose.x;
        const targetY = rig.footBaselinePx + (reach.y - y) / sy - pose.y;
        aimGrip(this.skeleton, pose, this.transforms, targetX, targetY, reach.weight);
      }
      solve(this.skeleton, pose, this.transforms);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(sx, sy);
      ctx.translate(pose.x - rig.rootPosition[0], pose.y - rig.footBaselinePx);
      for (const joint of drawOrder) {
        const { part, name, index } = joint;
        const variant = name === 'head' ? head : name === 'near_hand' ? nearHand : name === 'far_hand' ? farHand : null;
        const sprite = (variant && part.variants[variant]) || part;
        const images = part.shade ? sprites.shaded : sprites.normal;
        const image = images[sprite.file.slice(0, -4)];
        if (!image) continue;
        const at = this.transforms[index];
        ctx.save();
        ctx.translate(at.x, at.y);
        ctx.rotate(at.angle);
        ctx.drawImage(image, -sprite.pivot[0], -sprite.pivot[1], sprite.size[0], sprite.size[1]);
        if (attachments) attachments(name, ctx, this.time);
        ctx.restore();
      }
      ctx.restore();
    }
  }

  const api = { Actor, compile, solve };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Puppet = api;
})(globalThis);
