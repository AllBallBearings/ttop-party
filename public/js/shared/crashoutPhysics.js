import { cityLots, MAX_EVENTS, EFFECT_LIFE } from './crashoutScene.js';
import { cars, courses, elevation } from './crashoutCourses.js';

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const wrap = v => v - 68 * Math.floor((v + 34) / 68);
const grade = (course, z) => elevation(course, z + .5) - elevation(course, z - .5);

export function launchQuality(meter) {
  if (meter < .8) return .25 + .55 * meter / .8;
  if (meter <= .95) return 1;
  return .8 - 10 * (meter - .95);
}

function accelerate(spec, speed, slope, boost, brake, dt) {
  const limit = spec.top * (boost ? 1.42 : 1) + 15 * clamp(-slope / .25, 0, 1);
  const motor = speed < limit ? spec.motor * (boost ? 2 : 1) / spec.mass : -.22 * (speed - limit);
  return Math.max(0, speed + dt * ((brake ? -14 : motor) - 9.81 * slope / Math.hypot(1, slope) - .06 * speed));
}

// Re-run the same longitudinal model at a coarser step to keep the lanes timed
// to the approach even after a poor start or a mid-run boost.
function eta(course, spec, z, speed, boost) {
  const dt = 1 / 30;
  let t = 0;
  while (z < 0 && t < 20) {
    const slope = course ? grade(course, z) : 0;
    speed = accelerate(spec, speed, slope, boost > t, false, dt);
    z += speed * dt / Math.hypot(1, slope);
    t += dt;
  }
  return t;
}
const designArrival = eta(null, cars[0], -22, 5, 1.3);

function body(id, spec, x, z, yaw) {
  return { id, spec, x, z, yaw, y: 0, vx: 0, vz: 0, vy: 0, spin: 0, crush: 0, dent: 0, points: 0, hidden: false };
}

// Separating axis test on the two oriented chassis. Return the shortest
// separation vector's direction (a to b) and penetration in metres.
function contact(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  if (Math.abs(dx) > 9 || Math.abs(dz) > 9 || (b.height ? a.y > b.height : Math.abs(a.y - b.y) > 1.65)) return;
  let depth = Infinity, nx, nz;
  for (const car of [a, b]) {
    const other = car === a ? b : a;
    const c = Math.abs(Math.cos(car.yaw - other.yaw)), s = Math.abs(Math.sin(car.yaw - other.yaw));
    for (const side of [false, true]) {
      const angle = car.yaw + (side ? Math.PI / 2 : 0);
      const x = Math.sin(angle), z = Math.cos(angle);
      const size = side ? car.spec.width + c * other.spec.width + s * other.spec.length
        : car.spec.length + c * other.spec.length + s * other.spec.width;
      const dot = dx * x + dz * z;
      const overlap = size / 2 - Math.abs(dot);
      if (overlap <= 0) return;
      if (overlap < depth) {
        depth = overlap;
        nx = dot < 0 ? -x : x;
        nz = dot < 0 ? -z : z;
      }
    }
  }
  return { nx, nz, depth };
}

export class CrashRun {
  constructor(course, car) {
    this.course = course;
    this.player = body(0, cars[car], 1.5, course.start, 0);
    this.player.y = elevation(course, course.start);
    this.bodies = [this.player, ...course.traffic.map((lane, i) => ({
      ...body(i + 1, lane.spec, lane.coord, lane.coord, lane.axis === 'x' ? Math.sign(lane.speed) * Math.PI / 2 : Math.PI),
      lane,
    }))];
    this.trafficTime = designArrival - eta(course, this.player.spec, course.start, 5, 1.3);
    this.placeTraffic();
    this.locked = true;
    this.time = this.speed = this.stall = this.quality = 0;
    this.crashTime = null;
    this.score = this.bonus = this.chain = this.charge = this.breakers = this.after = 0;
    this.boost = 3.2;
    this.contacts = new Map();
    this.lots = cityLots(courses.indexOf(course));
    this.buildings = this.lots.map(() => 0);
    this.eventId = 0;
    this.events = [];
    this.targetDown = false;
  }

  placeTraffic() {
    for (const b of this.bodies) {
      if (!b.lane || b.points) continue;
      const { axis, speed, along } = b.lane;
      b[axis] = wrap(along + speed * this.trafficTime);
      b['v' + axis] = speed;
      b.hidden = Math.abs(b[axis]) > 25.2;
    }
  }

  launch(meter) {
    this.quality = launchQuality(meter);
    this.speed = 1 + 4 * this.quality;
    this.freeBoost = this.quality === 1 ? 1.3 : 0;
    if (this.freeBoost) this.award(2500);
  }

  drive(dt, input) {
    const p = this.player;
    const slope = grade(this.course, p.z);
    this.boosting = this.freeBoost > 0 || (input.shoot && this.boost > 0 && !input.jump);
    if (this.freeBoost > 0) this.freeBoost = Math.max(0, this.freeBoost - dt);
    else if (this.boosting) this.boost = Math.max(0, this.boost - dt);
    this.speed = accelerate(p.spec, this.speed, slope, this.boosting, input.jump, dt);
    p.yaw += (input.stickX * .34 - p.yaw) * Math.min(1, dt * 6);
    p.vx = this.speed * Math.sin(p.yaw);
    p.vz = this.speed * Math.cos(p.yaw) / Math.hypot(1, slope);
    const prev = p.z;
    p.z += p.vz * dt;
    p.x += p.vx * dt;
    if (p.z < -6 && Math.abs(p.x) > 4) {
      p.x = Math.sign(p.x) * 4;
      p.yaw *= .5;
    }
    const ramp = this.course.ramp;
    if (ramp && prev <= ramp[0] + ramp[1] && p.z > ramp[0] + ramp[1]) p.vy = 2 * ramp[2] / ramp[1] * this.speed;
    p.vy -= 9.81 * dt;
    const road = elevation(this.course, p.z);
    p.y = Math.max(road, p.y + p.vy * dt);
    if (p.y === road) p.vy = Math.min(0, slope * p.vz);
    if (this.locked) {
      const remaining = eta(this.course, p.spec, p.z, this.speed, this.freeBoost + (input.shoot ? this.boost : 0));
      this.trafficTime += clamp(designArrival - remaining - this.trafficTime, -dt, dt * .65);
      this.locked = remaining > 1.2 && p.z < -30;
    }
    this.stall = this.speed < .7 ? this.stall + dt : 0;
    if (p.z > 24.4 || this.stall > 2.5 || this.time > 18 || (p.z > 6 && Math.abs(p.x) > 5)) this.crash();
  }

  crash() {
    this.crashTime = 0;
    this.lastScore = this.time;
    this.slow = 1.5;
    this.after = 3.6;
    this.charge = .15 + .35 * this.boost / 3.2;
    this.boosting = false;
  }

  award(amount) {
    this.score += amount;
    this.bonus += amount;
    this.lastScore = this.time;
  }

  damage(b, base) {
    if (!b.id || b.points >= b.spec.cap) return;
    if (!b.points) {
      this.chain++;
      this.charge += b.spec.charge;
      this.after = Math.min(3.6, this.after + .432);
      if (b.lane.target) {
        this.targetDown = true;
        this.charge += .25;
        this.award(25000);
      }
    }
    const points = Math.min(b.spec.cap - b.points, Math.round(base) + (this.chain - 1) * 225);
    b.points += points;
    this.score += points;
    this.lastScore = this.time;
    this.charge = Math.min(1, this.charge + points / 160000);
  }

  // A short, bounded list of active cues travels with each snapshot.
  // Positive size = blast radius, zero = metal, negative = masonry.
  impact(x, y, z, size, power) {
    const round = v => Math.round(v * 100) / 100;
    if (this.events.length >= MAX_EVENTS) {
      const i = this.events.findIndex(e => e[5] <= 0);
      this.events.splice(Math.max(0, i), 1);
    }
    this.events.push([++this.eventId, round(this.time), round(x), round(y), round(z), round(size), round(power)]);
  }

  dent(b, nx, nz, power) {
    b.crush = Math.min(1, b.crush + power * (1 - .65 * b.crush));
    // Local impact direction, independent of the wreck's subsequent spin.
    if (power > (b.peak || 0)) {
      b.peak = power;
      b.dent = Math.atan2(nx, nz) - b.yaw;
    }
  }

  blast(source, radius, strength) {
    this.impact(source.x, source.y + .65, source.z, radius, 1);
    this.dent(source, 0, 1, .5);
    let hits = 0;
    for (const b of this.bodies) {
      if (b === source || b.hidden) continue;
      const dx = b.x - source.x, dz = b.z - source.z;
      const dist = Math.max(.1, Math.hypot(dx, dz, b.y - source.y));
      const falloff = 1 - dist / radius;
      if (falloff <= 0) continue;
      const kick = strength * 15 * falloff;
      this.dent(b, -dx, -dz, .55 * falloff);
      b.vx += kick * dx / dist;
      b.vz += kick * dz / dist;
      b.vy += kick * .48;
      b.spin += (b.id % 2 ? 1 : -1) * kick * .28;
      if (b.id) {
        this.damage(b, (900 + 2900 * falloff) * (1 + strength));
        hits++;
      }
    }
    return hits;
  }

  crashbreak() {
    if (this.crashTime === null || this.charge < .12 || this.time < this.nextBlast) return;
    const charge = this.charge;
    this.nextBlast = this.time + .25;
    this.breakers++;
    this.charge = 0;
    const hits = this.blast(this.player, 6 + 11 * charge, .55 + .9 * charge);
    this.player.vy = 6;
    if (hits >= 3) this.award(hits * 1500);
    this.after = Math.max(this.after, 1.44);
    this.lastScore = this.time;
  }

  collide(a, b) {
    if (a.hidden || b.hidden || (a.id && !a.points && !b.points)) return;
    const hit = contact(a, b);
    if (!hit) return;
    const { nx, nz, depth } = hit;
    const speed = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
    const reduced = 1 / (1 / a.spec.mass + 1 / b.spec.mass);
    const impulse = Math.max(0, 1.42 * speed * reduced / 1000);
    if (impulse >= 1.8 && speed >= 1.4) {
      if (this.crashTime === null) this.crash();
      const key = a.id * 100 + b.id;
      if (!this.contacts.has(key) || this.time - this.contacts.get(key) >= .4) {
        this.contacts.set(key, this.time);
        const target = !a.id || !b.points ? b : a;
        this.damage(target, impulse * 58 + speed * 125);
        const power = clamp(impulse / 22, .16, 1);
        this.dent(a, nx, nz, power);
        this.dent(b, -nx, -nz, power);
        this.impact((a.x + b.x) / 2, Math.max(a.y, b.y) + .65, (a.z + b.z) / 2, 0, power);
        if (target.spec.model === 'Tanker' && !target.exploded && (impulse >= 14 || target.points >= 3000)) {
          target.exploded = true;
          this.award(12000 + 2000 * this.blast(target, 10, 1.15));
          this.charge = Math.min(1, this.charge + .3);
        }
      }
    }
    for (const car of [a, b]) {
      const sign = car === a ? -1 : 1;
      const push = sign * impulse * 1000 / car.spec.mass;
      car.x += sign * nx * depth * reduced / car.spec.mass;
      car.z += sign * nz * depth * reduced / car.spec.mass;
      car.vx += nx * push;
      car.vz += nz * push;
      car.spin += clamp((nx * (a.z - b.z) - nz * (a.x - b.x)) * push * .13, -5, 5);
      if (speed > 14) car.vy = Math.max(car.vy, Math.abs(push) * .16);
    }
  }

  aftertouch(dt, { moveX, moveZ }) {
    const mag = Math.hypot(moveX, moveZ);
    if (mag < .12 || this.after <= 0) return;
    const p = this.player;
    this.after = Math.max(0, this.after - dt * Math.min(mag, 1));
    const shove = (this.slow > 0 ? 1.9 : 1) * (30 - Math.min(9, Math.hypot(p.vx, p.vz) * .75));
    p.vx += moveX * shove * dt / Math.max(1, mag);
    p.vz -= moveZ * shove * dt / Math.max(1, mag);
  }

  slide(b, dt) {
    const drag = Math.exp(-(b.y > 0 ? .25 : 1.22) * dt);
    b.vx *= drag;
    b.vz *= drag;
    b.spin *= drag;
    b.yaw += b.spin * dt;
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    b.vy -= 15 * dt;
    const ground = elevation(this.course, b.z);
    b.y = Math.max(ground, b.y + b.vy * dt);
    if (b.y === ground) b.vy = b.vy < -3 ? -b.vy * .28 : 0;
    if (Math.abs(b.x) > 24.4 && b.x * b.vx > 0) b.vx *= -.45;
    if (b.z > 24.4 && b.vz > 0) b.vz *= -.45;
    this.hitBuildings(b);
  }

  // Resolve wrecks against the actual lots rather than a square corner
  // boundary. Walls cost momentum but never award collision points.
  hitBuildings(b) {
    if (Math.abs(b.x) < 3 || Math.abs(b.z) < 3) return;
    for (let i = 0; i < this.lots.length; i++) {
      const lot = this.lots[i];
      const hit = contact(b, lot);
      if (!hit) continue;
      const { nx, nz, depth } = hit;
      b.x -= nx * depth;
      b.z -= nz * depth;
      const speed = b.vx * nx + b.vz * nz;
      if (speed <= 0) continue;
      b.vx -= 1.45 * nx * speed;
      b.vz -= 1.45 * nz * speed;
      if (speed < 2) continue;
      const power = clamp(speed * b.spec.mass / 19000, .15, 1);
      this.dent(b, nx, nz, power);
      this.buildings[i] = Math.min(1, this.buildings[i] + power);
      const x = clamp(b.x, lot.x - lot.spec.width / 2, lot.x + lot.spec.width / 2);
      const z = clamp(b.z, lot.z - lot.spec.length / 2, lot.z + lot.spec.length / 2);
      this.impact(x, b.y + .6, z, -1, power);
    }
  }

  step(realDt, input) {
    const dt = this.slow > 0 ? realDt * .3 : realDt;
    this.time += dt;
    while (this.events.length && this.time - this.events[0][1] > EFFECT_LIFE) this.events.shift();
    this.trafficTime += dt;
    if (this.crashTime === null) this.drive(dt, input);
    else {
      this.slow = Math.max(0, this.slow - realDt);
      this.crashTime += dt;
      this.aftertouch(dt, input);
      for (const b of this.bodies) if (!b.id || b.points) this.slide(b, dt);
    }
    this.placeTraffic();
    for (let i = 0; i < this.bodies.length; i++) {
      for (let j = i + 1; j < this.bodies.length; j++) this.collide(this.bodies[i], this.bodies[j]);
    }
    // Unhit lane traffic loops forever, so only count moving wrecks here.
    if (this.crashTime < 4.5) return false;
    const moving = this.bodies.filter(b => (!b.id || b.points) && Math.hypot(b.vx, b.vz) > .6);
    return this.crashTime >= 24 || (this.time - this.lastScore >= 3 && moving.length <= this.bodies.length / 5);
  }
}
