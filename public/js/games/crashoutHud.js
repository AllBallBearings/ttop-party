import { REPLAY_SPEEDS } from '../shared/crashoutScene.js';
import { cars, courses, medal } from '../shared/crashoutCourses.js';

const cash = amount => '$' + amount.toLocaleString('en-US');
const set = (el, value) => { if (el.textContent !== value) el.textContent = value; };

function timestamp(frame) {
  const tenths = Math.floor(frame / 3);
  return Math.floor(tenths / 600) + ':' + String(Math.floor(tenths / 10) % 60).padStart(2, '0') + '.' + tenths % 10;
}

export class CrashoutHud {
  constructor(self, host, sendAction) {
    this.self = self;
    this.host = host === self;
    this.root = document.createElement('section');
    this.root.className = 'co';
    this.root.innerHTML = `
      <div class="co-head">
        <div class="co-top"><strong>CRASH<span>OUT</span></strong><b class="co-turn"></b></div>
        <div class="co-picker">
          <button data-action="course" data-delta="-1" aria-label="Previous junction">‹</button>
          <div><b class="co-course"></b><small class="co-route"></small></div>
          <button data-action="course" aria-label="Next junction">›</button>
        </div>
        <div class="co-goals"></div>
        <div class="co-live"><b class="co-score"></b><span class="co-chain"></span></div>
        <div class="co-info"></div>
        <button class="co-view" data-action="view">Tabletop</button>
      </div>
      <div class="co-bottom">
        <div class="co-picker co-garage">
          <button data-action="car" data-delta="-1" aria-label="Previous car">‹</button>
          <div><b class="co-car"></b><small class="co-spec"></small></div>
          <button data-action="car" aria-label="Next car">›</button>
        </div>
        <div class="co-guide"></div>
        <div class="co-track"><i></i></div>
        <div class="co-review">
          <button data-action="replay">Replay</button>
          <button data-action="next">Next driver</button>
        </div>
        <div class="co-film" hidden>
          <div class="co-strip">
            <time class="co-now"></time>
            <input type="range" min="0" step="1" class="co-seek" aria-label="Replay timeline">
            <time class="co-duration"></time>
          </div>
          <div class="co-transport">
            <div>
              <button data-action="restart">Restart</button>
              <button data-action="skip" data-delta="-30" aria-label="Back one second">−1s</button>
              <button class="co-toggle" data-action="pause">Pause</button>
              <button data-action="skip" data-delta="30" aria-label="Forward one second">+1s</button>
              <button data-action="close">Results</button>
            </div>
            <div class="co-rates" role="group" aria-label="Playback speed">
              ${REPLAY_SPEEDS.map(x => `<button data-action="speed" data-delta="${x}">${x}×</button>`).join('')}
            </div>
          </div>
        </div>
      </div>`;
    this.results = document.createElement('div');
    this.results.className = 'co-results';
    this.results.innerHTML = '<div></div><button data-action="replay">Replay last run</button>';
    document.querySelector('.round-card').insertBefore(this.results, document.getElementById('roundBannerSub'));
    document.getElementById('touchOverlay').append(this.root);
    document.body.classList.add('crashout-active');
    const act = event => {
      const btn = event.target.closest('button');
      if (btn === this.view) {
        this.overview = !this.overview;
        set(btn, this.overview ? 'Chase' : 'Tabletop');
        return;
      }
      if (!btn || btn.disabled) return;
      const action = btn.dataset.action, delta = Number(btn.dataset.delta || 1);
      if (action === 'skip') sendAction({ crashout: 'seek', value: Number(this.seek.value) + delta });
      else if (action === 'speed') sendAction({ crashout: action, value: delta });
      else sendAction({ crashout: action, delta });
    };
    // The suite cancels synthetic touch clicks inside the stick overlay.
    this.root.addEventListener('pointerdown', act);
    this.root.addEventListener('click', e => { if (!e.detail) act(e); });
    this.results.addEventListener('click', act);
    for (const name of ['turn', 'course', 'route', 'goals', 'score', 'chain', 'info', 'view',
      'garage', 'car', 'spec', 'guide', 'track', 'review', 'film', 'now', 'duration', 'seek', 'transport', 'toggle']) {
      this[name] = this.root.querySelector('.co-' + name);
    }
    this.rates = this.root.querySelectorAll('[data-action=speed]');
    // Keep native range semantics for keyboard and assistive technology.
    // Handle touch explicitly because the controls overlay cancels touchend.
    const seek = () => {
      set(this.now, timestamp(Number(this.seek.value)));
      sendAction({ crashout: 'seek', value: Number(this.seek.value) });
    };
    this.seek.addEventListener('input', seek);
    const drag = e => {
      if (this.scrubbing !== e.pointerId) return;
      const rect = this.seek.getBoundingClientRect();
      this.seek.value = (e.clientX - rect.left) / rect.width * this.seek.max;
      seek();
    };
    this.seek.addEventListener('pointerdown', e => {
      if (this.seek.disabled || !e.isPrimary) return;
      e.preventDefault();
      this.seek.focus({ preventScroll: true });
      this.scrubbing = e.pointerId;
      this.seek.setPointerCapture(e.pointerId);
      drag(e);
    });
    this.seek.addEventListener('pointermove', drag);
    this.seek.addEventListener('pointerup', drag);
    this.seek.addEventListener('lostpointercapture', () => { this.scrubbing = null; });
  }

  timeline(s, control) {
    const { playing, last, rate, impact } = s.replay;
    this.transport.hidden = !control;
    this.seek.disabled = !control;
    this.seek.max = last;
    if (this.scrubbing == null) {
      this.seek.value = s.frame;
      set(this.now, timestamp(s.frame));
    }
    set(this.duration, timestamp(last));
    this.seek.setAttribute('aria-valuetext', timestamp(s.frame) + ' of ' + timestamp(last));
    this.seek.style.setProperty('--impact', 100 * (impact ?? last) / Math.max(1, last) + '%');
    this.toggle.dataset.action = playing ? 'pause' : 'play';
    set(this.toggle, playing ? 'Pause' : s.frame === last ? 'Play again' : 'Play');
    for (const button of this.rates) button.setAttribute('aria-pressed', String(Number(button.dataset.delta) === rate));
  }

  apply(s) {
    const driver = s.players.find(p => p.id === s.driver);
    const mine = s.driver === this.self;
    const course = courses[s.course];
    const ready = s.phase === 'ready', crash = s.phase === 'crash', driving = s.phase === 'driving';
    const replay = s.phase === 'replay', results = s.phase === 'results';
    const multiplayer = s.players.length > 1;
    const car = cars[s.car];
    const mode = mine && (ready || driving || crash) ? s.phase : 'watch';
    if (document.body.dataset.crashout !== mode) document.body.dataset.crashout = mode;
    const layout = [s.turn, s.phase, mine, s.reviewed].join('-');
    if (layout !== this.layout) {
      this.layout = layout;
      this.root.classList.toggle('co-ready', ready);
      this.root.classList.toggle('co-play', mine && (driving || crash));
      this.garage.hidden = !ready;
      this.review.hidden = !(mine || this.host) || !results;
      this.film.hidden = !replay;
      this.track.hidden = replay;
      this.root.classList.toggle('co-replay', replay);
      for (const btn of this.root.querySelectorAll('button')) {
        btn.hidden = ({
          car: !mine, course: !mine || s.turn !== 1, next: !results,
          replay: !results || s.reviewed,
        })[btn.dataset.action];
      }
      if (s.phase === 'round_over') this.showResults(s, course);
    }
    set(this.turn, (mine ? 'Your run' : driver?.name || 'Spectating') + (multiplayer ? '  ' + s.turn + '/' + s.players.length : ''));
    set(this.course, course.name);
    const target = course.traffic.find(l => l.target).spec.model;
    set(this.route, course.runway + '  /  ' + -course.start + ' m');
    set(this.goals, 'Bronze ' + course.medals[0]/1000 + 'K    Silver ' + course.medals[1]/1000 + 'K    Gold ' + course.medals[2]/1000 + 'K');
    set(this.car, car.name);
    set(this.spec, Math.round(car.top * 3.6) + ' km/h   •   ' + car.mass + ' kg');
    set(this.score, cash(s.score));
    set(this.chain, s.chain + ' wreck' + (s.chain === 1 ? '' : 's'));
    const goal = s.targetDown ? 'Target down  +$25,000' : 'Hit the ' + target + '  +$25,000';
    const run = s.stage === 'driving';
    const launch = s.quality === 1 ? 'Perfect +$2,500' : s.quality >= .7 ? 'Good launch' : 'Slow start';
    set(this.info, ready ? goal : run ? (s.frame < 45 ? launch : goal) : goal + '  /  ' + medal(course, s.score));
    let text, progress;
    if (replay) {
      this.timeline(s, mine || this.host);
      const status = s.replay.playing ? s.replay.rate + '×' : s.frame === s.replay.last ? 'Finished' : 'Paused';
      text = 'Replay  /  ' + driver?.name + '  •  ' + status + (mine || this.host ? '' : '  •  Watching');
      progress = 0;
    } else if (results) {
      text = 'Next up  /  ' + s.players.find(p => p.score === null)?.name + '  •  ' + Math.ceil(7 - s.elapsed) + 's';
      progress = 1 - s.elapsed / 7;
    } else if (ready) {
      text = mine ? 'Launch in the green' : 'Waiting for ' + driver?.name;
      if (multiplayer) text += '  •  ' + Math.ceil(30 - s.elapsed) + 's';
      progress = s.meter;
    } else if (driving) {
      text = s.speed + ' km/h  /  ' + Math.max(0, Math.ceil(-s.bodies[0][2])) + ' m  /  Boost ' + Math.round(100 * s.boost) + '%';
      progress = s.boost;
    } else {
      text = 'Aftertouch ' + s.after.toFixed(1) + 's   /   Breaker ' + s.charge + '%';
      progress = s.charge / 100;
    }
    set(this.guide, text);
    this.track.firstElementChild.style.width = (100 * progress) + '%';
    return {
      shoot: ready ? 'Launch' : driving ? 'Boost' : 'Break',
      shootIcon: ready ? '»' : driving ? '▲' : '✷',
      armed: ready || (driving && s.boost > 0) || (crash && s.charge >= 12),
      badge: driving ? 'HOLD' : crash ? 'CRASHBREAKER' : '',
      jump: 'Brake', jumpIcon: 'Ⅱ',
    };
  }

  showResults(s, course) {
    const list = this.results.firstElementChild;
    list.replaceChildren();
    for (const p of [...s.players].sort((a, b) => b.score - a.score)) {
      const row = document.createElement('div');
      for (const value of [p.name, medal(course, p.score), cash(p.score)]) {
        const cell = document.createElement('span');
        cell.textContent = value;
        row.append(cell);
      }
      list.append(row);
    }
    this.results.lastElementChild.hidden = !(this.host || this.self === s.driver) || s.frame < 0;
  }

  dispose() {
    this.root.remove();
    this.results.remove();
    document.body.classList.remove('crashout-active');
    delete document.body.dataset.crashout;
  }
}
