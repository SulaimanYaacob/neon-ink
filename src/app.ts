/**
 * NEON INK application shell: screen flow, roguelike meta, DOM UI, HUD and debug/test hooks.
 * Combat simulation lives in game/combat.ts; rendering in game/GameScene.ts.
 */
import type Phaser from 'phaser';
import { BattleScene } from './game/GameScene';
import {
  CombatSim, STEP_MS, emptyFrame, type InputFrameLike, type SimEvent,
} from './game/combat';
import {
  ARCHETYPE_COLOR, ARCHETYPE_LABEL, ASCENSIONS, BASE_INK_CAP, DISTRICT_NAMES, DISTRICT_SUBTITLES,
  RARITY_COLOR, RARITY_PRICE, STYLES, STYLE_BY_ID, TAGS, TAG_BY_ID, UNLOCKS, UNLOCK_BY_ID,
} from './game/data';
import type { StyleId, TagDef } from './game/data';
import {
  districtName, generateEncounter, NODE_META, nodeForStep, pathSummary, type DistrictId, type MapNode, type NodeType,
} from './game/map';
import { makeSeed, Rng } from './game/rng';
import {
  applyCombatOutcome, buyShopOffer, canBuyOffer, choicesForRun, chooseRefuge, chooseReward, clearSavedRun,
  finalizeRun, leaveShop, loadSavedRun, maxAscension, openShop, rerollReward, saveRun, startRun, unlockWithMarks,
  isStyleUnlocked, tagCount, type CombatSummary, type RunState, type ShopOffer,
} from './game/run';
import { rollRandomTag } from './game/tags';
import type {
  Action, DeviceKind, GamepadAction, InputProfile, KeyBindings, MetaState, PadBindings, Settings,
} from './core/types';
import { ACTION_LABEL, GAMEPAD_ACTIONS, KEYBOARD_ACTIONS, PAD_BUTTON_LABELS } from './core/types';
import {
  clearRunRaw, defaultSettings, keyLabel, loadMeta, loadRunRaw, loadSettings, saveMeta, saveSettings,
} from './core/storage';
import { InputManager, type CaptureHandle } from './core/input';
import { SoundManager, type MusicMode } from './core/audio';
import { botInputForSnapshot, makeBotState, type BotState } from './game/bot';

export type ScreenName = 'title' | 'settings' | 'style' | 'intro' | 'map' | 'combat' | 'reward' | 'shop' | 'refuge' | 'results' | 'hideout';

interface HudRefs {
  hpFill: HTMLElement; hpText: HTMLElement; inkBar: HTMLElement; inkFill: HTMLElement; inkText: HTMLElement;
  chroma: HTMLElement; wave: HTMLElement; roomType: HTMLElement; bossWrap: HTMLElement; bossFill: HTMLElement;
  bossPhase: HTMLElement; comboWrap: HTMLElement; comboNum: HTMLElement; hints: HTMLElement; banner: HTMLElement;
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

function fmtTime(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function fmtSeedInput(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20);
}

function tagCardHtml(tag: TagDef, opts: { count?: number; action: string; dataTag: string; price?: number; disabled?: boolean; footer?: string }): string {
  const count = opts.count ?? 0;
  const stack = tag.stackable ? `Stack ${count}/${tag.maxStacks}` : 'Unique';
  return `
    <button class="tag-card ${tag.stackable ? '' : 'is-unique'}" data-rarity="${tag.rarity}" data-act="${opts.action}" ${opts.dataTag} ${opts.disabled ? 'disabled' : ''}>
      <div class="tag-top">
        <span class="tag-rarity" style="background:${RARITY_COLOR[tag.rarity]}; color:${tag.rarity === 'epic' ? '#fff4e0' : '#080812'}">${tag.rarity.toUpperCase()}</span>
        <span class="tag-arch" style="color:${ARCHETYPE_COLOR[tag.archetype]}">${ARCHETYPE_LABEL[tag.archetype]}</span>
      </div>
      <div class="tag-main">
        <div class="tag-glyph" style="background:${ARCHETYPE_COLOR[tag.archetype]}">${tag.glyph}</div>
        <div class="tag-name">${esc(tag.name)}</div>
      </div>
      <div class="tag-desc">${esc(tag.description)}</div>
      <div class="tag-foot">
        <span class="tag-stack">${esc(opts.footer ?? stack)}</span>
        <span class="tag-take">${opts.price !== undefined ? `${opts.price} CHROMA` : 'TAKE'}</span>
      </div>
    </button>`;
}

function miniTagHtml(id: string, count: number): string {
  const def = TAG_BY_ID[id];
  if (!def) return '';
  return `<span class="tag-pill" title="${esc(def.description)}"><i style="background:${ARCHETYPE_COLOR[def.archetype]}"></i>${esc(def.name)}${count > 1 ? ` <b>x${count}</b>` : ''}</span>`;
}

export class App {
  private scene: BattleScene;
  private uiRoot: HTMLElement;
  private hudEl: HTMLElement;
  private toastLayer: HTMLElement;
  private bootEl: HTMLElement;
  private stageEl: HTMLElement;

  private settings: Settings;
  private meta: MetaState;
  private input: InputManager;
  private sound: SoundManager;

  public ready = false;
  private screen: ScreenName = 'title';
  private paused = false;
  private settingsReturn: 'title' | 'pause' = 'title';
  private run: RunState | null = null;
  private sim: CombatSim | null = null;
  private activeNode: MapNode | null = null;
  private savedRunExists = false;

  private selectedStyle: StyleId = 'street';
  private selectedAscension = 0;
  private seedInput = '';
  private settingsTab: DeviceKind = 'keyboard';
  private capture: { device: DeviceKind; action: string } | null = null;
  private captureHandle: CaptureHandle | null = null;
  private closingSettings = false;
  private conflict: { device: DeviceKind; action: string; value: string | number; other: string } | null = null;
  private settingsMsg: string | null = null;
  private settingsMsgKind: 'info' | 'error' | 'ok' = 'info';

  private abandonArmed = false;
  private pauseAbandonArmed = false;
  private howToOpen = false;

  private hudRefs: HudRefs | null = null;
  private lastCombo = 0;
  private lastPadStatus = false;
  private bannerTimer: ReturnType<typeof setTimeout> | null = null;
  private toastTimerIds = new Set<ReturnType<typeof setTimeout>>();

  // test / telemetry
  private frameTimes: number[] = [];
  private lastFrameTime = 0;
  private errorLog: string[] = [];
  private totalFrames = 0;

  constructor(scene: BattleScene) {
    this.scene = scene;
    this.uiRoot = document.getElementById('ui-root')!;
    this.hudEl = document.getElementById('hud')!;
    this.toastLayer = document.getElementById('toast-layer')!;
    this.bootEl = document.getElementById('boot-screen')!;
    this.stageEl = document.getElementById('stage')!;

    this.settings = loadSettings();
    this.meta = loadMeta();
    this.selectedStyle = this.pickInitialStyle();
    this.savedRunExists = !!loadSavedRun();
    this.sound = new SoundManager();
    this.sound.setVolumes(this.settings.volumes);
    this.input = new InputManager(this.settings, (s) => this.onSettingsChanged(s));
    this.input.onDeviceChange(() => this.onDeviceChanged());
    this.scene.setShakeEnabled(this.settings.screenShake);

    this.bindGlobalEvents();
    this.resizeStage();
    window.addEventListener('resize', () => this.resizeStage());

    window.addEventListener('error', (ev) => {
      this.errorLog.push(String(ev.message || ev.error || 'error'));
      if (this.errorLog.length > 20) this.errorLog.shift();
    });
    window.addEventListener('unhandledrejection', (ev) => {
      this.errorLog.push(`unhandledrejection: ${String(ev.reason)}`);
      if (this.errorLog.length > 20) this.errorLog.shift();
    });

    this.scene.onCreated(() => this.onSceneReady());

    this.installDebug();
  }

  // ── boot / lifecycle ─────────────────────────────────────────────────────

  private pickInitialStyle(): StyleId {
    const s = this.settings.lastStyle;
    return isStyleUnlocked(s, this.meta) ? s : 'street';
  }

  private onSceneReady(): void {
    if (this.ready) return;
    this.ready = true;
    this.scene.setShakeEnabled(this.settings.screenShake);
    this.bootEl.classList.add('is-hidden');
    this.showTitle();
  }

  private resizeStage(): void {
    const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    this.stageEl.style.transform = `translate(-50%, -50%) scale(${scale})`;
  }

  private bindGlobalEvents(): void {
    window.addEventListener('pointerdown', () => this.sound.unlock(), { passive: true });
    window.addEventListener('keydown', () => this.sound.unlock(), { passive: true });

    this.uiRoot.addEventListener('click', (e) => {
      const target = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
      if (!target) return;
      if ((target as HTMLButtonElement).disabled) return;
      e.preventDefault();
      this.handleAction(target.dataset.act!, target.dataset);
    });
    this.uiRoot.addEventListener('pointerover', (e) => {
      const target = e.target as HTMLElement;
      const btn = target.closest('button');
      if (!btn || btn.disabled) return;
      const rel = e.relatedTarget as Node | null;
      if (rel && btn.contains(rel)) return;
      this.sound.play('ui_hover');
    });
    this.uiRoot.addEventListener('input', (e) => this.handleUiInput(e));
    this.uiRoot.addEventListener('change', (e) => this.handleUiChange(e));
    this.uiRoot.addEventListener('keydown', (e) => {
      const ke = e as KeyboardEvent;
      const target = e.target as HTMLElement;
      if (target.id === 'seed-input' && ke.key === 'Enter') {
        e.preventDefault();
        this.handleAction('begin-run', {});
      }
    });

    window.addEventListener('keydown', (e) => {
      if (this.input.isCapturing) return;
      if (e.code === 'Escape') {
        this.handleEscape();
        return;
      }
      // While paused, the mapped Pause key also resumes (Esc always works regardless).
      if (this.screen === 'combat' && this.paused && !e.repeat && e.code === this.input.keyboard.pause) {
        this.resumeGame();
      }
    });
  }

  private handleEscape(): void {
    if (!this.ready) return;
    if (this.screen === 'settings') {
      if (this.conflict) {
        this.conflict = null;
        this.renderSettings();
        return;
      }
      this.closeSettings();
      return;
    }
    if (this.screen === 'combat' && this.paused) {
      this.resumeGame();
      return;
    }
    if (this.screen === 'title' && this.howToOpen) {
      this.howToOpen = false;
      this.renderTitle();
      return;
    }
    if (this.screen === 'style') {
      this.goTitle();
      return;
    }
    if (this.screen === 'intro') {
      this.cancelIntro();
      return;
    }
    if (this.screen === 'hideout') {
      this.goTitle();
      return;
    }
    if (this.screen === 'refuge') {
      this.leaveRefugeScreen();
      return;
    }
    if (this.screen === 'map' && this.abandonArmed) {
      this.abandonArmed = false;
      this.renderMap();
    }
  }

  private onSettingsChanged(s: Settings): void {
    this.settings = s;
    saveSettings(s);
    this.sound.setVolumes(s.volumes);
    this.scene.setShakeEnabled(s.screenShake);
  }

  private persistSettings(): void {
    saveSettings(this.settings);
    this.sound.setVolumes(this.settings.volumes);
    this.scene.setShakeEnabled(this.settings.screenShake);
  }

  private onDeviceChanged(): void {
    if (this.screen === 'combat' && this.sim) this.updateHudHints();
  }

  // ── toast & banners ──────────────────────────────────────────────────────

  private toast(msg: string): void {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    this.toastLayer.appendChild(el);
    const id = setTimeout(() => {
      el.remove();
      this.toastTimerIds.delete(id);
    }, 2750);
    this.toastTimerIds.add(id);
  }

  // ── screen transitions ───────────────────────────────────────────────────

  private hideHud(): void {
    this.hudEl.classList.add('is-hidden');
    this.hudEl.innerHTML = '';
    this.hudRefs = null;
  }

  private showTitle(): void {
    this.input.setEnabled(false);
    this.capture = null;
    this.captureHandle = null;
    this.conflict = null;
    this.settingsMsg = null;
    this.paused = false;
    this.sim = null;
    this.run = null;
    this.activeNode = null;
    this.abandonArmed = false;
    this.pauseAbandonArmed = false;
    this.howToOpen = false;
    this.savedRunExists = !!loadSavedRun();
    this.sound.setMusic('off');
    this.scene.setShowcase(1, true);
    this.screen = 'title';
    this.hideHud();
    this.selectedStyle = this.pickInitialStyle();
    this.renderTitle();
  }

  private goTitle(): void {
    this.sound.play('ui_back');
    this.showTitle();
  }

  // ── TITLE ────────────────────────────────────────────────────────────────

  private renderTitle(): void {
    this.screen = 'title';
    const saved = this.savedRunExists ? loadSavedRun() : null;
    const totalTime = this.meta.bestTimeMs !== null ? fmtTime(this.meta.bestTimeMs) : '—';
    const savedLine = saved ? esc(`${STYLE_BY_ID[saved.style].name.toUpperCase()} · ${saved.path.length}/7 ROOMS · ${saved.ascension > 0 ? `ASC ${saved.ascension}` : 'STANDARD'}`) : '';
    const primaryBtn = saved
      ? `<button class="btn btn--yellow btn--large btn--primary" data-act="continue-run">Continue Run <span class="key">${esc(STYLE_BY_ID[saved.style].name)} · Room ${Math.min(7, saved.nextStep + 1)}</span></button>
         <button class="btn btn--ghost btn--wide btn--half" data-act="open-style">Start New Run</button>`
      : `<button class="btn btn--large btn--primary" data-act="open-style">Start Night Run <span class="key">Enter the district</span></button>`;

    this.uiRoot.innerHTML = `
      <div class="screen screen--title">
        <div class="title-badge">ROGUELIKE BEAT 'EM UP<br/>NIGHT RUN v1.0</div>
        <div class="title-wrap">
          <div class="title-kicker">A ROGUELIKE BEAT 'EM UP</div>
          <h1 class="logo">NEON <span class="ink-word">INK</span><i class="logo-splat"></i></h1>
          <div class="title-tagline">TAKE BACK THE COLOR.</div>
          <p class="title-blurb">Fight through the drained Night Market, stack Ink Tags, and paint the Chroma Syndicate out of the picture — one run at a time.</p>
          <div class="title-menu">
            ${primaryBtn}
            <button class="btn btn--ghost btn--half" data-act="open-hideout">Hideout <span class="key">${this.meta.inkMarks} marks · ${this.meta.unlocks.length}/${UNLOCKS.length}</span></button>
            <button class="btn btn--ghost btn--half" data-act="open-settings-title">Controls & Options</button>
            <button class="btn btn--ghost btn--wide" data-act="open-howto">How to Play</button>
            ${saved ? `<div class="tiny muted" style="grid-column:1/-1; margin-top:2px;">RUN IN PROGRESS — ${savedLine}</div>` : ''}
          </div>
          <div class="title-meta">
            <span class="chip chip--yellow">INK MARKS <b>${this.meta.inkMarks}</b></span>
            <span class="chip chip--cyan">WINS <b>${this.meta.wins}</b></span>
            <span class="chip">BEST RUN <b>${totalTime}</b></span>
            <span class="chip">BEST COMBO <b>${this.meta.bestCombo}</b></span>
            ${this.meta.wins > 0 ? `<span class="chip chip--magenta">ASCENSION <b>0–${maxAscension(this.meta)}</b></span>` : ''}
          </div>
        </div>
        <div class="title-foot">
          <span>KEYBOARD + CONTROLLER · FULLY REMAPPABLE · 3 INPUT PROFILES</span>
          <span class="title-version">CODE-DRAWN · SYNTH AUDIO · 60 FPS TARGET</span>
        </div>
        ${this.howToOpen ? this.howToHtml() : ''}
      </div>`;
  }

  private howToHtml(): string {
    return `
      <div class="overlay" data-act="howto-backdrop">
        <div class="panel panel--pad" style="width: 760px; max-height: 610px; overflow-y: auto; padding: 22px 26px;" data-act="noop">
          <div class="row row--between" style="margin-bottom: 10px;">
            <div class="screen-title" style="font-size: 30px;">HOW TO <em>PLAY</em></div>
            <button class="btn btn--ghost btn--small" data-act="close-howto">Close</button>
          </div>
          <div class="comic-grid" style="grid-template-columns: 1fr 1fr; gap: 12px;">
            <div class="panel panel--pad" style="padding: 13px 14px;">
              <h3 class="cyan" style="font-family: var(--font-display); font-size: 14px; letter-spacing: 0.6px; margin-bottom: 6px;">1 · PICK YOUR ROUTE</h3>
              <p class="small" style="line-height: 1.35; color: var(--paper); font-weight: 500;">Each Night Run is six rooms + The Curator. Skirmish and Elite rooms drop Ink Tags; Supply sells gear for Chroma; Refuge heals or grants a random tag. The full map is visible from the start.</p>
            </div>
            <div class="panel panel--pad" style="padding: 13px 14px;">
              <h3 class="cyan" style="font-family: var(--font-display); font-size: 14px; letter-spacing: 0.6px; margin-bottom: 6px;">2 · FIGHT WITH STYLE</h3>
              <p class="small" style="line-height: 1.35; color: var(--paper); font-weight: 500;">Attack chains Jab → Cross → Finisher. Dash through attacks with brief invulnerability; jump to avoid low hits, then Attack in the air for a dive kick. Fill the Ink meter to 100 and fire an Ink Burst. When an enemy flashes a warning shape, move or dash out.</p>
            </div>
            <div class="panel panel--pad" style="padding: 13px 14px;">
              <h3 class="cyan" style="font-family: var(--font-display); font-size: 14px; letter-spacing: 0.6px; margin-bottom: 6px;">3 · BUILD YOUR RUN</h3>
              <p class="small" style="line-height: 1.35; color: var(--paper); font-weight: 500;">Stack Ink Tags across Fists, Flow, Ink, and Grit. Thick Skin, Fresh Coat, and Second Wind keep you alive; Echo Jab, Splat Dash, Aftershock and Chromatic Echo turn fights into fireworks. Tags reset when the run ends — Ink Marks and Hideout unlocks stay.</p>
            </div>
            <div class="panel panel--pad" style="padding: 13px 14px;">
              <h3 class="cyan" style="font-family: var(--font-display); font-size: 14px; letter-spacing: 0.6px; margin-bottom: 6px;">4 · MAKE IT YOURS</h3>
              <p class="small" style="line-height: 1.35; color: var(--paper); font-weight: 500;">Open Controls & Options to remap every keyboard action and controller button, save three independent profiles, tune stick deadzone, vibration, screen shake, and volume. Esc and controller Start always pause. Controller movement uses the left stick and D-pad.</p>
            </div>
          </div>
          <div class="note-box note-box--cyan" style="margin-top: 12px;"><b>Death ends the run.</b> You keep the Ink Marks you earned and can spend them in the Hideout. Win once to unlock Ascension 0–5 for harder runs.</div>
        </div>
      </div>`;
  }

  // ── HIDEOUT ──────────────────────────────────────────────────────────────

  private renderHideout(): void {
    this.screen = 'hideout';
    this.input.setEnabled(false);
    this.sound.setMusic('off');
    this.scene.setShowcase(1, true);
    this.hideHud();
    const cards = UNLOCKS.map((u) => {
      const owned = this.meta.unlocks.includes(u.id);
      const afford = this.meta.inkMarks >= u.cost;
      return `
        <div class="unlock-card panel ${owned ? 'is-owned' : 'is-locked'}">
          <div class="unlock-top">
            <div class="unlock-icon" style="background:${u.kind === 'style' ? 'var(--magenta)' : u.kind === 'tag' ? 'var(--yellow)' : 'var(--green)'}; color:${u.kind === 'style' ? 'var(--paper)' : 'var(--ink)'}">${u.glyph}</div>
            <span class="unlock-kind">${u.kind.toUpperCase()}</span>
          </div>
          <div class="unlock-name">${esc(u.name)}</div>
          <div class="unlock-desc">${esc(u.description)}</div>
          ${owned
            ? `<div class="unlock-price">✓ UNLOCKED</div>`
            : `<button class="btn btn--small ${afford ? 'btn--yellow' : ''}" data-act="buy-unlock" data-unlock="${u.id}" ${afford ? '' : 'disabled'}>Unlock · ${u.cost} marks</button>`}
        </div>`;
    }).join('');
    this.uiRoot.innerHTML = `
      <div class="screen screen--scroll">
        <div class="screen-head">
          <div>
            <div class="screen-kicker">HIDEOUT</div>
            <h2 class="screen-title">SPEND YOUR <em>INK MARKS</em></h2>
            <p class="screen-sub">Permanent unlocks apply to future Night Runs. You have <b class="yellow">${this.meta.inkMarks} Ink Marks</b> to spend.</p>
          </div>
          <div class="row">
            <span class="chip chip--yellow">INK MARKS <b>${this.meta.inkMarks}</b></span>
            <button class="btn btn--ghost btn--small" data-act="go-title">← Title</button>
          </div>
        </div>
        <div class="hideout-grid">${cards}</div>
        <p class="small muted" style="margin-top: 12px;">Win a Night Run to unlock Ascension 0–5. Ink Marks are earned at the end of every run: 2 per room cleared, 4 per elite defeated, and 15 for defeating The Curator.</p>
      </div>`;
  }

  // ── STYLE SELECT ─────────────────────────────────────────────────────────

  private renderStyle(): void {
    this.screen = 'style';
    this.input.setEnabled(false);
    this.sound.setMusic('off');
    this.scene.setShowcase(1, true);
    this.hideHud();
    const ascMax = maxAscension(this.meta);
    if (this.selectedAscension > ascMax) this.selectedAscension = ascMax;
    if (!isStyleUnlocked(this.selectedStyle, this.meta)) this.selectedStyle = 'street';

    const styleCards = STYLES.map((s) => {
      const unlocked = isStyleUnlocked(s.id, this.meta);
      const selected = this.selectedStyle === s.id;
      const check = unlocked ? (selected ? 'SELECTED' : 'CHOOSE') : `LOCKED · ${UNLOCK_BY_ID[s.unlockId!]?.cost ?? '?'} marks`;
      return `
        <button class="style-card ${selected ? 'is-selected' : ''} ${unlocked ? '' : 'is-locked'}" data-act="select-style" data-style="${s.id}" ${unlocked ? '' : 'disabled'}>
          <div class="style-glyph" style="background:${s.color}">${s.glyph}</div>
          <div>
            <div class="style-name">${esc(s.name)}</div>
            <div class="style-tagline" style="color:${s.color}">${esc(s.tagline.toUpperCase())}</div>
            <div class="style-desc">${esc(s.description)}</div>
          </div>
          <div class="style-check ${unlocked ? '' : 'is-locked'}">${check}</div>
        </button>`;
    }).join('');

    const ascPills = ASCENSIONS.map((a) => {
      const enabled = a.level <= ascMax;
      const active = this.selectedAscension === a.level;
      return `<button class="pill ${active ? 'is-active' : ''}" data-act="select-asc" data-asc="${a.level}" ${enabled ? '' : 'disabled'} title="${esc(a.description)}">${a.level === 0 ? '0 · STANDARD' : `ASC ${a.level}`}</button>`;
    }).join('');
    const ascDef = ASCENSIONS[this.selectedAscension] ?? ASCENSIONS[0]!;
    const preferredSeed = `INK-${makeSeed('').replace(/^-/, '')}`;

    this.uiRoot.innerHTML = `
      <div class="screen">
        <div class="screen-head">
          <div>
            <div class="screen-kicker">START A NIGHT RUN</div>
            <h2 class="screen-title">PICK YOUR <em>STYLE</em></h2>
            <p class="screen-sub">One run, three districts, six rooms, one Curator. Choose how you want to paint the town.</p>
          </div>
          <button class="btn btn--ghost btn--small" data-act="go-title">← Title</button>
        </div>
        <div class="style-layout">
          <div class="style-list">
            ${styleCards}
            <div class="note-box note-box--cyan small" style="margin-top: 2px;"><b>Roguelike rules:</b> rooms, shops, rewards and encounters are rolled from the run seed. Death ends the run; Ink Marks and Hideout unlocks persist. Rooms get a taste of their district's color back every time you clear one.</div>
          </div>
          <div class="style-side">
            <div class="panel panel--pad">
              <div class="summary-stats">
                <div class="summary-stat"><span>INK MARKS</span><b class="yellow">${this.meta.inkMarks}</b></div>
                <div class="summary-stat"><span>RUNS / WINS</span><b>${this.meta.runs} / ${this.meta.wins}</b></div>
                <div class="summary-stat"><span>BEST RUN</span><b>${this.meta.bestTimeMs !== null ? fmtTime(this.meta.bestTimeMs) : '—'}</b></div>
                <div class="summary-stat"><span>UNLOCKS</span><b>${this.meta.unlocks.length}/${UNLOCKS.length}</b></div>
              </div>
            </div>
            <div class="panel panel--pad">
              <label class="field-label" for="seed-input">RUN SEED <span class="muted" style="font-family: var(--font-body); letter-spacing: 0; font-weight: 500;">(optional)</span></label>
              <input id="seed-input" class="input" type="text" maxlength="20" spellcheck="false" autocomplete="off" placeholder="${esc(preferredSeed)}" value="${esc(this.seedInput)}" />
              <div class="tiny muted" style="margin-top: 5px;">Same seed + style = same map and encounters. Leave blank for a fresh seed.</div>
            </div>
            <div class="panel panel--pad">
              <span class="field-label">ASCENSION</span>
              <div class="pill-row">${ascPills}</div>
              <div class="small" style="margin-top: 8px; line-height: 1.25;"><b class="yellow">${esc(ascDef.name)}</b><br/><span class="muted">${ascMax === 0 ? 'Win a Night Run once to unlock Ascension difficulty levels 1–5.' : esc(ascDef.description)}</span></div>
            </div>
            <div style="margin-top: auto; display: flex; flex-direction: column; gap: 10px;">
              <button class="btn btn--magenta btn--large btn--block" data-act="begin-run">Start Night Run →</button>
              <div class="tiny muted" style="text-align: center;">Style: <b style="color: var(--paper);">${esc(STYLE_BY_ID[this.selectedStyle].name)}</b> · Ascension <b style="color: var(--paper);">${this.selectedAscension}</b></div>
            </div>
          </div>
        </div>
      </div>`;
  }

  private renderIntro(): void {
    this.screen = 'intro';
    this.uiRoot.innerHTML = `
      <div class="screen screen--scroll" style="background: rgba(4,5,16,0.84);">
        <div class="screen-head">
          <div>
            <div class="screen-kicker">NIGHT RUN · PROLOGUE</div>
            <h2 class="screen-title">THE CITY LOST ITS <span class="accent-magenta">COLOR</span></h2>
          </div>
          <button class="btn btn--ghost btn--small" data-act="intro-back">← Back</button>
        </div>
        <div class="comic-grid">
          <div class="comic-panel panel">
            <div class="comic-art comic-art--1"><div class="art-bars"><i></i><i></i><i></i><i></i><i></i></div><div class="big-glyph" style="position:absolute; right:14px; top:10px; font-size:44px; color:rgba(255,244,224,0.18);">01</div></div>
            <div class="comic-text"><div class="comic-no">PANEL 01 · THE DRAIN</div><h3>Overnight, the neon went grey.</h3><p>The Chroma Syndicate switched on their Drain towers and siphoned the Night Market dry. Lanterns dimmed. Arcades went dark. The color was gone.</p></div>
          </div>
          <div class="comic-panel panel">
            <div class="comic-art comic-art--2"><div class="art-eye"></div><div class="big-glyph" style="position:absolute; right:14px; bottom:8px; font-size:30px; color:rgba(255,244,224,0.22);">CURATOR</div></div>
            <div class="comic-text"><div class="comic-no">PANEL 02 · THE CURATOR</div><h3>One curator keeps every shade.</h3><p>At the top of the Rooftop Marquee, The Curator guards the stolen palette with a paint roller the size of a streetlamp. Nobody has taken a color back.</p></div>
          </div>
          <div class="comic-panel panel">
            <div class="comic-art comic-art--3"><div class="art-rays"></div><div class="big-glyph">RIN</div><div class="art-bars"><i></i><i></i><i></i><i></i><i></i></div></div>
            <div class="comic-text"><div class="comic-no">PANEL 03 · ONE CAN LEFT</div><h3>Rin has a plan and a full ink tank.</h3><p>Six rooms. Three districts. One very large brush to break. Every fight she wins throws a little color back into the street — and every Ink Tag makes her harder to stop.</p></div>
          </div>
        </div>
        <div class="row row--between" style="margin-top: auto; padding-top: 16px;">
          <div class="small muted">You are <b class="cyan">Rin</b>. Style <b class="yellow">${esc(STYLE_BY_ID[this.run?.style ?? 'street'].name)}</b> · Ascension <b class="yellow">${this.run?.ascension ?? 0}</b> · Seed <b class="yellow">${esc(this.run?.seed ?? '')}</b></div>
          <button class="btn btn--magenta btn--large" data-act="intro-done">Hit the Streets →</button>
        </div>
      </div>`;
  }

  private cancelIntro(): void {
    this.sound.play('ui_back');
    if (this.run) {
      clearSavedRun();
      this.run = null;
    }
    this.savedRunExists = false;
    this.selectedStyle = this.pickInitialStyle();
    this.renderStyle();
  }

  // ── MAP ──────────────────────────────────────────────────────────────────

  private enterMap(): void {
    if (!this.run) return;
    this.hideHud();
    this.input.setEnabled(false);
    this.sound.setMusic('off');
    this.screen = 'map';
    this.paused = false;
    this.activeNode = null;
    this.abandonArmed = false;
    if (this.run.reward === null && this.run.shop === null && this.run.result === null) {
      saveRun(this.run);
      this.savedRunExists = true;
    }
    this.scene.setShowcase(this.currentDistrict(), true);
    this.renderMap();
  }

  private currentDistrict(): DistrictId {
    const run = this.run;
    if (!run) return 1;
    if (run.nextStep >= 6) return 3;
    const step = Math.min(5, run.nextStep);
    return run.map.steps[step]![0]!.district ?? 1;
  }

  private completePathForStep(run: RunState, step: number): { nodeId: string; type: NodeType; label: string } | null {
    const p = run.path.find((e) => e.step === step && e.cleared);
    if (!p) return null;
    return { nodeId: p.nodeId, type: p.type, label: NODE_META[p.type].label };
  }

  private nodeButtonHtml(run: RunState, node: MapNode, status: 'cleared' | 'available' | 'future' | 'skipped'): string {
    const meta = NODE_META[node.type];
    const cls = [`map-node`, `node--${node.type}`, `is-${status}`];
    const clickable = status === 'available';
    const disabled = !clickable ? 'disabled' : '';
    const act = clickable ? `data-act="choose-node" data-node="${node.id}"` : '';
    return `
      <button class="${cls.join(' ')}" ${act} ${disabled}>
        <span class="node-icon" style="background:${node.type === 'skirmish' ? 'var(--cyan)' : node.type === 'elite' ? 'var(--yellow)' : node.type === 'supply' ? 'var(--green)' : node.type === 'refuge' ? 'var(--orange)' : 'var(--magenta)'}; color:${node.type === 'boss' ? 'var(--paper)' : 'var(--ink)'}">${meta.glyph}</span>
        <span>
          <span class="node-label">${esc(node.label)}${status === 'skipped' ? ' <small class="muted" style="font-family:var(--font-body); font-weight:600;">· skipped</small>' : ''}</span>
          <span class="node-sub" style="display:block;">${esc(node.type === 'boss' ? (run.ascension > 0 ? 'Final boss · Ascension ' + run.ascension : 'Final boss of the Night Run.') : meta.subtitle)}</span>
        </span>
      </button>`;
  }

  private renderMap(): void {
    const run = this.run;
    if (!run) return;
    this.screen = 'map';
    this.input.setEnabled(false);
    this.sound.setMusic('off');
    this.hideHud();
    const next = run.nextStep;

    const districtCols = ([1, 2, 3] as DistrictId[]).map((d) => {
      const stepIdxs = [(d - 1) * 2, (d - 1) * 2 + 1];
      let inner = '';
      for (const s of stepIdxs) {
        const nodes = run.map.steps[s]!;
        const statusBase = s < next ? 'completed' : s === next ? 'current' : 'future';
        let rows = '';
        if (statusBase === 'completed') {
          const chosen = this.completePathForStep(run, s);
          for (const n of nodes) {
            if (chosen && chosen.nodeId === n.id) rows += this.nodeButtonHtml(run, n, 'cleared');
            else rows += this.nodeButtonHtml(run, n, 'skipped');
          }
        } else if (statusBase === 'current') {
          for (const n of nodes) rows += this.nodeButtonHtml(run, n, 'available');
        } else {
          for (const n of nodes) rows += this.nodeButtonHtml(run, n, 'future');
        }
        inner += `<div class="step-label">ROOM ${String(s + 1).padStart(2, '0')}${statusBase === 'current' ? ' · CHOOSE ONE' : ''}</div><div class="node-list">${rows}</div>`;
      }
      if (d === 3) {
        const bossStatus = next > 6 ? 'cleared' : next === 6 ? 'available' : 'future';
        inner += `<div class="boss-row"><div class="step-label">FINAL ROOM${next === 6 ? ' · BOSS' : ''}</div><div class="node-list">${this.nodeButtonHtml(run, run.map.boss, bossStatus === 'available' ? 'available' : bossStatus === 'cleared' ? 'cleared' : 'future')}</div></div>`;
      }
      return `
        <div class="district-col panel">
          <div>
            <div class="district-head"><div><div class="district-no">DISTRICT 0${d}</div><div class="district-name">${esc(DISTRICT_NAMES[d])}</div></div><div class="tiny muted" style="text-align:right; max-width:90px; line-height:1.1;">${esc(DISTRICT_SUBTITLES[d])}</div></div>
          </div>
          ${inner}
        </div>`;
    }).join('');

    const tagEntries = Object.entries(run.tags).filter(([, c]) => c > 0);
    const tagsHtml = tagEntries.length > 0 ? tagEntries.map(([id, c]) => miniTagHtml(id, c)).join('') : `<span class="empty-note">No Ink Tags yet. Clear a Skirmish or Elite room to earn one.</span>`;
    const hpPct = Math.round((run.hp / run.maxHp) * 100);
    const inkPct = Math.round((run.ink / BASE_INK_CAP) * 100);
    const style = STYLE_BY_ID[run.style];
    this.uiRoot.innerHTML = `
      <div class="screen">
        <div class="screen-head" style="margin-bottom: 10px;">
          <div>
            <div class="screen-kicker">NIGHT RUN · SEED ${esc(run.seed)}</div>
            <h2 class="screen-title" style="font-size: 32px;">CHOOSE YOUR <em>ROUTE</em></h2>
          </div>
          <div class="row">
            <span class="chip chip--cyan">${esc(style.name.toUpperCase())}${run.ascension > 0 ? ` · ASC ${run.ascension}` : ''}</span>
            <span class="chip chip--magenta">ROOMS CLEARED <b>${run.path.length}/7</b></span>
          </div>
        </div>
        <div class="map-body">
          <div class="map-districts">${districtCols}</div>
          <div class="map-side">
            <div class="panel">
              <div class="side-title">RIN · LOADOUT</div>
              <div class="hp-ink-bars">
                <div class="row row--between small"><span class="muted">HEALTH</span><b class="mono">${run.hp} / ${run.maxHp}</b></div>
                <div class="mini-bar mini-bar--hp"><i style="width:${hpPct}%"></i></div>
                <div class="row row--between small"><span class="muted">INK (CARRIES OVER)</span><b class="mono">${run.ink} / ${BASE_INK_CAP}</b></div>
                <div class="mini-bar mini-bar--ink"><i style="width:${inkPct}%"></i></div>
              </div>
              <div style="margin-top: 10px;">
                <div class="stat-line"><span>Chroma</span><b class="yellow mono">${run.chroma}</b></div>
                <div class="stat-line"><span>Reward rerolls</span><b class="mono">${run.rerolls}</b></div>
                <div class="stat-line"><span>Chroma earned</span><b class="mono">${run.stats.chromaEarned}</b></div>
                <div class="stat-line"><span>Kills</span><b class="mono">${run.stats.kills}</b></div>
                <div class="stat-line"><span>Max combo</span><b class="mono">${run.stats.maxCombo}</b></div>
              </div>
            </div>
            <div class="panel" style="flex:1 1 auto; overflow:hidden; display:flex; flex-direction:column;">
              <div class="side-title">INK TAGS (${tagEntries.reduce((a, [, c]) => a + c, 0)})</div>
              <div class="tag-strip">${tagsHtml}</div>
            </div>
            <div class="panel" style="padding: 10px 12px;">
              <button class="btn btn--small btn--block ${this.abandonArmed ? 'btn--danger' : 'btn--ghost'}" data-act="abandon-run">${this.abandonArmed ? 'Confirm Abandon Run' : 'Abandon Run'}</button>
              <div class="tiny muted" style="margin-top: 6px; line-height: 1.25;">${this.abandonArmed ? 'Click again to end this run. You keep partial Ink Marks.' : 'Ends the run as a defeat. You keep Ink Marks earned so far.'}</div>
            </div>
          </div>
        </div>
      </div>`;
  }

  // ── REWARD / SHOP / REFUGE ───────────────────────────────────────────────

  private renderReward(): void {
    const run = this.run;
    if (!run || !run.reward) return;
    this.screen = 'reward';
    this.input.setEnabled(false);
    this.sound.setMusic('off');
    this.hideHud();
    this.scene.setShowcase(this.activeNode?.district ?? this.currentDistrict(), true);
    const reward = run.reward;
    const node = this.activeNode;
    const nodeLabel = node ? NODE_META[node.type].label : (reward.elite ? 'Elite' : 'Skirmish');
    const cards = reward.choices.map((id) => {
      const def = TAG_BY_ID[id]!;
      return tagCardHtml(def, { count: tagCount(run.tags, id), action: 'choose-reward', dataTag: `data-tag="${id}"`, footer: tagCount(run.tags, id) > 0 ? `Stack ${tagCount(run.tags, id)} → ${tagCount(run.tags, id) + 1} of ${def.maxStacks}` : (def.stackable ? `New · stack up to ${def.maxStacks}` : 'New · unique') });
    }).join('');
    const owned = Object.entries(run.tags).filter(([, c]) => c > 0);
    const ownedHtml = owned.length ? owned.map(([id, c]) => miniTagHtml(id, c)).join('') : `<span class="empty-note">Your first Ink Tag will appear here.</span>`;
    this.uiRoot.innerHTML = `
      <div class="screen screen--scroll" style="background: linear-gradient(180deg, rgba(5,6,18,0.82), rgba(5,6,18,0.94));">
        <div class="screen-head" style="margin-bottom: 10px;">
          <div>
            <div class="screen-kicker">${esc(nodeLabel.toUpperCase())} CLEARED · PICK ONE INK TAG</div>
            <h2 class="screen-title">CHOOSE YOUR <em>EDGE</em></h2>
            <p class="screen-sub">${reward.elite ? 'Elite rooms roll better rarities. ' : ''}Tags stack or combine for the rest of this run — they reset when the run ends.</p>
          </div>
          <div class="row"><span class="chip chip--yellow">CHROMA <b>${run.chroma}</b></span><span class="chip chip--cyan">HP <b>${run.hp}/${run.maxHp}</b></span></div>
        </div>
        <div class="reward-grid">${cards}</div>
        <div class="reward-actions" style="margin-top: 14px;">
          <button class="btn btn--ghost" data-act="reroll-reward" ${run.rerolls > 0 ? '' : 'disabled'}>↻ Reroll choices <span class="key">${run.rerolls} token${run.rerolls === 1 ? '' : 's'} left</span></button>
          <span class="small muted">Pick the tag that best fits your build. Rerolling spends one token.</span>
        </div>
        <div class="panel panel--pad" style="margin-top: 12px; padding: 10px 14px;">
          <div class="side-title" style="margin-bottom: 6px;">YOUR INK TAGS</div>
          <div class="owned-strip">${ownedHtml}</div>
        </div>
      </div>`;
  }

  private renderShop(node: MapNode): void {
    const run = this.run;
    if (!run) return;
    if (!run.shop) openShop(run, node);
    const shop = run.shop!;
    this.screen = 'shop';
    this.input.setEnabled(false);
    this.sound.setMusic('off');
    this.hideHud();
    this.scene.setShowcase(node.district, true);
    const offersHtml = shop.offers.map((o) => this.shopOfferHtml(run, o)).join('');
    this.uiRoot.innerHTML = `
      <div class="screen">
        <div class="screen-head">
          <div>
            <div class="screen-kicker">${esc(DISTRICT_NAMES[node.district].toUpperCase())} · SUPPLY</div>
            <h2 class="screen-title">VENDING <em>MACHINE</em></h2>
            <p class="screen-sub">Spend Chroma on one run-saving upgrade. Prices rise with district and Ascension.</p>
          </div>
          <div class="row">
            <span class="chip chip--yellow">CHROMA <b>${run.chroma}</b></span>
            <span class="chip chip--cyan">HP <b>${run.hp}/${run.maxHp}</b></span>
            <span class="chip">REROLLS <b>${run.rerolls}</b></span>
          </div>
        </div>
        <div class="shop-grid">${offersHtml}</div>
        <div class="row row--between" style="margin-top: auto; padding-top: 14px;">
          <span class="small muted">All sales are final. Unspent Chroma is lost when the run ends.</span>
          <button class="btn btn--yellow" data-act="leave-shop">Leave Supply →</button>
        </div>
      </div>`;
  }

  private shopOfferHtml(run: RunState, o: ShopOffer): string {
    const check = canBuyOffer(run, o);
    let icon = '?'; let bg = 'var(--green)'; let iconColor = 'var(--ink)'; let extra = '';
    if (o.kind === 'tag' && o.tagId) {
      const def = TAG_BY_ID[o.tagId]!;
      icon = def.glyph; bg = ARCHETYPE_COLOR[def.archetype]; iconColor = 'var(--ink)';
      extra = `<div class="row row--between"><span class="tiny muted">${ARCHETYPE_LABEL[def.archetype]} · ${def.rarity.toUpperCase()}</span><span class="tiny muted">${tagCount(run.tags, def.id) > 0 ? `Stack ${tagCount(run.tags, def.id)} → ${tagCount(run.tags, def.id) + 1}` : (def.stackable ? 'New' : 'Unique')}</span></div>`;
    } else if (o.kind === 'heal') {
      icon = 'HP'; bg = 'var(--green)';
    } else if (o.id === 'utility-offer' && o.name.includes('Reroll')) {
      icon = 'RR'; bg = 'var(--cyan)';
    } else {
      icon = 'HP+'; bg = 'var(--yellow)'; extra = `<div class="tiny muted">Permanent for this run.</div>`;
    }
    return `
      <div class="offer-card panel ${o.sold ? 'is-sold' : ''}">
        <div class="offer-top">
          <div class="offer-icon" style="background:${bg}; color:${iconColor}">${icon}</div>
          <div class="offer-price">${o.price} <span class="tiny muted">CHROMA</span></div>
        </div>
        <div class="offer-name">${esc(o.name)}</div>
        <div class="offer-desc">${esc(o.description)}</div>
        ${extra}
        <button class="btn btn--block btn--small ${check.ok ? 'btn--yellow' : 'btn--ghost'}" data-act="buy-offer" data-offer="${o.id}" ${check.ok ? '' : 'disabled'}>${o.sold ? 'Sold' : check.ok ? 'Buy' : esc(check.reason)}</button>
      </div>`;
  }

  private renderRefuge(node: MapNode): void {
    const run = this.run;
    if (!run) return;
    this.screen = 'refuge';
    this.input.setEnabled(false);
    this.sound.setMusic('off');
    this.hideHud();
    this.scene.setShowcase(node.district, true);
    const healAmt = Math.ceil(run.maxHp * 0.3);
    const full = run.hp >= run.maxHp;
    this.uiRoot.innerHTML = `
      <div class="screen">
        <div class="screen-head">
          <div>
            <div class="screen-kicker">${esc(DISTRICT_NAMES[node.district].toUpperCase())} · REFUGE</div>
            <h2 class="screen-title">A QUIET <em>CORNER</em></h2>
            <p class="screen-sub">Take a breath before the next room. You can only choose one — then the road moves on.</p>
          </div>
          <div class="row">
            <span class="chip chip--cyan">HP <b>${run.hp}/${run.maxHp}</b></span>
            <span class="chip chip--yellow">CHROMA <b>${run.chroma}</b></span>
            <button class="btn btn--ghost btn--small" data-act="refuge-back">← Back to map</button>
          </div>
        </div>
        <div class="refuge-grid">
          <button class="choice-card" data-act="refuge-rest" ${full ? 'disabled' : ''}>
            <div class="choice-icon" style="background: var(--green); color: var(--ink);">HP</div>
            <h3>REST</h3>
            <p>Patch up and catch your breath. Heal <b class="good">30% of max HP</b> (${healAmt} HP${full ? ' — already full' : `, up to ${Math.min(run.maxHp, run.hp + healAmt)} HP`}).</p>
            <span class="choice-go">${full ? 'HP IS FULL — UNAVAILABLE' : 'CHOOSE REST →'}</span>
          </button>
          <button class="choice-card" data-act="refuge-meditate">
            <div class="choice-icon" style="background: var(--magenta); color: var(--paper);">TAG</div>
            <h3>MEDITATE</h3>
            <p>Sketch a new move into your routine. Gain a <b class="magenta">random Ink Tag</b> from the current pool, including any Hideout unlocks you own.</p>
            <span class="choice-go">CHOOSE MEDITATE →</span>
          </button>
        </div>
        <div class="small muted" style="margin-top: 16px; text-align:center;">Refuge heals trigger Fresh Coat too. Choosing neither is free — back out to reconsider your route.</div>
      </div>`;
  }

  private leaveRefugeScreen(): void {
    if (this.screen !== 'refuge') return;
    this.sound.play('ui_back');
    this.activeNode = null;
    this.enterMap();
  }

  // ── COMBAT ───────────────────────────────────────────────────────────────

  private startCombat(node: MapNode): void {
    const run = this.run;
    if (!run) return;
    const encounter = generateEncounter(node, run.ascension);
    const sim = new CombatSim({
      loadout: {
        style: run.style, tags: { ...run.tags }, ascension: run.ascension,
        hp: run.hp, maxHp: run.maxHp, ink: run.ink, secondWindUsed: !!run.flags.secondWindUsed,
      },
      waves: encounter.waves, district: node.district, nodeType: node.type,
      seed: `${run.seed}:${node.id}:${run.path.length}:${run.ascension}`,
    });
    this.sim = sim;
    this.activeNode = node;
    this.toastLayer.innerHTML = '';
    this.screen = 'combat';
    this.paused = false;
    this.abandonArmed = false;
    this.pauseAbandonArmed = false;
    this.lastCombo = 0;
    this.scene.startCombat(sim);
    this.sound.setMusic(node.type === 'boss' ? 'boss' : 'stage', true);
    this.renderCombatHud(node);
    this.input.setEnabled(true);
    // Drain the initial waveStart event on the next frame (handleSimEvents) so banners/audio fire.
  }

  private renderCombatHud(node: MapNode): void {
    const run = this.run!;
    const style = STYLE_BY_ID[run.style];
    this.uiRoot.innerHTML = '';
    this.howToOpen = false;
    this.hudEl.classList.remove('is-hidden');
    this.hudEl.innerHTML = `
      <div class="hud-top">
        <div class="hud-card hud-player">
          <div class="hud-name">RIN <span style="background:${style.color}; color:#080812;">${esc(style.name.toUpperCase())}${run.ascension > 0 ? ` · ASC ${run.ascension}` : ''}</span></div>
          <div class="bar bar-hp"><i id="hud-hp-fill"></i><span id="hud-hp-text">100 / 100</span></div>
          <div class="bar bar-ink" id="hud-ink-bar"><i id="hud-ink-fill"></i><span id="hud-ink-text">INK 0 / 100</span></div>
        </div>
        <div class="hud-boss is-hidden" id="hud-boss">
          <div class="hud-boss-name">THE CURATOR <span id="hud-boss-phase">PHASE 1</span></div>
          <div class="bar bar-boss"><i id="hud-boss-fill"></i></div>
        </div>
        <div class="hud-card hud-run">
          <div class="hud-chroma"><span>CHROMA</span><b id="hud-chroma">0</b></div>
          <div class="hud-wave"><span id="hud-room-type">${esc(NODE_META[node.type].label.toUpperCase())}</span><b id="hud-wave">WAVE 1/2</b></div>
        </div>
      </div>
      <div class="hud-combo" id="hud-combo"><b id="hud-combo-num">2</b><span>HIT COMBO</span></div>
      <div class="hud-hints" id="hud-hints"></div>
      <div class="hud-banner" id="hud-banner"></div>`;
    this.hudRefs = {
      hpFill: document.getElementById('hud-hp-fill')!, hpText: document.getElementById('hud-hp-text')!,
      inkBar: document.getElementById('hud-ink-bar')!, inkFill: document.getElementById('hud-ink-fill')!, inkText: document.getElementById('hud-ink-text')!,
      chroma: document.getElementById('hud-chroma')!, wave: document.getElementById('hud-wave')!, roomType: document.getElementById('hud-room-type')!,
      bossWrap: document.getElementById('hud-boss')!, bossFill: document.getElementById('hud-boss-fill')!, bossPhase: document.getElementById('hud-boss-phase')!,
      comboWrap: document.getElementById('hud-combo')!, comboNum: document.getElementById('hud-combo-num')!,
      hints: document.getElementById('hud-hints')!, banner: document.getElementById('hud-banner')!,
    };
    this.updateHudHints();
    this.refreshHud();
  }

  private updateHudHints(): void {
    if (!this.hudRefs) return;
    const kb = this.input.keyboard;
    const pad = this.input.gamepad;
    const isPad = this.input.lastDevice === 'gamepad';
    const b = (action: Action): string => {
      if (isPad) {
        if (action === 'left' || action === 'right' || action === 'up' || action === 'down') return 'STICK';
        const btn = pad[action as GamepadAction];
        return PAD_BUTTON_LABELS[btn] ?? `BTN ${btn}`;
      }
      const code = kb[action];
      return code ? keyLabel(code) : '—';
    };
    const hints: Array<[string, string]> = [
      [b('attack'), 'Attack'], [b('jump'), 'Jump'], [b('dash'), 'Dash'], [b('special'), 'Ink Burst'],
      [isPad ? 'D-PAD' : 'WASD', 'Move'], [isPad ? 'START' : 'ESC', 'Pause'],
    ];
    this.hudRefs.hints.innerHTML = hints.map(([key, label]) => `<span class="hint"><kbd>${esc(key)}</kbd>${esc(label)}</span>`).join('');
  }

  private refreshHud(): void {
    const sim = this.sim;
    const refs = this.hudRefs;
    if (!sim || !refs) return;
    const p = sim.player;
    const hpPct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
    refs.hpFill.style.width = `${hpPct}%`;
    refs.hpText.textContent = `${Math.max(0, Math.ceil(p.hp))} / ${p.maxHp}`;
    const inkPct = Math.max(0, Math.min(100, (p.ink / BASE_INK_CAP) * 100));
    refs.inkFill.style.width = `${inkPct}%`;
    refs.inkText.textContent = p.ink >= BASE_INK_CAP ? 'INK BURST READY!' : `INK ${Math.floor(p.ink)} / ${BASE_INK_CAP}`;
    refs.inkBar.classList.toggle('is-full', p.ink >= BASE_INK_CAP);
    refs.chroma.textContent = String(this.activeRunChroma(sim));
    const total = sim.totalWaves;
    if (this.activeNode?.type === 'boss') {
      refs.wave.textContent = 'FINAL BOSS';
      refs.roomType.textContent = 'ROOFTOP MARQUEE';
    } else {
      refs.wave.textContent = `WAVE ${Math.min(sim.waveIndex + 1, total)}/${total}`;
    }
    const boss = sim.enemies.find((e) => e.kind === 'curator');
    if (boss) {
      refs.bossWrap.classList.remove('is-hidden');
      refs.bossFill.style.width = `${Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100))}%`;
      refs.bossPhase.textContent = boss.ai.boss?.phase === 2 ? 'PHASE 2 · ENRAGED' : 'PHASE 1';
    } else {
      refs.bossWrap.classList.add('is-hidden');
    }
    const combo = sim.comboCount;
    if (combo >= 2) {
      refs.comboWrap.classList.add('is-on');
      refs.comboNum.textContent = String(combo);
      if (combo !== this.lastCombo) {
        refs.comboWrap.classList.remove('is-pop');
        // force reflow for restart animation
        void refs.comboWrap.offsetWidth;
        refs.comboWrap.classList.add('is-pop');
      }
    } else {
      refs.comboWrap.classList.remove('is-on');
    }
    this.lastCombo = combo;
  }

  private activeRunChroma(sim: CombatSim): number {
    const run = this.run;
    if (!run) return 0;
    const mul = Math.max(0.5, 1 - 0.05 * run.ascension);
    return run.chroma + Math.round((sim as unknown as { rawChroma: number }).rawChroma * mul);
  }

  private showBanner(title: string, sub = '', variant: 'normal' | 'danger' | 'clear' = 'normal'): void {
    const refs = this.hudRefs;
    if (!refs) return;
    const el = refs.banner;
    el.innerHTML = `${esc(title)}${sub ? `<small>${esc(sub)}</small>` : ''}`;
    el.classList.remove('is-show', 'is-danger', 'is-clear');
    if (variant === 'danger') el.classList.add('is-danger');
    if (variant === 'clear') el.classList.add('is-clear');
    void el.offsetWidth;
    el.classList.add('is-show');
    if (this.bannerTimer) clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => {
      el.classList.remove('is-show');
    }, 1650);
  }

  private handleSimEvents(events: SimEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'hit': {
          const k = ev.kind;
          if (k === 'zone' || k === 'stain' || k === 'thorns') break;
          if (k === 'finisher' || (ev.heavy && (ev.amount ?? 0) >= 12)) this.sound.play('hit_finisher');
          else if (ev.heavy) this.sound.play('hit_heavy');
          else this.sound.play('hit_light');
          if (ev.heavy) this.input.rumble(0.25, 0.18, 55);
          break;
        }
        case 'playerHit': this.sound.play('player_hit'); this.input.rumble(0.55, 0.35, 110); break;
        case 'ko': if (ev.kind === 'curator') { /* bossDown handles */ } else this.sound.play('ko'); this.input.rumble(0.3, 0.2, 60); break;
        case 'swing': this.sound.play(ev.move === 'finisher' || ev.move === 'cross' ? 'swing_heavy' : 'swing'); break;
        case 'dash': this.sound.play('dash'); break;
        case 'jump': this.sound.play('jump'); break;
        case 'land':
        case 'thud': this.sound.play('land'); break;
        case 'burstStart': this.sound.play('burst_start'); break;
        case 'burst': this.sound.play('burst'); this.input.rumble(0.6, 0.45, 140); break;
        case 'shockwave': this.sound.play('shockwave'); break;
        case 'puddle': this.sound.play('puddle'); break;
        case 'puddleBurst': this.sound.play('puddleBurst'); break;
        case 'blast': this.sound.play('blast'); break;
        case 'wave': this.sound.play('wave'); break;
        case 'bolt': this.sound.play('bolt'); break;
        case 'shoot': this.sound.play('shoot'); break;
        case 'bossSlam': this.sound.play('boss_slam'); this.input.rumble(0.8, 0.5, 180); break;
        case 'bossPhase': this.sound.play('boss_phase'); this.input.rumble(0.9, 0.6, 260); this.showBanner('PHASE 2', 'THE CURATOR IS ENRAGED', 'danger'); break;
        case 'bossDown': this.sound.play('boss_down'); this.input.rumble(0.9, 0.6, 300); break;
        case 'bossWallHit': this.sound.play('boss_wall'); this.input.rumble(0.6, 0.4, 140); break;
        case 'bossRain': this.sound.play('boss_rain'); break;
        case 'playerDown': this.sound.play('player_down'); this.input.rumble(0.9, 0.6, 280); break;
        case 'secondWind': this.sound.play('second_wind'); this.input.rumble(0.4, 0.3, 100); break;
        case 'heal': this.sound.play('heal'); break;
        case 'mark': this.sound.play('mark'); break;
        case 'shieldAbsorb': this.sound.play('shield'); break;
        case 'stainTick': this.sound.play('stain_tick'); break;
        case 'telegraph': {
          if (ev.kind === 'curator') this.sound.play('boss_windup');
          else if (ev.kind === 'gilded' || ev.kind === 'neon_rusher') this.sound.play('telegraph');
          break;
        }
        case 'waveStart': {
          const n = ev.amount ?? 1;
          const isBoss = this.activeNode?.type === 'boss';
          this.showBanner(isBoss ? 'THE CURATOR' : `WAVE ${n}`, isBoss ? 'FINAL BOSS · ROOFTOP MARQUEE' : `${DISTRICT_NAMES[this.activeNode?.district ?? 1].toUpperCase()} · ${NODE_META[this.activeNode?.type ?? 'skirmish'].label.toUpperCase()}`, isBoss ? 'danger' : 'normal');
          if (n === 1 && isBoss) this.sound.play('boss_phase');
          break;
        }
        case 'waveClear': this.sound.play('wave_clear'); this.showBanner('WAVE CLEAR', 'KEEP THE PRESSURE ON', 'clear'); break;
        case 'roomClear': {
          this.sound.play('room_clear');
          const boss = this.activeNode?.type === 'boss';
          this.showBanner(boss ? 'CURATOR DOWN' : 'ROOM CLEAR', boss ? 'THE COLOR RETURNS' : 'COLOR RESTORED · +HEALTH ON CLEAR', 'clear');
          this.sound.play('unlock');
          break;
        }
        default: break;
      }
    }
  }

  private finishCombat(): void {
    const sim = this.sim;
    const node = this.activeNode;
    const run = this.run;
    if (!sim || !node || !run) return;
    const summary = sim.getOutcome();
    this.input.setEnabled(false);
    this.sound.setMusic('off');
    const prevWins = this.meta.wins;
    applyCombatOutcome(run, node, summary);
    this.sim = null;
    this.screen = 'results';
    this.paused = false;
    if (!summary.victory) {
      this.activeNode = null;
      const marks = finalizeRun(run, this.meta, 'defeat');
      saveMeta(this.meta);
      clearSavedRun();
      this.savedRunExists = false;
      this.lastMarks = marks;
      this.lastUnlockedAscension = false;
      this.scene.setShowcase(node.district, false);
      this.renderResults(run, summary, false, false);
      return;
    }
    if (node.type === 'boss') {
      this.activeNode = null;
      const marks = finalizeRun(run, this.meta, 'victory');
      saveMeta(this.meta);
      clearSavedRun();
      this.savedRunExists = false;
      this.lastMarks = marks;
      this.lastUnlockedAscension = prevWins === 0;
      this.scene.setShowcase(3, true);
      this.renderResults(run, summary, true, false);
      return;
    }
    // regular victory: reward screen; reward pending blocks save (prior snapshot stays)
    this.screen = 'reward';
    this.activeNode = node;
    this.scene.setShowcase(node.district, true);
    this.renderReward();
  }

  // ── RESULTS ──────────────────────────────────────────────────────────────

  private lastMarks = 0;
  private lastUnlockedAscension = false;

  private renderResults(run: RunState, summary: CombatSummary | null, victory: boolean, abandoned: boolean): void {
    this.screen = 'results';
    this.input.setEnabled(false);
    this.sound.setMusic('off');
    this.hideHud();
    this.scene.setShowcase(victory ? 3 : this.currentDistrictForRun(run), victory);
    const path = pathSummary(run.map, run.path);
    const marks = run.marksAwarded ?? this.lastMarks;
    const style = STYLE_BY_ID[run.style];
    const sub = victory
      ? `The Curator's roller cracks in half and color floods back into the Night Market. ${this.lastUnlockedAscension ? 'Ascension 0–5 is now unlocked for future runs.' : 'The city remembers your name — at least until the next run.'}`
      : abandoned
        ? 'Run abandoned. The Night Market stays grey for now — but your Ink Marks are safely banked.'
        : "Rin goes down in a splash of ink. The run's Ink Tags are gone, but the Ink Marks you earned are yours to spend in the Hideout.";
    const tagEntries = Object.entries(run.tags).filter(([, c]) => c > 0);
    const tagsHtml = tagEntries.length ? tagEntries.map(([id, c]) => miniTagHtml(id, c)).join('') : `<span class="empty-note">No Ink Tags this run.</span>`;
    const pathHtml = path.length > 0
      ? path.map((p, i) => `<div class="path-item ${i === path.length - 1 && victory && run.path[i]?.type === 'boss' ? 'is-boss' : ''}">${esc(p)}</div>`).join('')
      : `<div class="empty-note">No rooms cleared.</div>`;
    this.uiRoot.innerHTML = `
      <div class="screen">
        <div class="result-panel panel">
          <div class="row row--between" style="align-items:flex-start;">
            <div>
              <div class="screen-kicker">NIGHT RUN REPORT · SEED ${esc(run.seed)}</div>
              <div class="result-banner ${victory ? 'is-win' : 'is-loss'}">${victory ? 'COLOR RESTORED!' : abandoned ? 'RUN ABANDONED' : 'INKED OUT'}</div>
              <p class="result-sub">${esc(sub)}</p>
            </div>
            <button class="btn btn--ghost btn--small" data-act="results-title" style="margin-top: 4px;">Title</button>
          </div>
          <div class="result-grid">
            <div>
              <div class="stat-grid">
                <div class="stat-cell is-gold"><span>INK MARKS EARNED</span><b>+${marks}</b></div>
                <div class="stat-cell"><span>ROOMS CLEARED</span><b>${run.stats.roomsCleared}</b></div>
                <div class="stat-cell"><span>ELITES DEFEATED</span><b>${run.stats.elitesCleared}</b></div>
                <div class="stat-cell"><span>KILLS</span><b>${run.stats.kills}</b></div>
                <div class="stat-cell"><span>MAX COMBO</span><b>${run.stats.maxCombo}</b></div>
                <div class="stat-cell"><span>TIME</span><b>${fmtTime(run.stats.timeMs)}</b></div>
              </div>
              <div class="row row--wrap" style="margin-top: 10px;">
                <span class="chip chip--cyan">${esc(style.name.toUpperCase())}${run.ascension > 0 ? ` · ASC ${run.ascension}` : ''}</span>
                <span class="chip chip--yellow">CHROMA EARNED <b>${run.stats.chromaEarned}</b></span>
                <span class="chip chip--magenta">DAMAGE TAKEN <b>${run.stats.damageTaken}</b></span>
                <span class="chip chip--yellow">TOTAL MARKS <b>${this.meta.inkMarks}</b></span>
              </div>
              <div style="margin-top: 10px;">
                <div class="side-title" style="margin-bottom: 5px;">YOUR INK TAGS</div>
                <div class="owned-strip">${tagsHtml}</div>
              </div>
            </div>
            <div>
              <div class="side-title" style="margin-bottom: 6px;">ROUTE TAKEN</div>
              <div class="path-list">${pathHtml}</div>
              ${victory ? `<div class="note-box note-box--cyan" style="margin-top: 10px;"><b>Ending:</b> The palette is back where it belongs — for now. Try Ascension 0–5, a new style, and the four unlockable Ink Tags.</div>` : `<div class="note-box" style="margin-top: 10px;"><b>Tip:</b> Spend Ink Marks in the Hideout. Unlocking a starting style or new Ink Tags gives every future run more options.</div>`}
            </div>
          </div>
          <div class="result-actions">
            <button class="btn btn--yellow" data-act="results-again">Run Again <span class="key">${esc(style.name)}${run.ascension > 0 ? ` · ASC ${run.ascension}` : ''}</span></button>
            <button class="btn btn--ghost" data-act="results-hideout">Hideout <span class="key">${this.meta.inkMarks} marks</span></button>
            <button class="btn btn--ghost" data-act="results-title">Return to Title</button>
            <span class="small muted" style="margin-left:auto;">${victory ? 'Win recorded.' : 'Marks banked.'}</span>
          </div>
        </div>
      </div>`;
  }

  private currentDistrictForRun(run: RunState): DistrictId {
    if (run.nextStep >= 6) return 3;
    const s = Math.min(5, Math.max(0, run.nextStep));
    return run.map.steps[s]![0]!.district ?? 1;
  }

  // ── PAUSE ────────────────────────────────────────────────────────────────

  private openPause(): void {
    if (this.screen !== 'combat' || !this.sim) return;
    this.paused = true;
    this.pauseAbandonArmed = false;
    this.input.setEnabled(false);
    this.sound.play('ui_click');
    this.sound.setMusic('off');
    this.renderPauseOverlay();
  }

  private renderPauseOverlay(): void {
    this.screen = 'combat';
    this.sound.setMusic('off');
    this.uiRoot.innerHTML = `
      <div class="overlay">
        <div class="pause-panel panel panel--pad">
          <div class="screen-kicker">PAUSED</div>
          <h2>HOLD THAT <span class="magenta">THOUGHT</span></h2>
          <div class="pause-sub">${this.activeNode?.type === 'boss' ? 'The Curator waits.' : 'Take a breath. The ink will keep.'}</div>
          <div class="pause-menu">
            <button class="btn btn--yellow btn--large btn--block" data-act="pause-resume">Resume</button>
            <button class="btn btn--ghost btn--block" data-act="pause-settings">Controls & Options</button>
            <button class="btn btn--small btn--block ${this.pauseAbandonArmed ? 'btn--danger' : 'btn--ghost'}" data-act="pause-abandon">${this.pauseAbandonArmed ? 'Confirm Abandon Run (ends run as defeat)' : 'Abandon Run'}</button>
          </div>
          <div class="pause-note">${this.pauseAbandonArmed ? 'Abandoning ends this run as a defeat. You keep Ink Marks from rooms already cleared.' : 'Esc / controller Start also resumes, even if Pause is remapped.'}<br/>Primary: <b class="cyan">${esc(keyLabel(this.input.keyboard.pause) || '—')}</b> / <b class="cyan">${esc(PAD_BUTTON_LABELS[this.input.gamepad.pause] ?? '—')}</b></div>
        </div>
      </div>`;
  }

  private resumeGame(): void {
    if (!this.paused) return;
    this.paused = false;
    this.pauseAbandonArmed = false;
    this.uiRoot.innerHTML = '';
    this.input.setEnabled(true);
    this.sound.setMusic(this.activeNode?.type === 'boss' ? 'boss' : 'stage', true);
  }

  private abandonFromPause(): void {
    const run = this.run;
    const sim = this.sim;
    const node = this.activeNode;
    if (!run || !node) return;
    // First click arms, second click confirms.
    if (!this.pauseAbandonArmed) {
      this.pauseAbandonArmed = true;
      this.sound.play('ui_click');
      this.renderPauseOverlay();
      return;
    }
    this.sound.play('ui_back');
    if (sim) run.stats.timeMs += Math.round(sim.timeMs);
    this.paused = false;
    this.sim = null;
    this.activeNode = null;
    this.input.setEnabled(false);
    this.sound.setMusic('off');
    const prevWins = this.meta.wins;
    const marks = finalizeRun(run, this.meta, 'defeat');
    saveMeta(this.meta);
    clearSavedRun();
    this.savedRunExists = false;
    this.lastMarks = marks;
    this.lastUnlockedAscension = false;
    this.uiRoot.innerHTML = '';
    this.scene.setShowcase(node.district, false);
    this.renderResults(run, null, false, true);
    void prevWins;
  }

  // ── SETTINGS / CUSTOM CONTROLS ───────────────────────────────────────────

  private openSettings(returnTo: 'title' | 'pause'): void {
    this.cancelCaptureSilently();
    this.settingsReturn = returnTo;
    this.settingsTab = 'keyboard';
    this.conflict = null;
    this.settingsMsg = null;
    this.sound.play('ui_click');
    this.renderSettings();
  }

  private cancelCaptureSilently(): void {
    if (!this.capture && !this.captureHandle) return;
    this.closingSettings = true;
    this.captureHandle?.cancel();
    this.closingSettings = false;
    this.capture = null;
    this.captureHandle = null;
  }

  private closeSettings(): void {
    this.cancelCaptureSilently();
    this.conflict = null;
    this.settingsMsg = null;
    this.input.setEnabled(false);
    this.persistSettings();
    this.sound.play('ui_back');
    if (this.settingsReturn === 'pause' && this.run && this.sim && this.activeNode) {
      this.paused = true;
      this.input.setEnabled(false);
      this.renderCombatHud(this.activeNode);
      this.screen = 'combat';
      this.renderPauseOverlay();
    } else {
      this.showTitle();
    }
  }

  private keyBindingsFor(device: DeviceKind): Array<{ action: string; label: string; hint?: string }> {
    if (device === 'keyboard') {
      return [
        { action: 'left', label: 'Move Left' }, { action: 'right', label: 'Move Right' },
        { action: 'up', label: 'Move Up' }, { action: 'down', label: 'Move Down' },
        { action: 'attack', label: 'Attack', hint: 'Combo: Jab → Cross → Finisher' },
        { action: 'jump', label: 'Jump', hint: 'Attack in the air = dive kick' },
        { action: 'dash', label: 'Dash', hint: 'Brief invulnerability' },
        { action: 'special', label: 'Ink Burst', hint: 'Needs 100 Ink' },
        { action: 'pause', label: 'Pause', hint: 'Esc always pauses too' },
      ];
    }
    return [
      { action: 'attack', label: 'Attack', hint: 'Combo: Jab → Cross → Finisher' },
      { action: 'jump', label: 'Jump', hint: 'Attack in the air = dive kick' },
      { action: 'dash', label: 'Dash', hint: 'Brief invulnerability' },
      { action: 'special', label: 'Ink Burst', hint: 'Needs 100 Ink' },
      { action: 'pause', label: 'Pause', hint: 'Start always pauses too' },
    ];
  }

  private bindingDisplay(device: DeviceKind, action: string): string {
    if (device === 'keyboard') {
      const code = (this.input.keyboard as unknown as Record<string, string>)[action] ?? '';
      return code ? keyLabel(code) : '—';
    }
    const btn = (this.input.gamepad as unknown as Record<string, number>)[action];
    if (typeof btn !== 'number' || btn < 0) return '—';
    return PAD_BUTTON_LABELS[btn] ?? `Button ${btn}`;
  }

  private renderSettings(): void {
    const wasScreen = this.screen;
    this.screen = 'settings';
    this.input.setEnabled(false);
    this.hideHud();
    const profile = this.input.profile;
    const tab = this.settingsTab;
    const rows = this.keyBindingsFor(tab).map(({ action, label, hint }) => {
      const isCapturing = this.capture?.device === tab && this.capture.action === action;
      const val = this.bindingDisplay(tab, action);
      return `
        <div class="bind-row ${isCapturing ? 'is-capturing' : ''}" data-bind-row="${tab}:${action}">
          <div class="bind-action">${esc(label)}${hint ? `<small>${esc(hint)}</small>` : ''}</div>
          <div><span class="kbd-badge ${val === '—' ? 'is-empty' : ''}">${esc(isCapturing ? (tab === 'keyboard' ? 'PRESS A KEY…' : 'PRESS A BUTTON…') : val)}</span></div>
          <button class="btn btn--ghost btn--small" data-act="rebind" data-action="${action}" data-device="${tab}">${isCapturing ? 'Waiting…' : 'Rebind'}</button>
        </div>`;
    }).join('');

    const captureBar = this.capture ? `
      <div class="capture-bar">
        <span><b class="cyan">${this.capture.device === 'keyboard' ? 'Press any key' : 'Press a controller button'}</b> for <b class="yellow">${esc(ACTION_LABEL[this.capture.action as Action] ?? this.capture.action)}</b>. ${this.capture.device === 'keyboard' ? 'Esc cancels.' : 'Start cancels. D-pad, Back, and Guide are reserved.'}</span>
        <button class="btn btn--small btn--ghost" data-act="capture-cancel">Cancel</button>
      </div>` : '';
    const conflictBar = this.conflict ? `
      <div class="conflict-bar">
        <b class="magenta">${esc(String(this.conflict.value === -1 ? '—' : this.conflict.device === 'keyboard' ? keyLabel(String(this.conflict.value)) : (PAD_BUTTON_LABELS[Number(this.conflict.value)] ?? `Button ${this.conflict.value}`)))}</b> is already used by <b class="yellow">${esc(ACTION_LABEL[this.conflict.other as Action] ?? this.conflict.other)}</b>.
        <div class="row">
          <button class="btn btn--small btn--yellow" data-act="conflict-swap">Swap bindings</button>
          <button class="btn btn--small btn--ghost" data-act="conflict-replace">Replace (unbind ${esc(ACTION_LABEL[this.conflict.other as Action] ?? this.conflict.other)})</button>
          <button class="btn btn--small btn--ghost" data-act="conflict-cancel">Keep old</button>
        </div>
      </div>` : '';
    const msgBar = this.settingsMsg ? `<div class="note-box ${this.settingsMsgKind === 'error' ? '' : 'note-box--cyan'}" data-role="settings-msg" style="margin-bottom: 10px; font-size: 15px;">${esc(this.settingsMsg)}</div>` : '';
    const profs = this.settings.profiles.map((p: InputProfile, i: number) => `
      <button class="pill ${this.settings.activeProfile === i ? 'is-active' : ''}" data-act="profile" data-profile="${i}">PROFILE ${String.fromCharCode(65 + i)}</button>`).join('');

    const tabButtons = (['keyboard', 'gamepad'] as DeviceKind[]).map((k) => `
      <button class="tab-btn ${tab === k ? 'is-active' : ''}" data-act="tab" data-tab="${k}">${k === 'keyboard' ? 'KEYBOARD' : 'CONTROLLER'}</button>`).join('');
    const otherName = this.input.lastDevice === 'gamepad' ? 'controller' : 'keyboard';
    this.uiRoot.innerHTML = `
      <div class="screen screen--scroll" style="padding-top: 20px; padding-bottom: 20px;">
        <div class="screen-head" style="margin-bottom: 12px;">
          <div>
            <div class="screen-kicker">OPTIONS</div>
            <h2 class="screen-title">CONTROLS & <em>OPTIONS</em></h2>
            <p class="screen-sub" style="font-size: 17px;">Make it yours. Bindings, profiles, deadzone, rumble, screen shake, and volume save automatically.</p>
          </div>
          <div class="row">
            <span class="chip chip--cyan">ACTIVE PROFILE <b>${String.fromCharCode(65 + this.settings.activeProfile)}</b></span>
            <button class="btn btn--yellow btn--small" data-act="settings-back">← Back</button>
          </div>
        </div>
        <div class="settings-layout">
          <div>
            <div class="panel settings-section" style="padding: 14px 16px;">
              <div class="row row--between" style="margin-bottom: 8px;">
                <h3 style="margin-bottom: 0;">CONTROLS</h3>
                <span class="tiny muted">Last input: ${otherName}</span>
              </div>
              <div class="profile-row">
                <span class="field-label" style="margin: 0;">PROFILE</span>
                ${profs}
                <span class="tiny muted" style="margin-left: auto;">Each profile keeps its own keyboard + controller layout.</span>
              </div>
              <div class="device-tabs">${tabButtons}</div>
              ${captureBar}
              ${conflictBar}
              ${msgBar}
              <div class="bind-table">${rows}</div>
              <div class="row row--wrap" style="margin-top: 10px;">
                <button class="btn btn--ghost btn--small" data-act="reset-device" data-device="${tab}">Reset ${tab === 'keyboard' ? 'keyboard' : 'controller'} defaults</button>
                <button class="btn btn--ghost btn--small" data-act="reset-profile">Reset whole profile</button>
                <span class="tiny muted" style="margin-left: auto;">Changes apply immediately.</span>
              </div>
              ${tab === 'gamepad' ? `<div class="settings-note"><b>Controller movement</b> always uses the left stick and D-pad. Assign any face button, shoulder button, trigger, or stick click above. <b>Start</b> always pauses and cancels capture; Back/D-pad/Guide are reserved for menus.</div>` : `<div class="settings-note"><b>Esc</b> always pauses and cancels menus, even if Pause is rebound. <b>Arrow keys</b> navigate menus. Rebinding capture consumes the next key press; press Esc to cancel.</div>`}
              <div class="status-line"><span class="status-dot" id="pad-status-dot"></span><span id="pad-status">Checking for controller…</span></div>
            </div>
          </div>
          <div>
            <div class="panel settings-section">
              <h3>AUDIO</h3>
              <div class="field">
                <div class="field-head"><span>Master volume</span><b id="vol-master-val">${Math.round(this.settings.volumes.master * 100)}%</b></div>
                <input type="range" min="0" max="1" step="0.05" value="${this.settings.volumes.master}" data-setting="master" aria-label="Master volume" />
              </div>
              <div class="field">
                <div class="field-head"><span>Music volume</span><b id="vol-music-val">${Math.round(this.settings.volumes.music * 100)}%</b></div>
                <input type="range" min="0" max="1" step="0.05" value="${this.settings.volumes.music}" data-setting="music" aria-label="Music volume" />
              </div>
              <div class="field">
                <div class="field-head"><span>Sound effects volume</span><b id="vol-sfx-val">${Math.round(this.settings.volumes.sfx * 100)}%</b></div>
                <input type="range" min="0" max="1" step="0.05" value="${this.settings.volumes.sfx}" data-setting="sfx" aria-label="Sound effects volume" />
              </div>
            </div>
            <div class="panel settings-section">
              <h3>CONTROLLER & FEEL</h3>
              <div class="field">
                <div class="field-head"><span>Stick deadzone</span><b id="deadzone-val">${this.settings.deadzone.toFixed(2)}</b></div>
                <input type="range" min="0.1" max="0.4" step="0.01" value="${this.settings.deadzone}" data-setting="deadzone" aria-label="Controller deadzone" />
                <div class="tiny muted" style="margin-top: 4px;">Higher = more stick drift ignored. Only affects the analog stick.</div>
              </div>
              <div class="row row--wrap" style="gap: 8px;">
                <label class="toggle ${this.settings.rumble ? 'is-on' : ''}"><input type="checkbox" data-setting="rumble" ${this.settings.rumble ? 'checked' : ''} /> VIBRATION</label>
                <label class="toggle ${this.settings.screenShake ? 'is-on' : ''}"><input type="checkbox" data-setting="screenShake" ${this.settings.screenShake ? 'checked' : ''} /> SCREEN SHAKE</label>
              </div>
            </div>
            <div class="note-box note-box--cyan small">
              <b>No lockouts:</b> Esc and controller Start always pause and cancel menus. Menus use arrow keys / D-pad + Enter / A, independent of gameplay bindings. Bot tests use a separate default profile so rebinding never breaks automation.
            </div>
          </div>
        </div>
      </div>`;
    this.lastPadStatus = this.isPadConnected();
    this.updatePadStatusDom();
    void wasScreen;
  }

  private isPadConnected(): boolean {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return false;
    try {
      const pads = navigator.getGamepads();
      return Array.from(pads).some((p) => !!p && p.connected);
    } catch {
      return false;
    }
  }

  private updatePadStatusDom(): void {
    const dot = document.getElementById('pad-status-dot');
    const label = document.getElementById('pad-status');
    if (!dot || !label) return;
    const connected = this.isPadConnected();
    dot.classList.toggle('is-on', connected);
    label.textContent = connected
      ? 'Controller connected — press any button to wake it and test a binding.'
      : 'No controller detected. Connect one and press a button; standard-mapping pads show Xbox-style labels.';
  }

  private beginRebind(device: DeviceKind, action: string): void {
    this.cancelCaptureSilently();
    this.conflict = null;
    this.settingsMsg = null;
    this.settingsMsgKind = 'info';
    this.capture = { device, action };
    this.sound.play('ui_click');
    this.captureHandle = this.input.beginCapture(device, (value) => {
      if (this.closingSettings) return;
      this.capture = null;
      this.captureHandle = null;
      this.resolveCapture(device, action, value);
    }, () => {
      if (this.closingSettings) return;
      this.capture = null;
      this.captureHandle = null;
      this.settingsMsg = 'Rebind cancelled — binding unchanged.';
      this.settingsMsgKind = 'info';
      if (this.screen === 'settings') this.renderSettings();
    });
    if (this.screen === 'settings') this.renderSettings();
  }

  private resolveCapture(device: DeviceKind, action: string, value: string | number): void {
    const validity = this.input.validateBinding(device, action, value);
    if (validity !== 'ok') {
      this.settingsMsg = validity === 'reserved'
        ? (device === 'keyboard'
          ? 'Esc is reserved for pause and menus. Choose another key (bind Pause instead if you want a custom pause key).'
          : 'Start, Back, Guide and D-pad are reserved for pause and menus. Choose a face, shoulder, trigger, or stick-click button.')
        : 'That input cannot be used. Try again.';
      this.settingsMsgKind = 'error';
      this.sound.play('error');
      this.renderSettings();
      return;
    }
    const conflict = this.input.findConflict(device, action, value);
    if (conflict) {
      this.conflict = { device, action, value, other: conflict };
      this.settingsMsg = null;
      this.renderSettings();
      return;
    }
    this.input.setBinding(device, action, value);
    this.settingsMsg = `${ACTION_LABEL[action as Action] ?? action} bound to ${this.bindingDisplay(device, action)}.`;
    this.settingsMsgKind = 'ok';
    this.sound.play('select');
    this.renderSettings();
  }

  private applyConflict(mode: 'swap' | 'replace' | 'cancel'): void {
    const c = this.conflict;
    if (!c) return;
    this.conflict = null;
    if (mode === 'cancel') {
      this.settingsMsg = 'Binding unchanged.';
      this.settingsMsgKind = 'info';
      this.sound.play('ui_back');
    } else if (mode === 'swap') {
      this.input.swapBindings(c.device, c.action, c.other);
      this.settingsMsg = `Swapped ${ACTION_LABEL[c.action as Action] ?? c.action} and ${ACTION_LABEL[c.other as Action] ?? c.other}.`;
      this.settingsMsgKind = 'ok';
      this.sound.play('select');
    } else {
      this.input.clearBinding(c.device, c.other);
      this.input.setBinding(c.device, c.action, c.value);
      this.settingsMsg = `${ACTION_LABEL[c.action as Action] ?? c.action} bound to ${this.bindingDisplay(c.device, c.action)}. ${ACTION_LABEL[c.other as Action] ?? c.other} is now unbound.`;
      this.settingsMsgKind = 'ok';
      this.sound.play('select');
    }
    this.renderSettings();
  }

  // ── UI input handlers ────────────────────────────────────────────────────

  private handleUiInput(e: Event): void {
    const target = e.target as HTMLInputElement;
    if (target.id === 'seed-input') {
      const formatted = fmtSeedInput(target.value);
      this.seedInput = formatted;
      if (target.value !== formatted) target.value = formatted;
      return;
    }
    const setting = target.dataset.setting;
    if (!setting) return;
    if (setting === 'master' || setting === 'music' || setting === 'sfx') {
      const v = Math.max(0, Math.min(1, Number(target.value)));
      this.settings.volumes[setting] = v;
      const label = document.getElementById(`vol-${setting}-val`);
      if (label) label.textContent = `${Math.round(v * 100)}%`;
      this.sound.setVolumes(this.settings.volumes);
      if (setting === 'sfx' && this.screen === 'settings') {
        // preview click at new volume occasionally (cheap)
        this.sound.play('ui_hover');
      }
    } else if (setting === 'deadzone') {
      const v = Math.max(0.1, Math.min(0.4, Number(target.value)));
      this.settings.deadzone = v;
      const label = document.getElementById('deadzone-val');
      if (label) label.textContent = v.toFixed(2);
    }
    saveSettings(this.settings);
  }

  private handleUiChange(e: Event): void {
    const target = e.target as HTMLInputElement;
    if (target.id === 'seed-input') {
      this.seedInput = fmtSeedInput(target.value);
      target.value = this.seedInput;
      return;
    }
    const setting = target.dataset.setting;
    if (!setting) return;
    if (setting === 'rumble' || setting === 'screenShake') {
      this.settings[setting] = target.checked;
      target.closest('.toggle')?.classList.toggle('is-on', target.checked);
      if (setting === 'screenShake') this.scene.setShakeEnabled(target.checked);
      this.persistSettings();
    } else if (setting === 'deadzone' || setting === 'master' || setting === 'music' || setting === 'sfx') {
      this.persistSettings();
    }
  }

  // ── ACTION DISPATCH ──────────────────────────────────────────────────────

  private handleAction(act: string, data: Record<string, string | undefined>): void {
    if (!this.ready) return;
    switch (act) {
      // title
      case 'noop': break;
      case 'howto-backdrop': this.sound.play('ui_back'); this.howToOpen = false; this.renderTitle(); break;
      case 'open-howto': this.sound.play('ui_click'); this.howToOpen = true; this.renderTitle(); break;
      case 'close-howto': this.sound.play('ui_back'); this.howToOpen = false; this.renderTitle(); break;
      case 'continue-run': this.continueRun(); break;
      case 'open-style': this.sound.play('ui_click'); this.selectedStyle = this.pickInitialStyle(); this.selectedAscension = 0; this.seedInput = ''; this.renderStyle(); break;
      case 'open-hideout': this.sound.play('ui_click'); this.renderHideout(); break;
      case 'open-settings-title': this.openSettings('title'); break;
      case 'go-title': this.goTitle(); break;

      // style select
      case 'select-style': {
        const id = data.style as StyleId;
        if (id && isStyleUnlocked(id, this.meta)) {
          this.selectedStyle = id;
          this.sound.play('ui_click');
          this.settings.lastStyle = id;
          saveSettings(this.settings);
          const active = document.activeElement as HTMLElement | null;
          const act2 = active?.getAttribute('data-act');
          this.renderStyle();
          if (act2) this.refocus(`[data-act="${act2}"][data-style="${id}"]`);
        }
        break;
      }
      case 'select-asc': {
        const n = Number(data.asc ?? 0);
        if (Number.isFinite(n) && n >= 0 && n <= maxAscension(this.meta)) {
          this.selectedAscension = n;
          this.sound.play('ui_click');
          this.renderStyle();
        }
        break;
      }
      case 'begin-run': this.beginRun(); break;

      // intro
      case 'intro-done': {
        this.sound.play('select');
        this.meta.seenIntro = true;
        saveMeta(this.meta);
        this.enterMap();
        break;
      }
      case 'intro-back': this.cancelIntro(); break;

      // map
      case 'choose-node': if (data.node) this.chooseMapNode(data.node); break;
      case 'abandon-run': this.abandonRunFromMap(); break;

      // refuge
      case 'refuge-back': this.leaveRefugeScreen(); break;
      case 'refuge-rest': this.pickRefuge('rest'); break;
      case 'refuge-meditate': this.pickRefuge('meditate'); break;

      // shop
      case 'buy-offer': if (data.offer) this.buyOffer(data.offer); break;
      case 'leave-shop': this.doLeaveShop(); break;

      // reward
      case 'choose-reward': if (data.tag) this.pickReward(data.tag); break;
      case 'reroll-reward': this.doRerollReward(); break;

      // pause
      case 'pause-resume': this.resumeGame(); break;
      case 'pause-settings': this.openSettings('pause'); break;
      case 'pause-abandon': this.abandonFromPause(); break;

      // hideout
      case 'buy-unlock': if (data.unlock) this.buyUnlock(data.unlock); break;

      // results
      case 'results-title': this.goTitle(); break;
      case 'results-hideout': this.sound.play('ui_click'); this.run = null; this.renderHideout(); break;
      case 'results-again': this.playAgain(); break;

      // settings
      case 'settings-back': this.closeSettings(); break;
      case 'profile': {
        const idx = Number(data.profile);
        if (Number.isInteger(idx)) {
          this.cancelCaptureSilently();
          this.input.setActiveProfile(idx);
          this.conflict = null; this.settingsMsg = null;
          this.sound.play('ui_click');
          this.settings.activeProfile = idx;
          this.renderSettings();
        }
        break;
      }
      case 'tab': {
        const t = data.tab as DeviceKind;
        if (t === 'keyboard' || t === 'gamepad') {
          this.cancelCaptureSilently();
          this.conflict = null; this.settingsMsg = null;
          this.settingsTab = t;
          this.sound.play('ui_click');
          this.renderSettings();
        }
        break;
      }
      case 'rebind': {
        const device = (data.device as DeviceKind) ?? this.settingsTab;
        const action = data.action ?? 'attack';
        this.beginRebind(device, action);
        break;
      }
      case 'capture-cancel': {
        this.captureHandle?.cancel();
        break;
      }
      case 'conflict-swap': this.applyConflict('swap'); break;
      case 'conflict-replace': this.applyConflict('replace'); break;
      case 'conflict-cancel': this.applyConflict('cancel'); break;
      case 'reset-device': {
        const device = (data.device as DeviceKind) ?? this.settingsTab;
        this.input.resetDevice(device);
        this.settingsMsg = `${device === 'keyboard' ? 'Keyboard' : 'Controller'} defaults restored for Profile ${String.fromCharCode(65 + this.settings.activeProfile)}.`;
        this.settingsMsgKind = 'ok';
        this.sound.play('select');
        this.renderSettings();
        break;
      }
      case 'reset-profile': {
        this.input.resetProfile();
        this.settingsMsg = `Profile ${String.fromCharCode(65 + this.settings.activeProfile)} reset to defaults.`;
        this.settingsMsgKind = 'ok';
        this.sound.play('select');
        this.renderSettings();
        break;
      }
      default: break;
    }
  }

  private refocus(selector: string): void {
    try {
      const el = this.uiRoot.querySelector(selector) as HTMLElement | null;
      el?.focus({ preventScroll: true });
    } catch { /* noop */ }
  }

  private continueRun(): void {
    const run = loadSavedRun();
    if (!run) {
      this.savedRunExists = false;
      this.toast('No saved run found.');
      this.renderTitle();
      return;
    }
    this.sound.play('select');
    this.run = run;
    this.savedRunExists = false;
    this.enterMap();
  }

  private beginRun(): void {
    if (!isStyleUnlocked(this.selectedStyle, this.meta)) {
      this.sound.play('error');
      this.toast('That style is locked. Unlock it in the Hideout first.');
      return;
    }
    const ascOk = this.selectedAscension <= maxAscension(this.meta);
    if (!ascOk) { this.selectedAscension = 0; }
    const rawSeed = fmtSeedInput(this.seedInput);
    const seed = rawSeed || (`INK-` + makeSeed('').replace(/^-/, ''));
    this.run = startRun(seed, this.selectedStyle, this.selectedAscension, this.meta);
    saveRun(this.run);
    this.savedRunExists = true;
    this.sound.play('select');
    if (!this.meta.seenIntro) {
      this.screen = 'intro';
      this.hideHud();
      this.input.setEnabled(false);
      this.renderIntro();
    } else {
      this.enterMap();
    }
  }

  private chooseMapNode(nodeId: string): void {
    const run = this.run;
    if (!run) return;
    const node = choicesForRun(run).find((n) => n.id === nodeId);
    if (!node) return;
    this.activeNode = node;
    this.abandonArmed = false;
    if (node.type === 'skirmish' || node.type === 'elite' || node.type === 'boss') {
      this.sound.play('select');
      this.startCombat(node);
    } else if (node.type === 'supply') {
      this.sound.play('ui_click');
      openShop(run, node);
      this.renderShop(node);
    } else if (node.type === 'refuge') {
      this.sound.play('ui_click');
      this.renderRefuge(node);
    }
  }

  private abandonRunFromMap(): void {
    const run = this.run;
    if (!run) return;
    if (!this.abandonArmed) {
      this.abandonArmed = true;
      this.sound.play('ui_click');
      this.renderMap();
      return;
    }
    this.abandonArmed = false;
    const prevWins = this.meta.wins;
    const marks = finalizeRun(run, this.meta, 'defeat');
    saveMeta(this.meta);
    clearSavedRun();
    this.savedRunExists = false;
    this.lastMarks = marks;
    this.lastUnlockedAscension = false;
    this.sound.play('ui_back');
    this.scene.setShowcase(this.currentDistrictForRun(run), false);
    this.renderResults(run, null, false, true);
    void prevWins;
  }

  private pickReward(tagId: string): void {
    const run = this.run;
    if (!run || !run.reward) return;
    if (!run.reward.choices.includes(tagId)) return;
    if (chooseReward(run, tagId)) {
      const def = TAG_BY_ID[tagId]!;
      this.sound.play('select');
      this.toast(`${def.name} added to your build.`);
      this.activeNode = null;
      this.enterMap();
    }
  }

  private doRerollReward(): void {
    const run = this.run;
    if (!run) return;
    if (rerollReward(run)) {
      this.sound.play('reroll');
      this.renderReward();
    } else {
      this.sound.play('error');
    }
  }

  private pickRefuge(choice: 'rest' | 'meditate'): void {
    const run = this.run;
    const node = this.activeNode;
    if (!run || !node) return;
    if (choice === 'rest' && run.hp >= run.maxHp) {
      this.sound.play('error');
      return;
    }
    const res = chooseRefuge(run, node, choice);
    saveRun(run);
    this.sound.play(choice === 'rest' ? 'heal' : 'select');
    if (choice === 'rest') this.toast(`Rested: HP restored to ${run.hp}/${run.maxHp}.`);
    else {
      const def = res.tagId ? TAG_BY_ID[res.tagId] : null;
      this.toast(def ? `Meditated: gained ${def.name}.` : 'Meditated: no new tags available.');
    }
    this.activeNode = null;
    this.enterMap();
  }

  private buyOffer(offerId: string): void {
    const run = this.run;
    if (!run) return;
    const res = buyShopOffer(run, offerId);
    if (res.ok) {
      this.sound.play('buy');
      this.toast('Purchased.');
      this.renderShop(this.activeNode!);
    } else {
      this.sound.play('error');
    }
  }

  private doLeaveShop(): void {
    const run = this.run;
    const node = this.activeNode;
    if (!run || !node) return;
    leaveShop(run, node);
    this.sound.play('ui_click');
    this.activeNode = null;
    this.enterMap();
  }

  private buyUnlock(unlockId: string): void {
    if (unlockWithMarks(this.meta, unlockId)) {
      saveMeta(this.meta);
      const def = UNLOCK_BY_ID[unlockId];
      this.sound.play('unlock');
      this.toast(`${def?.name ?? 'Unlock'} unlocked!`);
      this.renderHideout();
    } else {
      this.sound.play('error');
    }
  }

  private playAgain(): void {
    const run = this.run;
    const savedStyle = run?.style ?? 'street';
    const savedAsc = run?.ascension ?? 0;
    this.run = null;
    this.selectedStyle = isStyleUnlocked(savedStyle, this.meta) ? savedStyle : 'street';
    this.selectedAscension = Math.min(savedAsc, maxAscension(this.meta));
    this.seedInput = '';
    this.sound.play('select');
    this.scene.setShowcase(1, true);
    this.renderStyle();
  }

  // ── FRAME LOOP ───────────────────────────────────────────────────────────

  onFrame(deltaMs: number): void {
    if (!this.ready) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (this.lastFrameTime > 0) {
      const dt = now - this.lastFrameTime;
      if (dt > 0 && dt < 250) {
        this.frameTimes.push(dt);
        if (this.frameTimes.length > 180) this.frameTimes.shift();
      }
    }
    this.lastFrameTime = now;
    this.totalFrames++;

    if (this.capture) {
      this.input.updateGamepads();
    }
    if (this.screen === 'settings') {
      this.input.updateGamepads();
      const connected = this.isPadConnected();
      if (connected !== this.lastPadStatus) {
        this.lastPadStatus = connected;
      }
      this.updatePadStatusDom();
      return;
    }
    if (this.paused) {
      if (this.input.pollSystemPause()) this.resumeGame();
      return;
    }
    if (this.screen !== 'combat' || !this.sim) return;

    const sim = this.sim;
    // polling is done once per fixed-step inside advanceTimeFromInput; here drive one render frame's worth of sim
    const dt = Math.min(Math.max(deltaMs, 0), 100);
    this.stepCombat(dt);
  }

  /** Advance combat by dtMs using InputManager polling (one render frame). */
  private stepCombat(dtMs: number): void {
    const sim = this.sim;
    if (!sim || this.screen !== 'combat' || this.paused) return;
    const poll = this.input.poll();
    if (poll.pause) {
      this.openPause();
      return;
    }
    sim.advance(dtMs, poll.frame);
    this.afterCombatAdvance(sim);
  }

  private afterCombatAdvance(sim: CombatSim): void {
    const events = sim.takeEvents();
    if (events.length > 0) {
      this.scene.handleEvents(events);
      this.handleSimEvents(events);
    }
    this.refreshHud();
    if (sim.phase === 'victory') this.scene.setLitTarget(1);
    if (sim.readyToFinish) {
      this.finishCombat();
    }
  }

  // ── DEBUG / TEST / BOT HOOKS ─────────────────────────────────────────────

  private installDebug(): void {
    // Hooks are only exposed with ?test=1 (used by Playwright, bot soak tools, and manual QA).
    let testMode = false;
    try {
      testMode = new URLSearchParams(window.location.search).has('test');
    } catch {
      testMode = false;
    }
    if (!testMode) return;
    const app = this;
    (window as unknown as { __NEONINK__: unknown }).__NEONINK__ = {
      getState: () => ({
        ready: app.ready, screen: app.screen, paused: app.paused,
        avgFps: app.avgFps(), p95FrameMs: app.p95FrameMs(), totalFrames: app.totalFrames,
        errors: [...app.errorLog],
        run: app.run ? app.serializeRun(app.run) : null,
        sim: app.sim ? app.sim.debugSnapshot() : null,
        activeNode: app.activeNode ? { id: app.activeNode.id, type: app.activeNode.type, district: app.activeNode.district, step: app.activeNode.step } : null,
        meta: { ...app.meta, unlocks: [...app.meta.unlocks] },
        activeProfile: app.settings.activeProfile,
        profile: { keyboard: { ...app.input.keyboard }, gamepad: { ...app.input.gamepad } },
        lastDevice: app.input.lastDevice,
        settings: { deadzone: app.settings.deadzone, rumble: app.settings.rumble, screenShake: app.settings.screenShake, volumes: { ...app.settings.volumes } },
        hasSavedRun: app.savedRunExists,
        lastMarks: app.lastMarks,
        audioUnlocked: app.sound.isUnlocked(),
      }),
      currentChoices: () => (app.run ? choicesForRun(app.run).map((n) => ({ id: n.id, type: n.type, district: n.district, label: n.label })) : []),
      startRun: (opts: { seed?: string; style?: StyleId; ascension?: number; skipIntro?: boolean } = {}) => app.debugStartRun(opts),
      unlockAll: () => {
        app.meta.unlocks = UNLOCKS.map((u) => u.id);
        app.meta.inkMarks = 999;
        app.meta.wins = Math.max(1, app.meta.wins);
        app.meta.seenIntro = true;
        saveMeta(app.meta);
        app.toast('Debug: all unlocks granted.');
        if (app.screen === 'title') app.renderTitle();
        else if (app.screen === 'hideout') app.renderHideout();
      },
      setMarks: (n: number) => { app.meta.inkMarks = Math.max(0, Math.round(n)); saveMeta(app.meta); if (app.screen === 'title') app.renderTitle(); },
      setSeenIntro: (v: boolean) => { app.meta.seenIntro = v; saveMeta(app.meta); },
      resetAll: () => {
        try { localStorage.removeItem('neonink.settings.v1'); localStorage.removeItem('neonink.meta.v1'); localStorage.removeItem('neonink.run.v1'); localStorage.removeItem('neonink.bot.v1'); } catch { /* noop */ }
      },
      giveTag: (id: string) => {
        if (!app.run) return false;
        const def = TAG_BY_ID[id];
        if (!def) return false;
        const cur = app.run.tags[id] ?? 0;
        if (cur >= def.maxStacks) return false;
        app.run.tags[id] = cur + 1;
        if (id === 'thick_skin') { app.run.maxHp += 20; app.run.hp = Math.min(app.run.maxHp, app.run.hp + 20); }
        if (app.screen === 'map') app.renderMap();
        return true;
      },
      setHp: (hp: number) => { if (app.run) { app.run.hp = Math.max(1, Math.min(app.run.maxHp, hp)); if (app.screen === 'map') app.renderMap(); } },
      setChroma: (n: number) => { if (app.run) { app.run.chroma = Math.max(0, Math.round(n)); if (app.screen === 'map') app.renderMap(); else if (app.screen === 'shop') app.renderShop(app.activeNode!); } },
      /** Accelerated careful bot run of the current combat via real InputFrames. */
      autoPlayCombat: (maxMs = 180000) => app.debugAutoPlayCombat(maxMs),
      /** Advance combat in accelerated time with optional held input frame (defaults to no input). */
      advanceTime: (ms: number, frame?: Partial<InputFrameLike>) => app.debugAdvanceTime(ms, frame),
      /** Resolve the pending reward automatically (first option). */
      autoPickReward: () => { if (app.run?.reward) app.pickReward(app.run.reward.choices[0]!); },
      /** Debug: auto-win current combat via real outcome summary (for flow tests only). */
      autoWinCombat: () => app.debugAutoWinCombat(),
      getSavedRun: () => loadSavedRun(),
    };
  }

  private serializeRun(run: RunState): unknown {
    return {
      version: run.version, seed: run.seed, style: run.style, ascension: run.ascension, nextStep: run.nextStep,
      path: run.path.map((p) => ({ ...p })), hp: run.hp, maxHp: run.maxHp, ink: run.ink, chroma: run.chroma,
      tags: { ...run.tags }, unlocks: [...run.unlocks], rerolls: run.rerolls, reward: run.reward ? { ...run.reward, choices: [...run.reward.choices] } : null,
      shop: run.shop ? { ...run.shop, offers: run.shop.offers.map((o) => ({ ...o })) } : null,
      flags: { ...run.flags }, stats: { ...run.stats }, result: run.result, marksAwarded: run.marksAwarded,
      map: { seed: run.map.seed, steps: run.map.steps.map((st) => st.map((n) => ({ id: n.id, step: n.step, type: n.type, district: n.district, label: n.label, subtitle: n.subtitle }))), boss: { ...run.map.boss } },
    };
  }

  private debugStartRun(opts: { seed?: string; style?: StyleId; ascension?: number; skipIntro?: boolean }): void {
    const style = opts.style ?? 'street';
    if (!isStyleUnlocked(style, this.meta)) {
      this.meta.unlocks.push(STYLE_BY_ID[style].unlockId!);
    }
    const asc = Math.max(0, Math.min(opts.ascension ?? 0, maxAscension(this.meta)));
    const seed = fmtSeedInput(opts.seed ?? '') || ('INK-' + makeSeed('').replace(/^-/, ''));
    this.meta.seenIntro = !!opts.skipIntro;
    this.run = startRun(seed, style, asc, this.meta);
    saveRun(this.run);
    this.savedRunExists = true;
    this.enterMap();
  }

  private debugAutoWinCombat(): boolean {
    const sim = this.sim;
    const node = this.activeNode;
    const run = this.run;
    if (!sim || !node || !run) return false;
    const summary: CombatSummary = {
      victory: true, hp: Math.max(1, Math.round(sim.player.maxHp * 0.8)), ink: 40, chromaEarned: 20,
      kills: 4, elitesKilled: node.type === 'elite' ? 1 : 0, maxCombo: 9, damageDealt: 120, damageTaken: 15,
      timeMs: 30000, secondWindUsed: false,
    };
    this.input.setEnabled(false);
    this.sound.setMusic('off');
    applyCombatOutcome(run, node, summary);
    this.sim = null;
    if (!summary.victory) return false;
    if (node.type === 'boss') {
      const marks = finalizeRun(run, this.meta, 'victory');
      saveMeta(this.meta); clearSavedRun(); this.savedRunExists = false; this.lastMarks = marks;
      this.scene.setShowcase(3, true); this.activeNode = null;
      this.renderResults(run, summary, true, false);
      return true;
    }
    this.screen = 'reward';
    this.scene.setShowcase(node.district, true);
    this.renderReward();
    this.activeNode = node;
    return true;
  }

  private debugAdvanceTime(ms: number, frameOverride?: Partial<InputFrameLike>): void {
    if (!this.sim || this.screen !== 'combat' || this.paused) return;
    const steps = Math.max(1, Math.floor(ms / STEP_MS));
    for (let i = 0; i < steps; i++) {
      const sim = this.sim;
      if (!sim || this.screen !== 'combat' || this.paused) break;
      const frame: InputFrameLike = frameOverride ? { ...emptyFrame(), ...frameOverride } : emptyFrame();
      sim.stepFixed(frame);
      this.afterCombatAdvance(sim);
    }
  }

  private debugAutoPlayCombat(maxMs = 180000): { victory: boolean; ended: boolean; elapsedMs: number; screen: ScreenName; hp: number; ink: number; timeMs: number } {
    const botState: BotState = makeBotState();
    const simRef = this.sim;
    const started = simRef?.timeMs ?? 0;
    let guard = 0;
    let maxTime = 0;
    while (this.sim && this.screen === 'combat' && !this.paused && guard < 400000) {
      const sim = this.sim;
      const snap = sim.debugSnapshot();
      const frame = botInputForSnapshot(snap, botState);
      sim.stepFixed(frame);
      this.afterCombatAdvance(sim);
      guard++;
      maxTime = Math.max(maxTime, sim.timeMs);
      if (sim.timeMs - started > maxMs) break;
    }
    const elapsed = (simRef ? Math.max(maxTime, simRef.timeMs) - started : 0);
    return {
      victory: this.run?.result === 'victory' || this.screen === 'reward',
      ended: this.screen !== 'combat',
      elapsedMs: Math.round(elapsed),
      screen: this.screen,
      hp: this.run?.hp ?? 0,
      ink: this.run?.ink ?? 0,
      timeMs: Math.round(this.run?.stats.timeMs ?? 0),
    };
  }

  avgFps(): number {
    if (this.frameTimes.length === 0) return 0;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    return avg > 0 ? 1000 / avg : 0;
  }

  p95FrameMs(): number {
    if (this.frameTimes.length === 0) return 0;
    const sorted = this.frameTimes.slice().sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length * 0.95)] ?? 0;
  }
}
