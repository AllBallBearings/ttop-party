import { normalizeCrashoutPresentation } from './crashoutPresentation.js';
import { REPLAY_SPEEDS } from './crashoutScene.js';
import { cars, courses } from './crashoutCourses.js';
import { CrashRun } from './crashoutPhysics.js';

const axis = v => Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0;
const round = v => Math.round(v * 100) / 100;
const entry = ({ id, name, isBot }) => ({ id, name, isBot: !!isBot, score: null });
const neutral = () => ({ shoot: false, jump: false, stickX: 0, moveX: 0, moveZ: 0 });

export class CrashoutEngine {
  constructor(roster, callbacks = {}, course = 0, { presentation } = {}) {
    this.presentation = normalizeCrashoutPresentation(presentation);
    this.players = roster.map(entry);
    this.host = roster.find(p => p.isHost)?.id ?? roster[0].id;
    this.callbacks = callbacks;
    this.course = course;
    this.turn = this.roundTime = this.remainder = 0;
    this.startTurn();
  }

  getStaticConfig() { return { host: this.host, presentation: this.presentation }; }

  startTurn() {
    const next = this.players.find(p => p.score === null);
    if (!next) {
      this.phase = 'round_over';
      const ranked = [...this.players].sort((a, b) => b.score - a.score);
      if (ranked[0] && ranked[0].score !== ranked[1]?.score) {
        this.winner = ranked[0];
        this.callbacks.onRoundWin?.(this.winner.id);
      }
      return;
    }
    this.driver = next;
    this.turn++;
    this.phase = 'ready';
    this.car = this.driver.isBot ? this.turn % cars.length : 0;
    this.run = new CrashRun(courses[this.course], this.car);
    this.elapsed = 0;
    this.input = neutral();
    this.frames = [];
    this.crashAt = null;
    this.reviewed = false;
  }

  addPlayerMidMatch(p) {
    if (this.players.length < 8 && this.phase !== 'round_over' && this.resume !== 'round_over'
        && !this.players.some(q => q.id === p.id)) this.players.push(entry(p));
  }

  renamePlayer(id, name) {
    const player = this.players.find(p => p.id === id);
    if (player) player.name = name;
  }

  removePlayer(id) {
    if (this.phase === 'round_over' || this.resume === 'round_over') return;
    this.players = this.players.filter(p => p.id !== id);
    if (this.driver.id === id) {
      this.resume = null;
      this.startTurn();
    }
  }

  get meter() { return 1 - Math.abs((this.elapsed / 1.1) % 2 - 1); }

  launch() {
    this.run.launch(this.meter);
    this.phase = 'driving';
    this.elapsed = 0;
    this.frames.push(this.snapshot());
  }

  handleInput(id, input) {
    const action = input.crashout;
    const active = this.driver.id === id;
    if (!active && id !== this.host) return;
    if (this.phase === 'replay') {
      const last = this.frames.length - 1;
      if (action === 'close') this.closeReplay();
      else if (action === 'speed' && REPLAY_SPEEDS.includes(input.value)) this.rate = input.value;
      else if (action === 'seek' && Number.isFinite(input.value)) {
        this.replayIndex = Math.max(0, Math.min(last, Math.round(input.value)));
        this.playing = false;
      } else if (action === 'pause') this.playing = false;
      else if (action === 'play' || action === 'restart') {
        if (action === 'restart' || this.replayIndex >= last) this.replayIndex = 0;
        this.playing = true;
      }
      return;
    }
    if (this.phase === 'results' || this.phase === 'round_over') {
      if (action === 'next' && this.phase === 'results') this.startTurn();
      else if (action === 'replay' && this.frames.length && (!this.reviewed || this.phase === 'round_over')) {
        this.resume = this.phase;
        this.phase = 'replay';
        this.reviewed = true;
        this.replayIndex = 0;
        this.playing = true;
        this.rate = 1;
      }
      return;
    }
    if (!active) return;
    if (action) {
      if (this.phase !== 'ready') return;
      if (action === 'course' && this.turn === 1) this.course = (this.course + courses.length + (input.delta === -1 ? -1 : 1)) % courses.length;
      else if (action === 'car') this.car = (this.car + cars.length + (input.delta === -1 ? -1 : 1)) % cars.length;
      else return;
      this.run = new CrashRun(courses[this.course], this.car);
      return;
    }
    const tap = input.shoot === true && !this.input.shoot;
    this.input = {
      stickX: axis(input.stickX), moveX: axis(input.moveX), moveZ: axis(input.moveZ),
      jump: input.jump === true, shoot: input.shoot === true,
    };
    if (tap && this.phase === 'ready') this.launch();
    else if (tap && this.phase === 'crash') this.run.crashbreak();
  }

  closeReplay() {
    this.phase = this.resume;
    this.resume = null;
    this.elapsed = 0;
  }

  tick(dt) {
    this.remainder += dt;
    while (this.remainder >= 1 / 60) {
      this.remainder -= 1 / 60;
      this.step();
    }
  }

  step() {
    if (this.phase === 'round_over') return;
    const dt = 1 / 60;
    if (this.phase === 'replay') {
      if (this.playing) {
        const last = this.frames.length - 1;
        this.replayIndex = Math.min(last, this.replayIndex + this.rate / 2);
        if (this.replayIndex === last) this.playing = false;
      }
      return;
    }
    this.roundTime += dt;
    this.elapsed += dt;
    const bot = this.driver.isBot;
    if (this.phase === 'ready') {
      if ((bot && this.elapsed >= 1.18 + .04 * (this.turn % 4)) ||
          (this.players.length > 1 && this.elapsed >= 30)) this.launch();
      return;
    }
    if (this.phase === 'results') {
      if (this.elapsed >= (bot ? 3 : 7)) this.startTurn();
      return;
    }
    if (bot) {
      this.input.shoot = this.phase === 'driving' && this.elapsed < 2;
      if (this.run.crashTime > .3 && this.run.charge >= .35) this.run.crashbreak();
    }
    const done = this.run.step(dt, this.input);
    if (this.run.crashTime !== null) this.phase = 'crash';
    // One bounded tape per room. Replay just streams the same small frames
    // through the relay, so late joiners need no local recording.
    if (Math.round(this.elapsed * 60) % 2 === 0 || done) {
      if (this.phase === 'crash' && this.crashAt === null) this.crashAt = this.frames.length;
      this.frames.push(this.snapshot());
    }
    if (done) {
      this.driver.score = this.run.score;
      this.driver.chain = this.run.chain;
      this.elapsed = 0;
      if (this.players.some(p => p.score === null)) this.phase = 'results';
      else this.startTurn();
    }
  }

  snapshot() {
    const r = this.run;
    return {
      stage: this.phase, score: r.score, chain: r.chain, targetDown: r.targetDown, bonus: r.bonus,
      boost: round(r.boost / 3.2), boosting: !!r.boosting, speed: Math.round(r.speed * 3.6),
      charge: Math.floor(r.charge * 100), after: round(r.after), breakers: r.breakers,
      quality: round(r.quality), slow: r.slow > 0, events: r.events.slice(),
      simTime: round(r.time), buildings: r.buildings.map(round),
      // Slots align with the shared course traffic list, player at index zero.
      bodies: r.bodies.map(b => b.hidden ? null : [round(b.x), round(b.y), round(b.z), round(b.yaw), round(b.crush), round(b.dent)]),
    };
  }

  getState() {
    const replay = this.phase === 'replay';
    const index = replay ? Math.floor(this.replayIndex) : this.frames.length - 1;
    return {
      ...(this.frames[index] ?? this.snapshot()),
      gameId: 'crashout', phase: this.phase, course: this.course, car: this.car,
      turn: this.turn, driver: this.driver?.id, players: this.players.map(p => ({ ...p })),
      winnerName: this.winner?.name, meter: round(this.meter), elapsed: round(this.elapsed),
      frame: index, reviewed: this.reviewed,
      replay: replay ? { last: this.frames.length - 1, rate: this.rate, playing: this.playing, impact: this.crashAt } : null,
    };
  }
}
