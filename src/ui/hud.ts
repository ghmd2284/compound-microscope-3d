// compound-microscope-3d/src/ui/hud.ts
import {
  ComponentDescriptor,
  MicroscopeState,
  OBJECTIVES,
  SPECIMENS,
  SpecimenId,
  StudioTheme,
} from '../types';
import { getActiveTeardownStage } from '../microscope/teardown';
import { EyepieceTelemetry } from '../optics/eyepieceView';

export interface HudCallbacks {
  onThemeToggle: () => void;
  onExplodeInput: (val: number) => void;
  onAssembleClick: () => void;
  onExplodeClick: () => void;
  onAutoDemoToggle: () => void;
  onSpinToggle: () => void;
  onLabelsToggle: () => void;
  onEyepieceToggle: (open?: boolean) => void;
  onSoundToggle: () => void;
  onLampToggle: () => void;
  onObjectiveSelect: (index: number) => void;
  onSpecimenSelect: (id: SpecimenId) => void;
  onFocusChange: (focusMm: number) => void;
  onIrisChange: (iris: number) => void;
  onDiopterChange: (diopter: number) => void;
  onEyepieceDragPan: (dxPx: number, dyPx: number) => void;
  onEyepieceWheelFocus: (deltaY: number, fine: boolean) => void;
}

export interface HudController {
  eyepieceCanvas: HTMLCanvasElement;
  syncState: (state: MicroscopeState) => void;
  syncEyepieceTelemetry: (telemetry: EyepieceTelemetry, state: MicroscopeState) => void;
  setHoveredComponent: (desc: ComponentDescriptor | null) => void;
  setDragBadge: (text: string | null) => void;
  toggleShortcuts: (open?: boolean) => void;
}

const ICONS = {
  microscope: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 18h8"/><path d="M3 22h18"/><path d="M14 22a7 7 0 1 0 0-14h-1"/><path d="M9 14h2"/><path d="M9 12a2 2 0 0 1-2-2V6h6v4a2 2 0 0 1-2 2Z"/><path d="M12 6V3a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1v3"/></svg>`,
  sun: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`,
  moon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`,
  eye: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/></svg>`,
  tag: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r="1"/></svg>`,
  play: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 3 20 12 6 21 6 3"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`,
  rotate: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>`,
  soundOn: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
  soundOff: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>`,
  keyboard: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="M6 8h.001M10 8h.001M14 8h.001M18 8h.001M8 12h.001M12 12h.001M16 12h.001M7 16h10"/></svg>`,
  close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`,
  power: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.77.04"/></svg>`,
  layers: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/></svg>`,
};

export function createHud(container: HTMLElement, callbacks: HudCallbacks): HudController {
  container.innerHTML = `
    <div class="hud-top">
      <div class="brand-stack">
        <div class="brand-card hud-interactive">
          <div class="brand-mark">${ICONS.microscope}</div>
          <div>
            <div class="brand-title">OptiLab CM-400</div>
            <div class="brand-sub">COMPOUND MICROSCOPE · INFINITY PLAN</div>
          </div>
        </div>
        <div id="hover-inspector" class="hover-inspector" role="status" aria-live="polite">
          <div class="hover-inspector-head">
            <span id="hi-name" class="hover-inspector-name"></span>
            <span id="hi-spec" class="hover-inspector-spec"></span>
          </div>
          <div id="hi-desc" class="hover-inspector-desc"></div>
          <div id="hi-hint" class="hover-inspector-hint" style="display:none"></div>
        </div>
      </div>

      <div class="top-toolbar hud-interactive">
        <button id="btn-theme" class="btn" title="Switch Dark / Light Studio (T)" aria-label="Toggle studio theme">
          <span id="theme-icon">${ICONS.sun}</span>
          <span id="theme-label">Light Studio</span>
        </button>
        <button id="btn-labels" class="btn" title="Toggle Component Labels (L)" aria-pressed="false">
          ${ICONS.tag}
          <span>Labels</span>
        </button>
        <button id="btn-spin" class="btn" title="Toggle Turntable Spin (P)" aria-pressed="false">
          <span id="spin-icon">${ICONS.rotate}</span>
          <span id="spin-label">Spin</span>
        </button>
        <button id="btn-demo" class="btn" title="Automatic Demonstration" aria-pressed="false">
          <span id="demo-icon">${ICONS.play}</span>
          <span>Auto Demo</span>
        </button>
        <button id="btn-sound" class="btn icon-only" title="Toggle Mechanical Clicks" aria-label="Toggle mechanical sound" aria-pressed="true">
          ${ICONS.soundOn}
        </button>
        <button id="btn-shortcuts" class="btn icon-only" title="Keyboard Shortcuts (?)" aria-label="Keyboard shortcuts" aria-expanded="false">
          ${ICONS.keyboard}
        </button>
        <button id="btn-eyepiece" class="btn primary" title="Open Circular Eyepiece View (E)" aria-pressed="false">
          ${ICONS.eye}
          <span>Eyepiece View</span>
        </button>
      </div>
    </div>

    <div id="drag-badge" class="drag-badge" aria-live="polite"></div>

    <aside id="eyepiece-panel" class="eyepiece-panel" aria-label="Circular eyepiece optical view">
      <div class="eyepiece-header">
        <div class="eyepiece-title-block">
          <div class="eyepiece-title">
            <span>Eyepiece Optical View</span>
            <span id="ep-mag-badge" style="font-family:var(--font-mono);font-size:11px;color:var(--accent)">100×</span>
          </div>
          <div id="ep-meta" class="eyepiece-meta">PLAN 10× / 0.25 · FOV 2000 µm · Onion Epidermis</div>
        </div>
        <button id="btn-eyepiece-close" class="btn icon-only" aria-label="Close eyepiece view" title="Close (Esc)">
          ${ICONS.close}
        </button>
      </div>

      <div id="ep-barrel" class="eyepiece-barrel-wrap" title="Drag to pan stage · Scroll to adjust focus (Shift for fine)">
        <canvas id="eyepiece-canvas"></canvas>
        <div id="ep-warn" class="eyepiece-warn-banner">
          <div style="font-weight:600;font-size:13px">Optical Path Disassembled</div>
          <div style="font-size:11.5px;color:#94a3b8">Reassemble the microscope to restore full brightfield illumination.</div>
          <button id="btn-ep-reassemble" class="btn primary" style="height:30px;margin-top:4px">Assemble Instrument</button>
        </div>
      </div>

      <div class="focus-indicator-bar">
        <div class="focus-indicator-top">
          <span id="focus-status" class="focus-status-pill sharp">● Sharp Focus</span>
          <span id="focus-sharp-pct">99% · Δ 0 µm</span>
        </div>
        <div class="focus-meter-track">
          <div id="focus-meter-fill" class="focus-meter-fill sharp" style="width:99%"></div>
        </div>
      </div>

      <div class="eyepiece-footer-hint">
        <span>Drag image to scan slide (inverted)</span>
        <span>Wheel: Focus · Shift: Fine</span>
      </div>
    </aside>

    <div id="shortcuts-modal" class="shortcuts-modal" role="dialog" aria-label="Keyboard shortcuts">
      <div class="shortcuts-title">
        <span>Keyboard Controls</span>
        <button id="btn-shortcuts-close" class="btn icon-only" style="width:26px;height:26px" aria-label="Close shortcuts">
          ${ICONS.close}
        </button>
      </div>
      <div class="shortcut-list">
        <div class="shortcut-row"><span>Coarse Focus</span><span class="shortcut-keys"><kbd>W</kbd><kbd>S</kbd> / <kbd>↑</kbd><kbd>↓</kbd></span></div>
        <div class="shortcut-row"><span>Fine Focus Modifier</span><span class="shortcut-keys"><kbd>Shift</kbd> + Focus</span></div>
        <div class="shortcut-row"><span>Condenser Iris</span><span class="shortcut-keys"><kbd>I</kbd><kbd>K</kbd> / <kbd>-</kbd><kbd>=</kbd></span></div>
        <div class="shortcut-row"><span>Select Specimen</span><span class="shortcut-keys"><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd><kbd>4</kbd></span></div>
        <div class="shortcut-row"><span>Eyepiece View</span><span class="shortcut-keys"><kbd>E</kbd> / <kbd>Esc</kbd></span></div>
        <div class="shortcut-row"><span>Rotate Objective Turret</span><span class="shortcut-keys"><kbd>[</kbd><kbd>]</kbd></span></div>
        <div class="shortcut-row"><span>Scan Mechanical Stage</span><span class="shortcut-keys"><kbd>A</kbd><kbd>D</kbd> / <kbd>←</kbd><kbd>→</kbd></span></div>
        <div class="shortcut-row"><span>Explode / Assemble</span><span class="shortcut-keys"><kbd>X</kbd></span></div>
        <div class="shortcut-row"><span>Component Labels</span><span class="shortcut-keys"><kbd>L</kbd></span></div>
        <div class="shortcut-row"><span>Spin Pause / Studio Theme</span><span class="shortcut-keys"><kbd>P</kbd> / <kbd>T</kbd></span></div>
      </div>
    </div>

    <div class="hud-bottom">
      <div class="dock-shell hud-interactive">
        <!-- Row 1: Staged Teardown & Exploded View -->
        <div class="dock-row">
          <div class="explode-strip">
            <button id="btn-assemble" class="btn" style="height:30px;padding:0 11px">Assemble</button>
            <div class="explode-slider-wrap">
              <div class="explode-header">
                <span style="display:inline-flex;align-items:center;gap:6px;font-weight:500">
                  <span style="display:inline-flex;width:13px;height:13px;color:var(--accent)">${ICONS.layers}</span>
                  <span>Exploded View</span>
                  <span id="explode-stage-label" class="explode-stage-badge">Assembled</span>
                </span>
                <span id="explode-pct" class="explode-pct">0%</span>
              </div>
              <input
                id="slider-explode"
                class="lab-slider"
                type="range"
                min="0"
                max="100"
                step="0.5"
                value="0"
                aria-label="Exploded view disassembly progress"
              />
              <div class="stage-ticks" aria-hidden="true">
                <span>Assembled</span>
                <span>1 Objectives</span>
                <span>2 Slide</span>
                <span>3 Stage</span>
                <span>4 Housings</span>
                <span>5 Internal Optics</span>
              </div>
            </div>
            <button id="btn-explode" class="btn" style="height:30px;padding:0 11px">Explode</button>
          </div>
        </div>

        <!-- Row 2: Working Optical Controls -->
        <div class="dock-row">
          <div class="control-group">
            <span class="group-label">Objective</span>
            <div id="obj-pills" class="seg-pills" role="radiogroup" aria-label="Objective magnification">
              ${OBJECTIVES.map(
                (o) => `
                <button class="seg-btn" data-obj="${o.index}" role="radio" aria-checked="false">
                  <span class="band-dot" style="background:${o.bandColor}"></span>
                  <span>${o.label}</span>
                </button>`
              ).join('')}
            </div>
          </div>

          <div class="control-group">
            <span class="group-label">Specimen</span>
            <div id="spec-pills" class="seg-pills" role="radiogroup" aria-label="Microscope specimen">
              ${SPECIMENS.map(
                (s) => `
                <button class="seg-btn" data-spec="${s.id}" role="radio" aria-checked="false" title="${s.name} (${s.stain}) — Key ${s.key}">
                  <span class="band-dot" style="background:${s.slideTint}"></span>
                  <span>${s.name.split(' ')[0]}</span>
                </button>`
              ).join('')}
            </div>
          </div>

          <div class="mini-sliders">
            <label class="mini-slider-item" title="Coarse/Fine Focus (W/S or Drag Focus Knobs)">
              <span class="group-label">Focus</span>
              <input id="slider-focus" class="lab-slider" type="range" min="-1.6" max="1.6" step="0.004" value="0.04" />
              <span id="val-focus" class="mono-val">+40µm</span>
            </label>

            <label class="mini-slider-item" title="Condenser Iris Aperture (I/K or Drag Iris Lever)">
              <span class="group-label">Iris</span>
              <input id="slider-iris" class="lab-slider" type="range" min="12" max="100" step="1" value="68" />
              <span id="val-iris" class="mono-val">68%</span>
            </label>

            <label class="mini-slider-item" title="Eyepiece Diopter Compensation (Drag Diopter Ring)">
              <span class="group-label">Diopter</span>
              <input id="slider-diopter" class="lab-slider" type="range" min="-5" max="5" step="0.25" value="0" />
              <span id="val-diopter" class="mono-val">0.0 D</span>
            </label>

            <button id="btn-lamp" class="btn icon-only active" style="height:28px;width:28px" title="Toggle LED Illuminator Power" aria-label="Toggle illuminator lamp" aria-pressed="true">
              ${ICONS.power}
            </button>
          </div>
        </div>
      </div>
    </div>
  `;

  // Query elements
  const btnTheme = container.querySelector<HTMLButtonElement>('#btn-theme')!;
  const themeIcon = container.querySelector<HTMLElement>('#theme-icon')!;
  const themeLabel = container.querySelector<HTMLElement>('#theme-label')!;
  const btnLabels = container.querySelector<HTMLButtonElement>('#btn-labels')!;
  const btnSpin = container.querySelector<HTMLButtonElement>('#btn-spin')!;
  const spinIcon = container.querySelector<HTMLElement>('#spin-icon')!;
  const spinLabel = container.querySelector<HTMLElement>('#spin-label')!;
  const btnDemo = container.querySelector<HTMLButtonElement>('#btn-demo')!;
  const demoIcon = container.querySelector<HTMLElement>('#demo-icon')!;
  const btnSound = container.querySelector<HTMLButtonElement>('#btn-sound')!;
  const btnShortcuts = container.querySelector<HTMLButtonElement>('#btn-shortcuts')!;
  const btnShortcutsClose = container.querySelector<HTMLButtonElement>('#btn-shortcuts-close')!;
  const shortcutsModal = container.querySelector<HTMLElement>('#shortcuts-modal')!;
  const btnEyepiece = container.querySelector<HTMLButtonElement>('#btn-eyepiece')!;
  const btnEyepieceClose = container.querySelector<HTMLButtonElement>('#btn-eyepiece-close')!;
  const btnEpReassemble = container.querySelector<HTMLButtonElement>('#btn-ep-reassemble')!;
  const eyepiecePanel = container.querySelector<HTMLElement>('#eyepiece-panel')!;
  const eyepieceCanvas = container.querySelector<HTMLCanvasElement>('#eyepiece-canvas')!;
  const epBarrel = container.querySelector<HTMLElement>('#ep-barrel')!;
  const epWarn = container.querySelector<HTMLElement>('#ep-warn')!;
  const epMagBadge = container.querySelector<HTMLElement>('#ep-mag-badge')!;
  const epMeta = container.querySelector<HTMLElement>('#ep-meta')!;
  const focusStatus = container.querySelector<HTMLElement>('#focus-status')!;
  const focusSharpPct = container.querySelector<HTMLElement>('#focus-sharp-pct')!;
  const focusMeterFill = container.querySelector<HTMLElement>('#focus-meter-fill')!;

  const sliderExplode = container.querySelector<HTMLInputElement>('#slider-explode')!;
  const explodeStageLabel = container.querySelector<HTMLElement>('#explode-stage-label')!;
  const explodePct = container.querySelector<HTMLElement>('#explode-pct')!;
  const btnAssemble = container.querySelector<HTMLButtonElement>('#btn-assemble')!;
  const btnExplode = container.querySelector<HTMLButtonElement>('#btn-explode')!;

  const sliderFocus = container.querySelector<HTMLInputElement>('#slider-focus')!;
  const valFocus = container.querySelector<HTMLElement>('#val-focus')!;
  const sliderIris = container.querySelector<HTMLInputElement>('#slider-iris')!;
  const valIris = container.querySelector<HTMLElement>('#val-iris')!;
  const sliderDiopter = container.querySelector<HTMLInputElement>('#slider-diopter')!;
  const valDiopter = container.querySelector<HTMLElement>('#val-diopter')!;
  const btnLamp = container.querySelector<HTMLButtonElement>('#btn-lamp')!;

  const objButtons = Array.from(container.querySelectorAll<HTMLButtonElement>('[data-obj]'));
  const specButtons = Array.from(container.querySelectorAll<HTMLButtonElement>('[data-spec]'));

  const hoverInspector = container.querySelector<HTMLElement>('#hover-inspector')!;
  const hiName = container.querySelector<HTMLElement>('#hi-name')!;
  const hiSpec = container.querySelector<HTMLElement>('#hi-spec')!;
  const hiDesc = container.querySelector<HTMLElement>('#hi-desc')!;
  const hiHint = container.querySelector<HTMLElement>('#hi-hint')!;
  const dragBadge = container.querySelector<HTMLElement>('#drag-badge')!;

  // Bind control events
  btnTheme.addEventListener('click', () => callbacks.onThemeToggle());
  btnLabels.addEventListener('click', () => callbacks.onLabelsToggle());
  btnSpin.addEventListener('click', () => callbacks.onSpinToggle());
  btnDemo.addEventListener('click', () => callbacks.onAutoDemoToggle());
  btnSound.addEventListener('click', () => callbacks.onSoundToggle());
  btnLamp.addEventListener('click', () => callbacks.onLampToggle());
  btnEyepiece.addEventListener('click', () => callbacks.onEyepieceToggle());
  btnEyepieceClose.addEventListener('click', () => callbacks.onEyepieceToggle(false));
  btnEpReassemble.addEventListener('click', () => callbacks.onAssembleClick());

  const toggleShortcuts = (force?: boolean) => {
    const next = force !== undefined ? force : !shortcutsModal.classList.contains('open');
    shortcutsModal.classList.toggle('open', next);
    btnShortcuts.setAttribute('aria-expanded', String(next));
    btnShortcuts.classList.toggle('active', next);
  };
  btnShortcuts.addEventListener('click', () => toggleShortcuts());
  btnShortcutsClose.addEventListener('click', () => toggleShortcuts(false));

  btnAssemble.addEventListener('click', () => callbacks.onAssembleClick());
  btnExplode.addEventListener('click', () => callbacks.onExplodeClick());
  sliderExplode.addEventListener('input', () => {
    callbacks.onExplodeInput(parseFloat(sliderExplode.value) / 100);
  });

  objButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      callbacks.onObjectiveSelect(Number(btn.dataset.obj));
    });
  });

  specButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      callbacks.onSpecimenSelect(btn.dataset.spec as SpecimenId);
    });
  });

  sliderFocus.addEventListener('input', () => {
    callbacks.onFocusChange(parseFloat(sliderFocus.value));
  });
  sliderIris.addEventListener('input', () => {
    callbacks.onIrisChange(parseFloat(sliderIris.value) / 100);
  });
  sliderDiopter.addEventListener('input', () => {
    callbacks.onDiopterChange(parseFloat(sliderDiopter.value));
  });

  // Direct drag-to-pan & scroll-to-focus inside the circular eyepiece barrel!
  let epDragging = false;
  let lastEpX = 0;
  let lastEpY = 0;

  epBarrel.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    epDragging = true;
    lastEpX = e.clientX;
    lastEpY = e.clientY;
    epBarrel.setPointerCapture(e.pointerId);
  });
  epBarrel.addEventListener('pointermove', (e) => {
    if (!epDragging) return;
    const dx = e.clientX - lastEpX;
    const dy = e.clientY - lastEpY;
    lastEpX = e.clientX;
    lastEpY = e.clientY;
    callbacks.onEyepieceDragPan(dx, dy);
  });
  epBarrel.addEventListener('pointerup', (e) => {
    epDragging = false;
    try {
      epBarrel.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  });
  epBarrel.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      callbacks.onEyepieceWheelFocus(e.deltaY, e.shiftKey);
    },
    { passive: false }
  );

  // Sync UI cleanly with live state
  let lastTheme: StudioTheme | null = null;

  const syncState = (state: MicroscopeState) => {
    if (lastTheme !== state.theme) {
      lastTheme = state.theme;
      document.documentElement.setAttribute('data-theme', state.theme);
      themeIcon.innerHTML = state.theme === 'dark' ? ICONS.sun : ICONS.moon;
      themeLabel.textContent = state.theme === 'dark' ? 'Light Studio' : 'Dark Studio';
    }

    btnLabels.classList.toggle('active', state.showLabels);
    btnLabels.setAttribute('aria-pressed', String(state.showLabels));

    btnSpin.classList.toggle('active', !state.spinPaused);
    btnSpin.setAttribute('aria-pressed', String(!state.spinPaused));
    spinIcon.innerHTML = state.spinPaused ? ICONS.rotate : ICONS.pause;
    spinLabel.textContent = state.spinPaused ? 'Spin' : 'Pause Spin';

    btnDemo.classList.toggle('active', state.autoDemo);
    btnDemo.setAttribute('aria-pressed', String(state.autoDemo));
    demoIcon.innerHTML = state.autoDemo ? ICONS.pause : ICONS.play;

    btnSound.classList.toggle('active', state.soundEnabled);
    btnSound.setAttribute('aria-pressed', String(state.soundEnabled));
    btnSound.innerHTML = state.soundEnabled ? ICONS.soundOn : ICONS.soundOff;

    btnLamp.classList.toggle('active', state.lampOn);
    btnLamp.setAttribute('aria-pressed', String(state.lampOn));

    btnEyepiece.setAttribute('aria-pressed', String(state.eyepieceOpen));
    eyepiecePanel.classList.toggle('open', state.eyepieceOpen);
    epWarn.classList.toggle('visible', state.explode > 0.25);

    // Explode controls
    const pct = Math.round(state.explode * 100);
    if (document.activeElement !== sliderExplode) {
      sliderExplode.value = (state.explode * 100).toFixed(1);
    }
    explodePct.textContent = `${pct}%`;
    explodeStageLabel.textContent = getActiveTeardownStage(state.explode).label;

    btnAssemble.classList.toggle('active', state.targetExplode < 0.02);
    btnExplode.classList.toggle('active', state.targetExplode > 0.98);

    // Objectives
    for (const btn of objButtons) {
      const idx = Number(btn.dataset.obj);
      const isAct = idx === state.activeObjectiveIndex;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-checked', String(isAct));
    }

    // Specimens
    for (const btn of specButtons) {
      const isAct = btn.dataset.spec === state.specimen;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-checked', String(isAct));
    }

    // Optical sliders
    if (document.activeElement !== sliderFocus) {
      sliderFocus.value = state.focusMm.toFixed(3);
    }
    const focusUm = Math.round(state.focusMm * 1000);
    valFocus.textContent = `${focusUm >= 0 ? '+' : ''}${focusUm}µm`;

    if (document.activeElement !== sliderIris) {
      sliderIris.value = String(Math.round(state.irisAperture * 100));
    }
    valIris.textContent = `${Math.round(state.irisAperture * 100)}%`;

    if (document.activeElement !== sliderDiopter) {
      sliderDiopter.value = state.diopter.toFixed(2);
    }
    valDiopter.textContent = `${state.diopter > 0 ? '+' : ''}${state.diopter.toFixed(1)} D`;
  };

  const syncEyepieceTelemetry = (tel: EyepieceTelemetry, state: MicroscopeState) => {
    const spec = SPECIMENS.find((s) => s.id === state.specimen) ?? SPECIMENS[0];
    epMagBadge.textContent = `${tel.objective.totalMag}×`;
    epMeta.textContent = `${tel.objective.markingTop} · FOV ${tel.objective.fovUm} µm · ${spec.name}`;

    const sharpPct = Math.round(tel.sharpness * 100);
    const errUm = Math.round(tel.focusErrorUm);
    const isSharp = tel.sharpness >= 0.88;

    focusMeterFill.style.width = `${sharpPct}%`;
    focusMeterFill.classList.toggle('sharp', isSharp);
    focusStatus.classList.toggle('sharp', isSharp);
    focusStatus.classList.toggle('soft', !isSharp);

    if (!state.lampOn) {
      focusStatus.textContent = '○ Illuminator Off';
      focusSharpPct.textContent = 'Toggle Power';
    } else if (!tel.turretAligned) {
      focusStatus.textContent = '◌ Turret Rotating…';
      focusSharpPct.textContent = 'Aligning 90° Detent';
    } else if (isSharp) {
      focusStatus.textContent = '● In Focus';
      focusSharpPct.textContent = `${sharpPct}% · Δ ${errUm >= 0 ? '+' : ''}${errUm} µm`;
    } else if (tel.focusDirection === 'up') {
      focusStatus.textContent = '▲ Raise Stage (Focus +)';
      focusSharpPct.textContent = `${sharpPct}% · Δ ${errUm} µm`;
    } else {
      focusStatus.textContent = '▼ Lower Stage (Focus −)';
      focusSharpPct.textContent = `${sharpPct}% · Δ +${errUm} µm`;
    }
  };

  const setHoveredComponent = (desc: ComponentDescriptor | null) => {
    if (!desc) {
      hoverInspector.classList.remove('visible');
      return;
    }
    hiName.textContent = desc.name;
    hiSpec.textContent = desc.spec;
    hiDesc.textContent = desc.description;
    if (desc.interactHint) {
      hiHint.textContent = desc.interactHint;
      hiHint.style.display = 'block';
    } else {
      hiHint.style.display = 'none';
    }
    hoverInspector.classList.add('visible');
  };

  const setDragBadge = (text: string | null) => {
    if (!text) {
      dragBadge.classList.remove('visible');
      return;
    }
    dragBadge.textContent = text;
    dragBadge.classList.add('visible');
  };

  return {
    eyepieceCanvas,
    syncState,
    syncEyepieceTelemetry,
    setHoveredComponent,
    setDragBadge,
    toggleShortcuts,
  };
}
