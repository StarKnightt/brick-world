// A small toy-like HUD: a build meter made of bricks, three square brick buttons, a hint, the stick.
const CSS = `
.bw { position: fixed; z-index: 5; color: #fff8ee; font-weight: 700; text-shadow: 0 1px 3px rgba(40,15,0,.55); pointer-events: none; }
.bw-meter { left: calc(14px + env(safe-area-inset-left)); top: calc(14px + env(safe-area-inset-top)); display: grid; gap: 6px; }
.bw-meter b { font-size: 13px; letter-spacing: .04em; font-variant-numeric: tabular-nums; }
.bw-row { display: flex; gap: 3px; }
.bw-row i { width: 13px; height: 9px; border-radius: 2px; background: rgba(40,18,6,.45); position: relative; box-shadow: inset 0 -2px 0 rgba(0,0,0,.18); }
.bw-row i::before { content: ''; position: absolute; left: 3px; top: -3px; width: 7px; height: 3px; border-radius: 2px 2px 0 0; background: inherit; }
.bw-row i.on { background: var(--c); }
.bw-buttons { right: calc(12px + env(safe-area-inset-right)); top: calc(14px + env(safe-area-inset-top)); display: flex; gap: 10px; }
.bw-btn { pointer-events: auto; width: 46px; height: 44px; border: 0; border-radius: 7px; cursor: pointer; position: relative; display: grid; place-items: center; background: var(--c); color: #fff;
  box-shadow: inset 0 2px 0 rgba(255,255,255,.35), inset 0 -4px 0 rgba(0,0,0,.22), 0 4px 10px rgba(30,10,0,.35); transition: transform .08s; padding: 0; }
.bw-btn::before, .bw-btn::after { content: ''; position: absolute; top: -5px; width: 13px; height: 5px; border-radius: 3px 3px 0 0; background: var(--c); box-shadow: inset 0 2px 0 rgba(255,255,255,.35); }
.bw-btn::before { left: 7px; } .bw-btn::after { right: 7px; }
.bw-btn:hover { filter: brightness(1.08); }
.bw-btn:active { transform: translateY(2px); }
.bw-btn:focus-visible { outline: 3px solid #fff; outline-offset: 3px; }
.bw-btn svg { width: 23px; height: 23px; fill: currentColor; filter: drop-shadow(0 1px 1px rgba(0,0,0,.35)); }
.bw-btn[aria-pressed="false"] .on, .bw-btn[aria-pressed="true"] .off { display: none; }
.bw-hint { left: 50%; bottom: calc(18px + env(safe-area-inset-bottom)); transform: translateX(-50%); font-size: 13.5px; text-align: center; width: max-content; max-width: 92vw;
  background: rgba(46,22,10,.55); padding: 9px 15px; border-radius: 8px; transition: opacity .8s; line-height: 1.5; }
.bw-hint kbd { display: inline-block; min-width: 1.5em; padding: 0 5px; margin: 0 1px; border-radius: 4px; background: #fff4e2; color: #3a1e0e; text-shadow: none; font: 700 12px/1.6 inherit; box-shadow: inset 0 -2px 0 rgba(0,0,0,.18); }
.bw-stick { width: 112px; height: 112px; margin: -56px 0 0 -56px; border-radius: 50%; border: 3px solid rgba(255,244,226,.65); background: rgba(46,22,10,.22); display: none; }
.bw-stick i { position: absolute; left: 31px; top: 31px; width: 50px; height: 50px; border-radius: 50%; background: #d8321f; box-shadow: inset 0 3px 0 rgba(255,255,255,.35), inset 0 -4px 0 rgba(0,0,0,.25), 0 4px 10px rgba(0,0,0,.3); }
.bw-cine .bw-meter, .bw-cine .bw-hint { opacity: 0 !important; }
.bw-load { position: fixed; inset: 0; z-index: 9; display: grid; place-content: center; gap: 18px; justify-items: center; background: radial-gradient(120% 90% at 30% 20%, #7a4526, #2a1a12 70%); color: #ffe9c9; font-weight: 700; font-size: 15px; transition: opacity .7s; }
.bw-load.gone { opacity: 0; pointer-events: none; }
.bw-load .bricks { display: flex; gap: 6px; align-items: flex-end; height: 44px; }
.bw-load .bricks i { width: 30px; height: 18px; border-radius: 3px; background: var(--c); position: relative; animation: bw-drop 1.2s infinite ease-in; box-shadow: inset 0 -3px 0 rgba(0,0,0,.2); }
.bw-load .bricks i::before { content: ''; position: absolute; top: -5px; left: 5px; width: 8px; height: 5px; border-radius: 3px 3px 0 0; background: inherit; box-shadow: 12px 0 0 var(--c); }
@keyframes bw-drop { 0% { transform: translateY(-26px); opacity: 0; } 35%, 80% { transform: translateY(0); opacity: 1; } 100% { opacity: 0; } }
@media (max-width: 560px) { .bw-btn { width: 44px; height: 44px; } .bw-row i { width: 9px; } .bw-hint { font-size: 12.5px; bottom: calc(12px + env(safe-area-inset-bottom)); } }
@media (max-height: 480px) { .bw-hint { left: auto; right: calc(12px + env(safe-area-inset-right)); transform: none; font-size: 11.5px; max-width: 40vw; width: auto; } }
`;

const ICONS = {
  cine: '<svg viewBox="0 0 24 24"><path class="off" d="M3 7h12a2 2 0 0 1 2 2v1.5l4-2.5v8l-4-2.5V15a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"/><path class="on" d="M5 11l1.6-4.4A2 2 0 0 1 8.5 5h7a2 2 0 0 1 1.9 1.6L19 11a2 2 0 0 1 2 2v4h-2v2h-3v-2H8v2H5v-2H3v-4a2 2 0 0 1 2-2zm2.2 0h9.6l-1.1-3.5H8.3L7.2 11zM6.5 13a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zm11 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6z"/></svg>',
  sound: '<svg viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3z"/><path class="on" d="M15 8.5a5 5 0 0 1 0 7l-1.3-1.4a3 3 0 0 0 0-4.2zm2.8-2.8a9 9 0 0 1 0 12.6l-1.4-1.4a7 7 0 0 0 0-9.8z"/><path class="off" d="M14.6 9.2l1.4-1.4 2.6 2.7L21.2 7.8l1.4 1.4-2.6 2.7 2.6 2.7-1.4 1.4-2.6-2.7-2.6 2.7-1.4-1.4 2.6-2.7z"/></svg>',
  rebuild: '<svg viewBox="0 0 24 24"><path d="M12 4a8 8 0 1 1-7.7 10.2l2.4-.7A5.5 5.5 0 1 0 8 8.2L10.5 11H3V3.500l3.100 3A8 8 0 0 1 12 4z"/></svg>',
};

export function createHUD({ onAction, touch }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  const el = (cls, html = '') => {
    const d = document.createElement('div');
    d.className = cls;
    d.innerHTML = html;
    document.body.appendChild(d);
    return d;
  };

  const colours = ['#d8321f', '#d8321f', '#ee7d14', '#f4bc16', '#f4bc16', '#4aa63c', '#4aa63c', '#1f9bb3', '#1565c0', '#1565c0'];
  const meter = el('bw bw-meter', `<b>built 0%</b><div class="bw-row">${colours.map((c) => `<i style="--c:${c}"></i>`).join('')}</div>`);
  const label = meter.querySelector('b');
  const cells = [...meter.querySelectorAll('i')];

  const buttons = el('bw bw-buttons');
  const button = (name, colour, title, pressed) => {
    const b = document.createElement('button');
    b.className = 'bw-btn';
    b.style.setProperty('--c', colour);
    b.innerHTML = ICONS[name];
    b.title = title;
    b.setAttribute('aria-label', title);
    if (pressed !== undefined) b.setAttribute('aria-pressed', String(pressed));
    b.addEventListener('click', () => { onAction(name === 'cine' ? 'cinematic' : name); b.blur(); });
    buttons.appendChild(b);
    return b;
  };
  const cine = button('cine', '#1565c0', 'cinematic tour (C)', false);
  const sound = button('sound', '#4aa63c', 'sound (M)', true);
  button('rebuild', '#d8321f', 'tip it out and build again (R)');

  const hint = el('bw bw-hint', touch
    ? 'drag on the left to drive<br>drag on the right to look around'
    : '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrows to drive · drag to look<br><kbd>C</kbd> cinematic tour · <kbd>R</kbd> build again · <kbd>M</kbd> sound');
  let hintTimer = 11;

  const stickEl = el('bw bw-stick', '<i></i>');
  const knob = stickEl.firstChild;
  const stick = {
    show(x, y) { stickEl.style.left = `${x}px`; stickEl.style.top = `${y}px`; stickEl.style.display = 'block'; knob.style.transform = ''; },
    move(x, y) { knob.style.transform = `translate(${x * 34}px, ${y * 34}px)`; },
    hide() { stickEl.style.display = 'none'; },
  };

  let shown = -1;
  let visible = true;
  return {
    stick,
    update(dt, progress, driving) {
      const percent = Math.floor(progress * 100);
      if (percent !== shown) {
        shown = percent;
        label.textContent = percent >= 100 ? 'all built' : `built ${percent}%`;
        cells.forEach((c, i) => c.classList.toggle('on', percent >= (i + 1) * 10 - 4));
      }
      if (driving) hintTimer = Math.min(hintTimer, 2.5);
      hintTimer -= dt;
      hint.style.opacity = hintTimer > 0 ? '1' : '0';
    },
    setCinematic(v) {
      cine.setAttribute('aria-pressed', String(v));
      document.body.classList.toggle('bw-cine', v);
    },
    setSound(v) { sound.setAttribute('aria-pressed', String(v)); },
    toggle() {
      visible = !visible;
      for (const d of [meter, buttons, hint]) d.style.display = visible ? '' : 'none';
    },
  };
}

export function createLoader() {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const d = document.createElement('div');
  d.className = 'bw-load';
  d.innerHTML = '<div class="bricks"><i style="--c:#d8321f"></i><i style="--c:#f4bc16;animation-delay:.15s"></i><i style="--c:#1565c0;animation-delay:.3s"></i><i style="--c:#4aa63c;animation-delay:.45s"></i></div><div>tipping out the bricks…</div>';
  document.body.appendChild(d);
  return {
    done() {
      d.classList.add('gone');
      setTimeout(() => d.remove(), 900);
    },
    fail(message) {
      d.lastChild.textContent = message;
    },
  };
}
