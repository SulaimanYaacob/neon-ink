/**
 * NEON INK application shell: screen flow, roguelike meta, DOM UI, HUD and debug/test hooks.
 * Combat simulation lives in game/combat.ts; rendering in game/GameScene.ts.
 */
import type Phaser from 'phaser';
import { BattleScene } from './game/GameScene';
import {
  CombatSim, MP_CAP, STEP_MS, emptyFrame, type InputFrameLike, type SimEvent,
} from './game/combat';
import { portraitDataUrl, renderCharacterFrame, type SpriteVariant } from './game/pixelChars';
import { ITEM_DEFS, ITEM_KINDS, itemIconDataUrl, type ItemKind } from './game/pixelItems';
import { drawItemIcon } from './game/pixelItems';
import { TAG_ICON_SIZE, drawTagIcon, tagIconDataUrl } from './game/pixelTags';
import {
  ARCHETYPE_COLOR, ARCHETYPE_LABEL, ASCENSIONS, BASE_INK_CAP, DISTRICT_NAMES,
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

export type ScreenName = 'title' | 'settings' | 'style' | 'intro' | 'map' | 'combat' | 'next' | 'shop' | 'refuge' | 'results' | 'hideout';

interface HudRefs {
  hpFill: HTMLElement; hpText: HTMLElement; inkBar: HTMLElement; inkFill: HTMLElement; inkText: HTMLElement;
  chroma: HTMLElement; wave: HTMLElement; roomType: HTMLElement; bossWrap: HTMLElement; bossFill: HTMLElement;
  bossPhase: HTMLElement; comboWrap: HTMLElement; comboNum: HTMLElement; hints: HTMLElement; banner: HTMLElement;
  itemSlot: HTMLElement; itemIcon: HTMLImageElement; itemText: HTMLElement; badge: HTMLElement;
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
      <span class="tag-head">
        <span class="tag-glyph tag-icon"><img src="${tagIconDataUrl(tag.id, 2)}" alt=""></span>
        <span class="tag-meta">
          <span class="tag-name">${esc(tag.name)}</span>
          <span class="tag-kind"><i style="background:${RARITY_COLOR[tag.rarity]}"></i>${tag.rarity} · ${ARCHETYPE_LABEL[tag.archetype].toLowerCase()}</span>
        </span>
      </span>
      <span class="tag-desc">${esc(tag.description)}</span>
      <span class="tag-foot">
        <span class="tag-stack">${esc(opts.footer ?? stack)}</span>
        <span class="tag-take">${opts.price !== undefined ? `${opts.price} chroma` : 'Take'}</span>
      </span>
    </button>`;
}

function miniTagHtml(id: string, count: number): string {
  const def = TAG_BY_ID[id];
  if (!def) return '';
  return `<span class="tag-pill" title="${esc(def.description)}"><img class="tag-pill-icon" src="${tagIconDataUrl(id, 1)}" alt="">${esc(def.name)}${count > 1 ? `<b>x${count}</b>` : ''}</span>`;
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
  private routeOpen = false;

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
    const showNodeDetail = (e: Event): void => {
      const el = (e.target as HTMLElement).closest('[data-detail]') as HTMLElement | null;
      const slot = document.getElementById('node-detail');
      if (el && slot && el.dataset.detail) slot.textContent = el.dataset.detail;
    };
    this.uiRoot.addEventListener('pointerover', (e) => {
      const target = e.target as HTMLElement;
      const btn = target.closest('button');
      showNodeDetail(e);
      if (!btn || btn.disabled) return;
      const rel = e.relatedTarget as Node | null;
      if (rel && btn.contains(rel)) return;
      this.sound.play('ui_hover');
    });
    this.uiRoot.addEventListener('focusin', (e) => showNodeDetail(e));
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
      // Arrow keys move focus on menus, pause and overlays (combat keeps arrows for movement).
      if (!this.isMenuContext()) return;
      if ((e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') && !e.repeat) {
        const active = document.activeElement as HTMLElement | null;
        const tag = active?.tagName ?? '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        e.preventDefault();
        this.moveFocus(e.code === 'ArrowUp' || e.code === 'ArrowLeft' ? -1 : 1);
        return;
      }
      // While paused, the mapped Pause key also resumes (Esc always works regardless).
      if (this.screen === 'combat' && this.paused && !e.repeat && e.code === this.input.keyboard.pause) {
        this.resumeGame();
      }
    });
  }

  private isMenuContext(): boolean {
    return this.ready && (this.screen !== 'combat' || this.paused);
  }

  private menuFocusables(): HTMLElement[] {
    const roots = [this.uiRoot];
    const els: HTMLElement[] = [];
    for (const root of roots) {
      root.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])').forEach((el) => {
        if (el.offsetParent === null) return;
        if (el.classList.contains('overlay') || el.classList.contains('howto-panel')) return;
        els.push(el);
      });
    }
    return els;
  }

  private moveFocus(dir: -1 | 1): void {
    const items = this.menuFocusables();
    if (items.length === 0) return;
    const active = document.activeElement as HTMLElement | null;
    let idx = active ? items.indexOf(active) : -1;
    if (idx < 0) idx = dir > 0 ? 0 : items.length - 1;
    else idx = (idx + dir + items.length) % items.length;
    const el = items[idx]!;
    el.focus({ preventScroll: false });
    this.sound.play('ui_hover');
  }

  private activateFocused(): void {
    const active = document.activeElement as HTMLElement | null;
    if (!active || !this.uiRoot.contains(active)) return;
    if (active.tagName === 'BUTTON' && !(active as HTMLButtonElement).disabled) {
      (active as HTMLButtonElement).click();
    }
  }

  private handleMenuInput(): void {
    if (this.input.isCapturing) return;
    const m = this.input.pollMenu();
    if (m.dir === 'up' || m.dir === 'left') this.moveFocus(-1);
    else if (m.dir === 'down' || m.dir === 'right') this.moveFocus(1);
    else if (m.confirm) this.activateFocused();
    else if (m.back) this.handleEscape();
  }

  private handleEscape(): void {
    if (!this.ready) return;
    if (this.howToOpen) {
      this.howToOpen = false;
      this.sound.play('ui_back');
      if (this.screen === 'settings') this.renderSettings();
      else if (this.screen === 'title') this.renderTitle();
      return;
    }
    if (this.screen === 'settings') {
      if (this.howToOpen) {
        this.howToOpen = false;
        this.renderSettings();
        return;
      }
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
    if (this.screen === 'next') {
      if (this.routeOpen) {
        this.routeOpen = false;
        this.sound.play('ui_back');
        this.renderNext();
        return;
      }
      if (this.abandonArmed) {
        this.abandonArmed = false;
        this.renderNext();
      }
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

  /** Flash the MP bar when a super is attempted without enough mana. */
  private flashMpDenied(): void {
    const bar = this.hudRefs?.inkBar;
    if (!bar) return;
    bar.classList.remove('is-denied');
    void bar.offsetWidth;
    bar.classList.add('is-denied');
    window.setTimeout(() => bar.classList.remove('is-denied'), 320);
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
    this.routeOpen = false;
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

  /** Human label for an action on the last-used device (updates live when rebinding). */
  private actLabel(action: Action): string {
    if (this.input.lastDevice === 'gamepad') {
      if (action === 'left' || action === 'right' || action === 'up' || action === 'down') return 'D-PAD';
      const btn = this.input.gamepad[action as GamepadAction];
      return PAD_BUTTON_LABELS[btn] ?? `BTN ${btn}`;
    }
    const code = this.input.keyboard[action];
    return code ? keyLabel(code) : '-';
  }

  private kbds(parts: string[]): string {
    return parts.map((p) => (p === '+' || p === '/' ? `<i class="combo-plus">${p}</i>` : `<kbd>${esc(p)}</kbd>`)).join('');
  }

  private moveRowsHtml(includeItems = false): string {
    const A = this.actLabel('attack'); const J = this.actLabel('jump'); const D = this.actLabel('defend');
    const L = this.actLabel('left'); const R = this.actLabel('right'); const U = this.actLabel('up'); const Dn = this.actLabel('down');
    const LR = L === R ? L : `${L}/${R}`;
    const rows: Array<{ keys: string; name: string; desc: string }> = [
      { keys: this.kbds([A]), name: 'Attack', desc: '3-hit combo: Jab > Cross > Finisher. Running Attack: Streak. Near an item: Pick Up.' },
      { keys: this.kbds([J]), name: 'Jump', desc: 'Mobility and air attacks. Press Jump again in the air: Double Jump. Air Attack = Dive Kick. Normal hits still land on airborne Rin.' },
      { keys: this.kbds([D]), name: 'Defend / Guard', desc: 'Hold to Block normal and Roll-Breaker hits (chip only). Blocked hits crack your guard ring; when it shatters: GUARD BREAK, 1.2s exposed.' },
      { keys: this.kbds([D, 'tap']), name: 'Perfect Parry', desc: 'Tap Defend just before a normal or Roll-Breaker hit (0.18s window). Negates it and opens CRIT SWEEP.' },
      { keys: this.kbds([A]), name: 'Crit Sweep', desc: 'After a Perfect Parry, press Attack within 0.6s: 0 MP radial crit that launches and cracks enemy poise.' },
      { keys: this.kbds([D, '+', J]), name: 'Evade Roll', desc: '0 MP, i-frames. Dodges normal and Guard-Breaker hits; Roll-Breaker and Low attacks still land.' },
      { keys: this.kbds([D, '+', A]), name: 'Ink Burst', desc: '35 MP · radial knockback blast with invulnerable startup. No arrow held = this super.' },
      { keys: this.kbds([D, '+', LR, '+', A]), name: 'Chroma Wave', desc: '25 MP · hold Left/Right with Defend + Attack. Pierces; turns you that way.' },
      { keys: this.kbds([D, '+', U, '+', A]), name: 'Rising Ink', desc: `30 MP${' '}· hold Up with Defend + Attack. Leaping launcher (Flow: 24 MP).` },
      { keys: this.kbds([D, '+', Dn, '+', A]), name: 'Paint Slam', desc: '30 MP · hold Down with Defend + Attack. Ground AoE. Airborne Defend + Attack = dive slam.' },
    ];
    let html = rows.map((r) => `
      <div class="move-row">
        <span class="move-keys">${r.keys}</span>
        <span class="move-info"><b>${esc(r.name)}</b><small>${esc(r.desc)}</small></span>
      </div>`).join('');
    if (includeItems) {
      html += `<div class="move-items">${ITEM_KINDS.map((k) => `
        <div class="move-item"><img src="${itemIconDataUrl(k)}" alt=""><span><b>${esc(ITEM_DEFS[k].name)}</b><small>${esc(ITEM_DEFS[k].description)}</small></span></div>`).join('')}</div>`;
    }
    return html;
  }

  // ── TITLE ────────────────────────────────────────────────────────────────

  private renderTitle(): void {
    this.screen = 'title';
    const saved = this.savedRunExists ? loadSavedRun() : null;
    const best = this.meta.bestTimeMs !== null ? fmtTime(this.meta.bestTimeMs) : '-';
    const primaryBtn = saved
      ? `<button class="btn btn--paper btn--hero" data-act="continue-run">Continue Run <span class="arrow" aria-hidden="true">&gt;</span></button>`
      : `<button class="btn btn--paper btn--hero" data-act="open-style">Start Night Run <span class="arrow" aria-hidden="true">&gt;</span></button>`;
    const stats = [
      `<span><b>${this.meta.inkMarks}</b> ink marks</span>`,
      `<span><b>${this.meta.wins}</b> wins</span>`,
      `<span>best <b>${best}</b></span>`,
      `<span>combo <b>${this.meta.bestCombo}</b></span>`,
      ...(this.meta.wins > 0 ? [`<span>ascension <b>0–${maxAscension(this.meta)}</b></span>`] : []),
    ].join(`<i>·</i>`);

    this.uiRoot.innerHTML = `
      <div class="screen screen--title">
        <div class="title-wrap">
          <div class="title-kicker">PIXEL BEAT 'EM UP ROGUELIKE</div>
          <h1 class="logo">NEON <span class="ink-word">INK</span></h1>
          <div class="title-menu">
            ${primaryBtn}
            ${saved ? `<button class="btn btn--title" data-act="open-style"><span class="menu-caret">▶</span>New Run</button>` : ''}
            <button class="btn btn--title" data-act="open-movelist"><span class="menu-caret">▶</span>Move List</button>
            <button class="btn btn--title" data-act="open-hideout"><span class="menu-caret">▶</span>Hideout <span class="menu-meta">${this.meta.inkMarks} marks · ${this.meta.unlocks.length}/${UNLOCKS.length}</span></button>
            <button class="btn btn--title" data-act="open-settings-title"><span class="menu-caret">▶</span>Options</button>
          </div>
          <div class="title-stats">${stats}</div>
        </div>
      </div>${this.howToOpen ? this.howToHtml() : ''}`;
  }

  private howToHtml(): string {
    const items = ITEM_KINDS.map((k) => `
      <div class="howto-item">
        <img src="${itemIconDataUrl(k)}" alt="">
        <span><b>${esc(ITEM_DEFS[k].name)}</b><small>${esc(ITEM_DEFS[k].description)}</small></span>
      </div>`).join('');
    return `
      <div class="overlay" data-act="howto-backdrop">
        <div class="howto-panel" data-act="noop">
          <div class="overlay-head">
            <h2 class="overlay-title">MOVE LIST & HOW TO PLAY</h2>
            <button class="btn btn--quiet btn--small" data-act="close-howto">Close [Esc]</button>
          </div>
          <div class="howto-grid">
            <section>
              <h3>THE RUN</h3>
              <p>Pick a fighter, then clear six rooms and The Curator. Each room is one LF2-style arena: beat every wave, then run right through the EXIT gate. Skirmish and Elite rooms award one Ink Tag; Supply sells upgrades for Chroma; Refuge heals or grants a tag. After the gate, the NEXT screen shows your tag reward and the next rooms together. Death ends the run - Ink Marks and Hideout unlocks stay.</p>
              <h3>RUN, JUMP &amp; THE EXIT</h3>
              <p><b>Run:</b> double-tap Left or Right, or hold it for 0.35s. Running Attack is <b>Streak</b>. A running jump keeps its momentum.<br><b>Double Jump:</b> press Jump again in mid-air (one free air jump). Flow jumps higher.<br><b>Jumping</b> is mobility and air-attack positioning: normal attacks still hit airborne Rin; only special classes can be jumped. Walking or running into enemies never pushes them - all bodies are solid.<br><b>Exit gate:</b> when the room is clear the LOCKED gate at the far right opens. Leftover items stay on the floor. Run through EXIT, then pick an Ink Tag and your next room on the NEXT screen.</p>
              <h3 class="howto-sub">UTILITY ITEMS - ATTACK TO PICK UP</h3>
              <div class="howto-items howto-items--side">${items}</div>
            </section>
            <section>
              <h3>THREE BUTTONS + DEFEND COMMANDS</h3>
              <p>Hold <b>Defend</b> to Guard. Commands never remember old directions: <b>Defend + Attack</b> with no arrow held is always <b>Ink Burst</b>; only a direction held at that moment picks Wave, Rising Ink, or Paint Slam. All bindings below update live.</p>
              <div class="move-list">${this.moveRowsHtml(false)}</div>
            </section>
          </div>
          <div class="howto-notes">
            <p><b>MP</b> Start at 50, regenerate 2/s while fighting, gain +3 per clean melee hit and +20 per room clear. Steady Drip and other MP-gain tags increase regeneration.</p>
            <p><b>GUARD RING &amp; PARRY</b> Blocked normal and Roll-Breaker hits chip you and crack your guard ring. When the ring shatters: Guard Break (1.2s exposed). A fresh Defend tap (0.18s) is a Perfect Parry - negate the hit and press Attack within 0.6s for a free Crit Sweep.</p>
            <p><b>ENEMY ATTACK CLASSES</b> <i style="color:var(--red); font-weight:700">RED</i> Guard-Breaker: block and parry fail - roll, jump or outspace. <i style="color:var(--violet); font-weight:700">PURPLE</i> Roll-Breaker: roll fails - block, parry or jump. <i style="color:var(--yellow); font-weight:700">YELLOW</i> Low: jump only - block, roll and parry fail. Normal attacks: block, roll or parry. Guard Badge absorbs one hit of any class.</p>
            <p><b>CRACKS, POISE &amp; ITEMS</b> Strong enemies (Gilded, Neon Rusher, Curator) show visible cracks instead of bars; break them with heavy attacks and Crit Sweeps, then they fortify. Knocked-down fighters are invulnerable through getup + 0.15s. Chroma Bomb replaces your next Attack with a throw.</p>
          </div>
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
      const tint = u.kind === 'style' ? 'var(--magenta)' : u.kind === 'tag' ? 'var(--yellow)' : 'var(--green)';
      const linkedTag = u.kind === 'tag' ? TAGS.find((t) => t.unlockId === u.id) : undefined;
      return `
        <div class="unlock-card ${owned ? 'is-owned' : 'is-locked'}">
          <div class="unlock-icon ${linkedTag ? 'unlock-icon--tag' : ''}" style="background:${tint}; color:#0a0f1c;">${linkedTag ? `<img src="${tagIconDataUrl(linkedTag.id, 2)}" alt="">` : u.glyph}</div>
          <div class="unlock-body">
            <div class="unlock-kind">${u.kind}</div>
            <div class="unlock-name">${esc(u.name)}</div>
            <div class="unlock-desc">${esc(u.description)}</div>
          </div>
          <div class="unlock-side">
            ${owned
              ? `<span class="unlock-owned">Owned</span>`
              : `<button class="btn btn--small ${afford ? 'btn--outline-yellow' : 'btn--quiet'}" data-act="buy-unlock" data-unlock="${u.id}" ${afford ? '' : 'disabled'}>${u.cost} marks</button>`}
          </div>
        </div>`;
    }).join('');
    this.uiRoot.innerHTML = `
      <div class="screen screen--hideout">
        <div class="screen-head">
          <div>
            <h2 class="screen-title">INK MARKS</h2>
            <p class="screen-sub">Permanent unlocks for future runs. You have <b class="yellow">${this.meta.inkMarks} Ink Marks</b>.</p>
          </div>
          <div class="head-actions">
            <button class="btn btn--quiet btn--small" data-act="go-title">&lt; Title</button>
          </div>
        </div>
        <div class="hideout-grid">${cards}</div>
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
      const check = unlocked ? (selected ? 'Selected' : 'Choose') : `Locked · ${UNLOCK_BY_ID[s.unlockId!]?.cost ?? '?'} marks`;
      return `
        <button class="style-card ${selected ? 'is-selected' : ''} ${unlocked ? '' : 'is-locked'}" data-act="select-style" data-style="${s.id}" ${unlocked ? '' : 'disabled'}>
          <span class="style-glyph" style="background:${s.color}">${s.glyph}</span>
          <span class="style-info">
            <span class="style-name">${esc(s.name)}</span>
            <span class="style-tagline" style="color:${s.color}">${esc(s.tagline)}</span>
            <span class="style-desc">${esc(s.description)}</span>
          </span>
          <span class="style-check ${unlocked ? '' : 'is-locked'}">${check}</span>
        </button>`;
    }).join('');

    const ascPills = ASCENSIONS.map((a) => {
      const enabled = a.level <= ascMax;
      const active = this.selectedAscension === a.level;
      return `<button class="pill ${active ? 'is-active' : ''}" data-act="select-asc" data-asc="${a.level}" ${enabled ? '' : 'disabled'} title="${esc(a.description)}">${a.level === 0 ? 'Standard' : `Asc ${a.level}`}</button>`;
    }).join('');
    const ascDef = ASCENSIONS[this.selectedAscension] ?? ASCENSIONS[0]!;
    const preferredSeed = `INK-${makeSeed('').replace(/^-/, '')}`;
    const best = this.meta.bestTimeMs !== null ? fmtTime(this.meta.bestTimeMs) : '-';

    this.uiRoot.innerHTML = `
      <div class="screen screen--style">
        <div class="screen-head">
          <h2 class="screen-title">Choose your <em>style</em></h2>
          <button class="btn btn--quiet btn--small" data-act="go-title">&lt; Title</button>
        </div>
        <div class="style-layout">
          <div class="style-list">${styleCards}</div>
          <div class="style-side">
            <div class="style-meta"><b>${this.meta.inkMarks}</b> marks <i>·</i> ${this.meta.unlocks.length}/${UNLOCKS.length} unlocked <i>·</i> best <b>${best}</b></div>
            <div class="field-block">
              <label class="field-label" for="seed-input">Seed <span>optional</span></label>
              <input id="seed-input" class="input" type="text" maxlength="20" spellcheck="false" autocomplete="off" placeholder="${esc(preferredSeed)}" value="${esc(this.seedInput)}" />
            </div>
            <div class="field-block">
              <div class="field-label">Ascension</div>
              <div class="pill-row">${ascPills}</div>
              <div class="asc-desc"><b>${esc(ascDef.name)}</b><span>${ascMax === 0 ? 'Win a Night Run once to unlock Ascension 1–5.' : esc(ascDef.description)}</span></div>
            </div>
            <button class="btn btn--paper btn--hero" data-act="begin-run">Start Night Run <span class="arrow" aria-hidden="true">&gt;</span></button>
          </div>
        </div>
      </div>`;
  }

  private renderIntro(): void {
    this.screen = 'intro';
    const run = this.run;
    this.uiRoot.innerHTML = `
      <div class="screen screen--intro">
        <div class="screen-head">
          <h2 class="screen-title">The city lost its <em>color</em></h2>
          <button class="btn btn--quiet btn--small" data-act="intro-back">&lt; Back</button>
        </div>
        <div class="comic-grid">
          <div class="comic-panel">
            <div class="comic-art comic-art--1"><div class="art-bars"><i></i><i></i><i></i><i></i><i></i></div><span class="comic-glyph">01</span></div>
            <div class="comic-text"><h3>Overnight, the neon went grey.</h3><p>The Chroma Syndicate switched on their Drain towers and siphoned the Night Market dry.</p></div>
          </div>
          <div class="comic-panel">
            <div class="comic-art comic-art--2"><div class="art-eye"></div><span class="comic-glyph">CURATOR</span></div>
            <div class="comic-text"><h3>One curator keeps every shade.</h3><p>At the top of the Rooftop Marquee, The Curator guards the stolen palette with a roller the size of a streetlamp.</p></div>
          </div>
          <div class="comic-panel">
            <div class="comic-art comic-art--3"><div class="art-rays"></div><span class="comic-glyph">RIN</span></div>
            <div class="comic-text"><h3>Rin has a plan and one full can.</h3><p>Six rooms. Three districts. Every fight she wins throws a little color back into the street.</p></div>
          </div>
        </div>
        <div class="intro-foot">
          <div class="intro-meta">Rin <i>·</i> ${esc(STYLE_BY_ID[run?.style ?? 'street'].name)}${run && run.ascension > 0 ? ` <i>·</i> Asc ${run.ascension}` : ''} <i>·</i> ${esc(run?.seed ?? '')}</div>
          <button class="btn btn--paper" data-act="intro-done">Hit the streets <span class="arrow" aria-hidden="true">&gt;</span></button>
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
    this.routeOpen = false;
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

  private nodeTint(type: NodeType): string {
    return type === 'skirmish' ? 'var(--cyan)' : type === 'elite' ? 'var(--yellow)' : type === 'supply' ? 'var(--green)' : type === 'refuge' ? 'var(--orange)' : 'var(--magenta)';
  }

  private nodeDetail(run: RunState, type: NodeType): string {
    return type === 'boss'
      ? (run.ascension > 0 ? `Final boss · Ascension ${run.ascension}` : 'Final boss of the Night Run')
      : NODE_META[type].subtitle;
  }

  private nodeButtonHtml(
    run: RunState, node: MapNode, status: 'cleared' | 'available' | 'current' | 'future' | 'skipped', readonly = false,
  ): string {
    const meta = NODE_META[node.type];
    const cls = [`map-node`, `node--${node.type}`, `is-${status}`];
    if (readonly) cls.push('is-readonly');
    const clickable = !readonly && status === 'available';
    const disabled = clickable ? '' : 'disabled';
    const act = clickable ? `data-act="choose-node" data-node="${node.id}"` : '';
    const tint = this.nodeTint(node.type);
    const detail = this.nodeDetail(run, node.type);
    const state = status === 'cleared' ? `<span class="node-state">OK</span>` : status === 'skipped' ? `<span class="node-state">-</span>` : `<span class="node-state node-state--go">&gt;</span>`;
    return `
      <button class="${cls.join(' ')}" ${act} ${disabled} data-detail="${esc(detail)}">
        <span class="node-icon" style="background:${tint}; color:#0a0f1c;">${meta.glyph}</span>
        <span class="node-label">${esc(node.label)}</span>
        ${state}
      </button>`;
  }

  /** District columns for the full map (interactive) and the Next screen's route panel (read-only). */
  private routeBoardHtml(run: RunState, readonly = false): string {
    const next = run.nextStep;
    return ([1, 2, 3] as DistrictId[]).map((d) => {
      const stepIdxs = [(d - 1) * 2, (d - 1) * 2 + 1];
      let inner = '';
      for (const s of stepIdxs) {
        const nodes = run.map.steps[s]!;
        const statusBase = s < next ? 'completed' : s === next ? 'current' : 'future';
        let rows = '';
        if (statusBase === 'completed') {
          const chosen = this.completePathForStep(run, s);
          for (const n of nodes) {
            if (chosen && chosen.nodeId === n.id) rows += this.nodeButtonHtml(run, n, 'cleared', readonly);
            else rows += this.nodeButtonHtml(run, n, 'skipped', readonly);
          }
        } else if (statusBase === 'current') {
          for (const n of nodes) rows += this.nodeButtonHtml(run, n, readonly ? 'current' : 'available', readonly);
        } else {
          for (const n of nodes) rows += this.nodeButtonHtml(run, n, 'future', readonly);
        }
        inner += `<div class="step"><div class="step-label">Room ${String(s + 1).padStart(2, '0')}${statusBase === 'current' ? `<b> · ${readonly ? 'next' : 'pick one'}</b>` : ''}</div><div class="node-list">${rows}</div></div>`;
      }
      if (d === 3) {
        const bossStatus = next > 6 ? 'cleared' : next === 6 ? 'current' : 'future';
        const bossCls = bossStatus === 'current' ? (readonly ? 'current' : 'available') : bossStatus === 'cleared' ? 'cleared' : 'future';
        inner += `<div class="step boss-row"><div class="step-label">Final room${next === 6 ? `<b> · ${readonly ? 'next' : 'boss'}</b>` : ''}</div><div class="node-list">${this.nodeButtonHtml(run, run.map.boss, bossCls, readonly)}</div></div>`;
      }
      return `
        <div class="district-col">
          <div class="district-head"><span class="district-no">0${d}</span><span class="district-name">${esc(DISTRICT_NAMES[d])}</span></div>
          ${inner}
        </div>`;
    }).join('');
  }

  private renderMap(): void {
    const run = this.run;
    if (!run) return;
    this.screen = 'map';
    this.input.setEnabled(false);
    this.sound.setMusic('off');
    this.hideHud();
    this.routeOpen = false;
    const next = run.nextStep;
    const districtCols = this.routeBoardHtml(run, false);

    const tagEntries = Object.entries(run.tags).filter(([, c]) => c > 0);
    const tagTotal = tagEntries.reduce((a, [, c]) => a + c, 0);
    const tagsHtml = tagEntries.length > 0 ? tagEntries.map(([id, c]) => miniTagHtml(id, c)).join('') : `<span class="empty-note">No tags yet</span>`;
    const hpPct = Math.round((run.hp / run.maxHp) * 100);
    const inkPct = Math.round((run.ink / BASE_INK_CAP) * 100);
    const style = STYLE_BY_ID[run.style];
    this.uiRoot.innerHTML = `
      <div class="screen screen--map">
        <div class="map-top">
          <div class="map-heading">
            <h2 class="screen-title">Choose your <em>route</em></h2>
            <div class="map-runline">${esc(style.name)}${run.ascension > 0 ? ` · Ascension ${run.ascension}` : ''} <i>·</i> seed ${esc(run.seed)}</div>
          </div>
          <div class="map-vitals">
            <div class="vital"><span>HP</span><div class="mini-bar mini-bar--hp"><i style="width:${hpPct}%"></i></div><b>${run.hp}/${run.maxHp}</b></div>
            <div class="vital"><span>MP</span><div class="mini-bar mini-bar--ink"><i style="width:${inkPct}%"></i></div><b>${run.ink}/${MP_CAP}</b></div>
            <div class="vital-text"><span>Chroma</span><b class="yellow">${run.chroma}</b></div>
            <div class="vital-text"><span>Rerolls</span><b>${run.rerolls}</b></div>
            <div class="vital-text"><span>Cleared</span><b>${run.path.length}/7</b></div>
          </div>
        </div>
        <div class="map-body">
          <div class="map-districts">${districtCols}</div>
        </div>
        <div class="map-tags">
          <span class="tags-label">Ink Tags${tagTotal > 0 ? ` <b>${tagTotal}</b>` : ''}</span>
          <div class="tag-strip">${tagsHtml}</div>
        </div>
        <div class="map-foot">
          <span class="node-detail" id="node-detail">${next === 6 ? 'The Curator waits in the final room.' : 'Pick an available room to continue.'}</span>
          <button class="btn btn--link ${this.abandonArmed ? 'is-danger' : ''}" data-act="abandon-run">${this.abandonArmed ? 'Confirm Abandon Run' : 'Abandon Run'}</button>
        </div>
      </div>`;
  }

  // ── NEXT (post-room hub: Ink Tag reward + next rooms) ──────────────────

  /** The cleared room's type label, from the last path entry (Skirmish / Elite / Supply / Refuge). */
  private clearedRoomLabel(run: RunState): string {
    const last = run.path[run.path.length - 1];
    return last ? NODE_META[last.type].label : 'Room';
  }

  private nextNodeHtml(run: RunState, node: MapNode, locked: boolean): string {
    const meta = NODE_META[node.type];
    const boss = node.type === 'boss';
    const detail = this.nodeDetail(run, node.type);
    const sub = boss && run.ascension > 0 ? `Final boss · Ascension ${run.ascension}` : meta.subtitle;
    const metaLine = `Room ${String(node.step + 1).padStart(2, '0')} · ${DISTRICT_NAMES[node.district]}`;
    const cls = ['map-node', 'next-node', `node--${node.type}`, locked ? 'is-locked' : 'is-available'];
    return `
      <button class="${cls.join(' ')}" data-act="choose-node" data-node="${node.id}" data-detail="${esc(detail)}" ${locked ? 'disabled aria-disabled="true"' : ''}>
        <span class="node-icon" style="background:${this.nodeTint(node.type)}; color:#0a0f1c;">${meta.glyph}</span>
        <span class="next-node-info">
          <span class="next-node-label">${esc(meta.label)}</span>
          <span class="next-node-meta">${esc(metaLine)}</span>
          <span class="next-node-sub">${esc(sub)}</span>
        </span>
        <span class="node-state ${locked ? 'next-node-lock' : 'node-state--go'}">${locked ? 'LOCKED' : 'GO &gt;'}</span>
      </button>`;
  }

  private renderNext(): void {
    const run = this.run;
    if (!run) return;
    this.screen = 'next';
    this.input.setEnabled(false);
    this.sound.setMusic('off');
    this.hideHud();
    this.scene.setShowcase(this.currentDistrict(), true);

    const reward = run.reward && run.reward.choices.length > 0 ? run.reward : null;
    const choices = choicesForRun(run);
    const locked = !!reward;
    const bossNext = run.nextStep === 6;
    const lastCleared = run.path[run.path.length - 1];
    const clearedLabel = this.clearedRoomLabel(run);
    const supportCleared = lastCleared?.type === 'supply' || lastCleared?.type === 'refuge';
    const kicker = `${supportCleared ? 'ROOM CLEARED' : 'STAGE CLEAR'}${lastCleared ? ` · ${clearedLabel}` : ''}`;
    const roomNo = Math.min(run.path.length + 1, 7);
    const roomLabel = `Room ${String(roomNo).padStart(2, '0')} of 7`;
    const style = STYLE_BY_ID[run.style];

    const cards = reward ? reward.choices.map((id) => {
      const def = TAG_BY_ID[id]!;
      const owned = tagCount(run.tags, id);
      return tagCardHtml(def, {
        count: owned,
        action: 'choose-reward',
        dataTag: `data-tag="${id}"`,
        footer: owned > 0 ? `Stack ${owned} > ${owned + 1} of ${def.maxStacks}` : (def.stackable ? `New · stack up to ${def.maxStacks}` : 'New · unique'),
      });
    }).join('') : '';

    const rewardCol = reward ? `
      <section class="next-col next-rewards" aria-label="Ink Tag reward">
        <div class="next-col-head">
          <span class="tags-label">Room reward <b>· Ink Tag</b></span>
          <span class="next-col-note">Pick one for the rest of this run.</span>
        </div>
        <div class="next-reward-grid">${cards}</div>
        <div class="reward-actions next-reward-actions">
          <button class="btn btn--quiet btn--small" data-act="reroll-reward" ${run.rerolls > 0 ? '' : 'disabled'}>Reroll <span class="count">${run.rerolls}</span></button>
          <span class="reward-hint">${run.rerolls > 0 ? `${run.rerolls} reroll token${run.rerolls === 1 ? '' : 's'} left · reroll before picking an Ink Tag` : 'No rerolls left'}</span>
        </div>
      </section>` : `
      <section class="next-col next-rewards is-empty" aria-label="Next room">
        <div class="next-empty-panel">
          <span class="next-empty-mark" aria-hidden="true">&gt;&gt;</span>
          <h3 class="next-empty-title">Choose your next room</h3>
          <p class="next-empty-copy">The road is open. Pick a room on the right to keep the run moving.</p>
          <p class="next-empty-note">${bossNext ? 'Only The Curator is left.' : 'Skirmish and Elite rooms pay an Ink Tag on clear. Supply spends Chroma; Refuge heals or grants a tag.'}</p>
        </div>
      </section>`;

    const roomButtons = choices.map((n) => this.nextNodeHtml(run, n, locked)).join('');
    const hintText = locked
      ? 'Pick an Ink Tag first to unlock the next room.'
      : bossNext
        ? 'Final room: The Curator waits.'
        : `Choose a room to continue · ${roomLabel}`;

    const owned = Object.entries(run.tags).filter(([, c]) => c > 0);
    const ownedHtml = owned.length ? owned.map(([id, c]) => miniTagHtml(id, c)).join('') : `<span class="empty-note">No tags yet</span>`;
    const ownedTotal = owned.reduce((a, [, c]) => a + c, 0);

    this.uiRoot.innerHTML = `
      <div class="screen screen--next ${reward ? 'has-reward' : 'no-reward'} ${this.routeOpen ? 'is-route' : ''}">
        <div class="next-top">
          <div class="next-heading">
            <div class="next-kicker">${esc(kicker)} <i>·</i> ${esc(style.name)}${run.ascension > 0 ? ` · ASC ${run.ascension}` : ''}</div>
            <h2 class="screen-title next-title">NEXT</h2>
          </div>
          <div class="next-vitals" aria-label="Run vitals">
            <div class="vital-text"><span>HP</span><b>${run.hp}/${run.maxHp}</b></div>
            <div class="vital-text"><span>MP</span><b>${run.ink}/${MP_CAP}</b></div>
            <div class="vital-text"><span>Chroma</span><b class="yellow">${run.chroma}</b></div>
            <div class="vital-text"><span>Rerolls</span><b>${run.rerolls}</b></div>
            <div class="vital-text"><span>Cleared</span><b>${run.path.length}/7</b></div>
          </div>
          <div class="next-head-actions">
            <button class="btn btn--quiet btn--small ${this.routeOpen ? 'is-active' : ''}" data-act="toggle-route" aria-pressed="${this.routeOpen}">${this.routeOpen ? 'Hide Route' : 'View Route'}</button>
          </div>
        </div>
        ${this.routeOpen ? `
        <div class="next-route-panel">
          <div class="next-route-head">
            <span class="tags-label">Route <b>· ${esc(style.name)}${run.ascension > 0 ? ` · Ascension ${run.ascension}` : ''}</b></span>
            <span class="next-route-note">Seed ${esc(run.seed)} · ${bossNext ? 'The Curator is next' : `${roomLabel} is next`}</span>
          </div>
          <div class="map-districts next-route-districts">${this.routeBoardHtml(run, true)}</div>
        </div>` : `
        <div class="next-grid">
          ${rewardCol}
          <section class="next-col next-rooms" aria-label="${bossNext ? 'Final room' : 'Next rooms'}">
            <div class="next-col-head">
              <span class="tags-label">${bossNext ? 'Final room' : `Next room${choices.length === 1 ? '' : 's'}`} <b>· ${bossNext ? 'The Curator' : roomLabel}</b></span>
              <span class="next-col-note next-room-hint ${locked ? 'is-locked' : ''}" id="next-room-hint">${esc(hintText)}</span>
            </div>
            <div class="next-room-grid ${choices.length === 1 ? 'is-single' : ''}">${roomButtons}</div>
          </section>
        </div>`}
        <div class="owned-row next-tags">
          <span class="tags-label">Your tags${ownedTotal > 0 ? ` <b>${ownedTotal}</b>` : ''}</span>
          <div class="owned-strip">${ownedHtml}</div>
        </div>
        <div class="next-foot">
          <span class="node-detail" id="node-detail">${locked ? 'Choose one Ink Tag reward to unlock the next room.' : bossNext ? 'The Curator waits in the final room.' : 'Pick a room to continue.'}</span>
          <button class="btn btn--link ${this.abandonArmed ? 'is-danger' : ''}" data-act="abandon-run">${this.abandonArmed ? 'Confirm Abandon Run' : 'Abandon Run'}</button>
        </div>
      </div>`;
  }

  private toggleRoute(): void {
    if (this.screen !== 'next') return;
    this.routeOpen = !this.routeOpen;
    this.sound.play('ui_click');
    this.renderNext();
    this.refocus('[data-act="toggle-route"]');
  }

  private chooseNextNode(nodeId: string): boolean {
    const run = this.run;
    if (!run) return false;
    // Reward pending: room buttons stay locked until an Ink Tag is picked.
    if (run.reward && run.reward.choices.length > 0) {
      this.sound.play('error');
      return false;
    }
    const node = choicesForRun(run).find((n) => n.id === nodeId);
    if (!node) return false;
    this.routeOpen = false;
    this.enterNode(node);
    return true;
  }

  /** Enter a chosen room from the full map or the Next screen (combat / supply shop / refuge). */
  private enterNode(node: MapNode): void {
    const run = this.run;
    if (!run) return;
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

  private renderShop(node: MapNode): void {
    const run = this.run;
    if (!run) return;
    if (!run.shop) openShop(run, node);
    const shop = run.shop!;
    this.screen = 'shop';
    this.input.setEnabled(false);
    this.sound.setMusic('off');
    this.hideHud();
    this.routeOpen = false;
    this.scene.setShowcase(node.district, true);
    const offersHtml = shop.offers.map((o) => this.shopOfferHtml(run, o)).join('');
    this.uiRoot.innerHTML = `
      <div class="screen screen--shop">
        <div class="screen-head">
          <div>
            <h2 class="screen-title">Supply <em>stop</em></h2>
            <p class="screen-sub">${esc(DISTRICT_NAMES[node.district])} · one upgrade for the road.</p>
          </div>
          <div class="head-meta">Chroma <b class="yellow">${run.chroma}</b> <i>·</i> HP <b>${run.hp}/${run.maxHp}</b> <i>·</i> Rerolls <b>${run.rerolls}</b></div>
        </div>
        <div class="shop-grid">${offersHtml}</div>
        <div class="screen-foot">
          <span class="foot-note">Unspent Chroma is lost when the run ends.</span>
          <button class="btn btn--paper" data-act="leave-shop">Leave supply <span class="arrow" aria-hidden="true">&gt;</span></button>
        </div>
      </div>`;
  }

  private shopOfferHtml(run: RunState, o: ShopOffer): string {
    const check = canBuyOffer(run, o);
    let icon = '?'; let bg = 'var(--green)'; let iconColor = 'var(--ink)'; let meta = '';
    let iconHtml = '';
    if (o.kind === 'tag' && o.tagId) {
      const def = TAG_BY_ID[o.tagId]!;
      icon = def.glyph; bg = ARCHETYPE_COLOR[def.archetype]; iconColor = 'var(--ink)';
      iconHtml = `<img src="${tagIconDataUrl(def.id, 2)}" alt="">`;
      const cnt = tagCount(run.tags, def.id);
      meta = `${def.rarity} · ${ARCHETYPE_LABEL[def.archetype].toLowerCase()} · ${cnt > 0 ? `stack ${cnt} > ${cnt + 1}` : (def.stackable ? 'new' : 'unique')}`;
    } else if (o.kind === 'heal') {
      icon = 'HP'; bg = 'var(--green)'; meta = 'Recovery';
    } else if (o.id === 'utility-offer' && o.name.includes('Reroll')) {
      icon = 'RR'; bg = 'var(--cyan)'; meta = 'Utility';
    } else {
      icon = 'HP+'; bg = 'var(--yellow)'; meta = 'Permanent this run';
    }
    return `
      <div class="offer-card ${o.sold ? 'is-sold' : ''}">
        <div class="offer-icon ${iconHtml ? 'offer-icon--tag' : ''}" style="background:${bg}; color:${iconColor}">${iconHtml || icon}</div>
        <div class="offer-info">
          <div class="offer-title"><span class="offer-name">${esc(o.name)}</span><span class="offer-meta">${meta}</span></div>
          <div class="offer-desc">${esc(o.description)}</div>
        </div>
        <div class="offer-price">${o.price} <span>chroma</span></div>
        <button class="btn btn--small ${check.ok ? 'btn--outline-yellow' : 'btn--quiet'}" data-act="buy-offer" data-offer="${o.id}" ${check.ok ? '' : 'disabled'}>${o.sold ? 'Sold' : check.ok ? 'Buy' : esc(check.reason)}</button>
      </div>`;
  }

  private renderRefuge(node: MapNode): void {
    const run = this.run;
    if (!run) return;
    this.screen = 'refuge';
    this.input.setEnabled(false);
    this.sound.setMusic('off');
    this.hideHud();
    this.routeOpen = false;
    this.scene.setShowcase(node.district, true);
    const healAmt = Math.ceil(run.maxHp * 0.3);
    const full = run.hp >= run.maxHp;
    this.uiRoot.innerHTML = `
      <div class="screen screen--refuge">
        <div class="screen-head">
          <div>
            <h2 class="screen-title">A quiet <em>corner</em></h2>
            <p class="screen-sub">${esc(DISTRICT_NAMES[node.district])} · choose one, then the road moves on.</p>
          </div>
          <div class="head-actions">
            <div class="head-meta">HP <b>${run.hp}/${run.maxHp}</b> <i>·</i> Chroma <b class="yellow">${run.chroma}</b></div>
            <button class="btn btn--quiet btn--small" data-act="refuge-back">&lt; Back</button>
          </div>
        </div>
        <div class="refuge-grid">
          <button class="choice-card" data-act="refuge-rest" ${full ? 'disabled' : ''}>
            <span class="choice-icon" style="background:var(--green); color:var(--ink);">HP</span>
            <span class="choice-body">
              <span class="choice-title">Rest</span>
              <span class="choice-desc">Heal <b>30% of max HP</b> (${healAmt} HP${full ? ' - already full' : `, up to ${Math.min(run.maxHp, run.hp + healAmt)} HP`}).</span>
              <span class="choice-go">${full ? 'HP is full' : 'Rest here >'}</span>
            </span>
          </button>
          <button class="choice-card" data-act="refuge-meditate">
            <span class="choice-icon" style="background:var(--magenta); color:var(--ink);">TG</span>
            <span class="choice-body">
              <span class="choice-title">Meditate</span>
              <span class="choice-desc">Gain a <b class="magenta">random Ink Tag</b> from the current pool, including Hideout unlocks.</span>
              <span class="choice-go">Meditate ></span>
            </span>
          </button>
        </div>
      </div>`;
  }

  private leaveRefugeScreen(): void {
    if (this.screen !== 'refuge') return;
    this.sound.play('ui_back');
    this.activeNode = null;
    this.routeOpen = false;
    this.renderNext();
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
    this.routeOpen = false;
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
    const variant: SpriteVariant = run.style === 'flow' ? 'rin_flow' : run.style === 'ink' ? 'rin_ink' : 'rin';
    const portrait = portraitDataUrl(variant);
    this.uiRoot.innerHTML = '';
    this.howToOpen = false;
    this.hudEl.classList.remove('is-hidden');
    this.hudEl.innerHTML = `
      <div class="hud-top">
        <div class="hud-player">
          <div class="hud-portrait"><img src="${portrait}" alt="Rin portrait"></div>
          <div class="hud-stats">
            <div class="hud-name">RIN <span class="hud-style" style="color:${style.color}">${esc(style.name.toUpperCase())}${run.ascension > 0 ? ` · ASC ${run.ascension}` : ''}</span></div>
            <div class="bar bar-hp"><i id="hud-hp-fill"></i><span id="hud-hp-text">100 / 100</span></div>
            <div class="bar bar-mp" id="hud-ink-bar"><i id="hud-ink-fill"></i><span id="hud-ink-text">MP 50 / 100</span></div>
            <div class="hud-utility">
              <div class="hud-item is-off" id="hud-item"><img id="hud-item-icon" alt=""><span id="hud-item-text">ITEM SLOT</span></div>
              <div class="hud-badge is-off" id="hud-badge"><img src="${itemIconDataUrl('guard_badge')}" alt=""><span>BADGE</span></div>
            </div>
          </div>
        </div>
        <div class="hud-boss is-hidden" id="hud-boss">
          <div class="hud-boss-name">THE CURATOR <span id="hud-boss-phase">PHASE 1</span></div>
          <div class="bar bar-boss"><i id="hud-boss-fill"></i></div>
        </div>
        <div class="hud-run">
          <div class="hud-wave"><b id="hud-wave">WAVE 1/2</b><span id="hud-room-type">${esc(NODE_META[node.type].label.toUpperCase())}</span></div>
          <div class="hud-chroma"><b id="hud-chroma">0</b><span>CHROMA</span></div>
        </div>
      </div>
      <div class="hud-combo" id="hud-combo"><b id="hud-combo-num">2</b></div>
      <div class="hud-hints" id="hud-hints"></div>
      <div class="hud-banner" id="hud-banner"></div>`;
    this.hudRefs = {
      hpFill: document.getElementById('hud-hp-fill')!, hpText: document.getElementById('hud-hp-text')!,
      inkBar: document.getElementById('hud-ink-bar')!, inkFill: document.getElementById('hud-ink-fill')!, inkText: document.getElementById('hud-ink-text')!,
      chroma: document.getElementById('hud-chroma')!, wave: document.getElementById('hud-wave')!, roomType: document.getElementById('hud-room-type')!,
      bossWrap: document.getElementById('hud-boss')!, bossFill: document.getElementById('hud-boss-fill')!, bossPhase: document.getElementById('hud-boss-phase')!,
      comboWrap: document.getElementById('hud-combo')!, comboNum: document.getElementById('hud-combo-num')!,
      hints: document.getElementById('hud-hints')!, banner: document.getElementById('hud-banner')!,
      itemSlot: document.getElementById('hud-item')!, itemIcon: document.getElementById('hud-item-icon') as HTMLImageElement,
      itemText: document.getElementById('hud-item-text')!, badge: document.getElementById('hud-badge')!,
    };
    this.updateHudHints();
    this.refreshHud();
  }

  private updateHudHints(): void {
    const refs = this.hudRefs;
    const sim = this.sim;
    if (!refs || !sim) return;
    const A = this.actLabel('attack'); const J = this.actLabel('jump'); const D = this.actLabel('defend'); const R = this.actLabel('right');
    const held = sim.heldItem === 'chroma_bomb';
    const prompt = sim.pickupPrompt();
    const cleared = sim.phase === 'victory';
    const crit = !cleared && sim.parryCritMs > 0;
    const broken = sim.player.state === 'guardBroken';
    const nearGate = !cleared && sim.phase === 'fighting' && sim.player.x > 980;
    const key = [A, J, D, R, cleared, held, crit, broken, nearGate, prompt ? `${prompt.id}:${prompt.usable}:${prompt.reason ?? ''}` : '-'].join('|');
    if (refs.hints.dataset.key === key) return;
    refs.hints.dataset.key = key;

    const promptHtml = prompt
      ? `<span class="hint ${prompt.usable ? 'hint--pickup' : 'hint--blocked'}"><kbd>${esc(A)}</kbd>${prompt.usable ? 'PICK UP' : esc(prompt.reason ?? 'CANNOT PICK UP')} - ${esc(ITEM_DEFS[prompt.kind].name.toUpperCase())}</span>`
      : '';
    let hintsHtml = '';
    let tip = '';
    if (cleared) {
      hintsHtml = `<span class="hint hint--go"><kbd>${esc(R)}</kbd>RUN TO EXIT <b>EXIT &gt;&gt;</b></span>${promptHtml}`;
    } else {
      hintsHtml = `<span class="hint"><kbd>${esc(A)}</kbd>Attack</span><span class="hint"><kbd>${esc(J)}</kbd>Jump x2</span><span class="hint"><kbd>${esc(D)}</kbd>Defend</span>`;
      if (broken) tip = `<span class="hint hint--danger"><kbd>!</kbd>GUARD BROKEN - RECOVER</span>`;
      else if (crit) tip = `<span class="hint hint--crit"><kbd>${esc(A)}</kbd>CRIT SWEEP READY!</span>`;
      else if (prompt) tip = promptHtml;
      else if (held) tip = `<span class="hint hint--tip"><b class="hint-alert">${esc(A)}: THROW BOMB</b></span>`;
      else if (nearGate) tip = `<span class="hint hint--tip"><b class="hint-alert">CLEAR THE ROOM TO OPEN THE GATE</b></span>`;
      else tip = `<span class="hint hint--tip">${this.kbds([D, '+', A])} SUPERS · ${this.kbds([D, '+', J])} ROLL · TAP ${esc(D)} PARRY</span>`;
    }
    refs.hints.innerHTML = hintsHtml + tip;
  }

  private refreshHud(): void {
    const sim = this.sim;
    const refs = this.hudRefs;
    if (!sim || !refs) return;
    const p = sim.player;
    const hpPct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
    refs.hpFill.style.width = `${hpPct}%`;
    refs.hpText.textContent = `${Math.max(0, Math.ceil(p.hp))} / ${p.maxHp}`;
    const inkPct = Math.max(0, Math.min(100, (p.ink / MP_CAP) * 100));
    refs.inkFill.style.width = `${inkPct}%`;
    refs.inkText.textContent = `MP ${Math.floor(p.ink)} / ${MP_CAP}`;
    refs.inkBar.classList.toggle('is-full', p.ink >= 35);
    // Item slot + Guard Badge pip
    const held = sim.heldItem === 'chroma_bomb';
    if (held) {
      refs.itemIcon.src = itemIconDataUrl('chroma_bomb');
      refs.itemText.textContent = 'CHROMA BOMB';
      refs.itemSlot.classList.add('is-on');
      refs.itemSlot.classList.remove('is-off');
    } else {
      refs.itemIcon.src = itemIconDataUrl('chroma_bomb');
      refs.itemText.textContent = 'ITEM SLOT';
      refs.itemSlot.classList.remove('is-on');
      refs.itemSlot.classList.add('is-off');
    }
    refs.badge.classList.toggle('is-on', p.shield > 0);
    refs.badge.classList.toggle('is-off', p.shield <= 0);
    this.updateHudHints();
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
      refs.bossPhase.textContent = boss.ai.boss?.phase === 2 ? 'Phase 2' : 'Phase 1';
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
          if (k === 'crit') this.sound.play('crit');
          else if (k === 'finisher' || (ev.heavy && (ev.amount ?? 0) >= 12)) this.sound.play('hit_finisher');
          else if (ev.heavy) this.sound.play('hit_heavy');
          else this.sound.play('hit_light');
          if (ev.heavy) this.input.rumble(0.25, 0.18, 55);
          break;
        }
        case 'playerHit': this.sound.play('player_hit'); this.input.rumble(0.55, 0.35, 110); break;
        case 'ko': if (ev.kind === 'curator') { /* bossDown handles */ } else this.sound.play('ko'); this.input.rumble(0.3, 0.2, 60); break;
        case 'swing': this.sound.play(ev.move === 'finisher' || ev.move === 'cross' || ev.move === 'rising_ink' ? 'swing_heavy' : 'swing'); break;
        case 'enemySwing': this.sound.play(ev.kind === 'curator' || ev.kind === 'gilded' ? 'swing_heavy' : 'swing'); break;
        case 'entryStart': this.sound.play('ui_hover'); break;
        case 'entryDone': this.sound.play('land'); break;
        case 'evade': this.sound.play('ui_hover'); break;
        case 'gallerySweep': this.sound.play('boss_sweep'); break;
        case 'dash':
        case 'roll': this.sound.play('dash'); break;
        case 'runStart': this.sound.play('dash'); break;
        case 'jump': this.sound.play('jump'); break;
        case 'doubleJump': this.sound.play('jump'); break;
        case 'guardStart': this.sound.play('ui_click'); break;
        case 'guardHit': this.sound.play('block'); this.input.rumble(0.25, 0.15, 40); break;
        case 'parry': this.sound.play('parry'); this.input.rumble(0.4, 0.2, 60); break;
        case 'critStart': this.sound.play('select'); break;
        case 'guardBreak': this.sound.play('guard_break'); this.input.rumble(0.7, 0.4, 150); break;
        case 'guardShattered': this.sound.play('guard_break'); this.input.rumble(0.6, 0.35, 130); break;
        case 'guardRecover': this.sound.play('ui_back'); break;
        case 'poiseBreak': this.sound.play('poise_break'); this.input.rumble(0.5, 0.3, 90); break;
        case 'poiseHit': break;
        case 'poiseRestore': break;
        case 'exitOpen': this.sound.play('exit_open'); break;
        case 'stageExit': this.sound.play('select'); break;
        case 'specialStart': break;
        case 'slam': this.sound.play('shockwave'); this.input.rumble(0.6, 0.4, 90); break;
        case 'throw': this.sound.play('swing_heavy'); break;
        case 'pickup': this.sound.play('pickup'); break;
        case 'pickupDrop': break;
        case 'noMp': this.sound.play('error'); this.flashMpDenied(); break;
        case 'land':
        case 'thud': this.sound.play('land'); break;
        case 'burstStart': this.sound.play('burst_start'); break;
        case 'burst': this.sound.play('burst'); this.input.rumble(0.6, 0.45, 140); break;
        case 'shockwave': this.sound.play('shockwave'); break;
        case 'puddle': this.sound.play('puddle'); break;
        case 'puddleBurst': this.sound.play(ev.kind === 'bomb' ? 'blast' : 'puddleBurst'); break;
        case 'blast': this.sound.play('blast'); break;
        case 'wave': this.sound.play('wave'); break;
        case 'bolt': this.sound.play('bolt'); break;
        case 'shoot': this.sound.play('shoot'); break;
        case 'bossSlam': this.sound.play('boss_slam'); this.input.rumble(0.8, 0.5, 180); break;
        case 'bossPhase': this.sound.play('boss_phase'); this.input.rumble(0.9, 0.6, 260); this.showBanner('PHASE 2', '', 'danger'); break;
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
          const cls = ev.attackClass ?? 'normal';
          if (ev.kind === 'curator') this.sound.play('boss_windup');
          else if (cls === 'red' || cls === 'purple' || cls === 'yellow' || ev.kind === 'gilded' || ev.kind === 'neon_rusher') this.sound.play('telegraph');
          break;
        }
        case 'waveStart': {
          const n = ev.amount ?? 1;
          const isBoss = this.activeNode?.type === 'boss';
          // The boss bar already names The Curator; a duplicate wave banner would collide with it.
          if (isBoss) {
            if (n === 1) this.sound.play('boss_phase');
          } else {
            this.showBanner(`WAVE ${n}`, NODE_META[this.activeNode?.type ?? 'skirmish'].label, 'normal');
          }
          break;
        }
        case 'waveClear': this.sound.play('wave_clear'); break;
        case 'roomClear': {
          this.sound.play('room_clear');
          const boss = this.activeNode?.type === 'boss';
          this.showBanner(boss ? 'CURATOR DOWN' : 'STAGE CLEAR', 'RUN RIGHT TO THE EXIT >>', 'clear');
          this.sound.play('unlock');
          break;
        }
        default: break;
      }
    }
  }

  /** Short pixel-block wipe used when crossing the exit gate. Purely visual; never blocks input. */
  private playStageWipe(): void {
    const el = document.getElementById('stage-wipe');
    if (!el) return;
    el.classList.remove('is-wipe');
    void el.offsetWidth;
    el.classList.add('is-wipe');
  }

  private finishCombat(): void {
    const sim = this.sim;
    const node = this.activeNode;
    const run = this.run;
    if (!sim || !node || !run) return;
    const summary = sim.getOutcome();
    if (summary.victory) this.playStageWipe();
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
    // regular victory: one compact Next screen carries the tag reward + next rooms together
    this.screen = 'next';
    this.activeNode = node;
    this.abandonArmed = false;
    this.routeOpen = false;
    // Edge case: no tag choices left to offer -> unlock rooms immediately and save.
    if (run.reward && run.reward.choices.length === 0) run.reward = null;
    if (run.reward === null) {
      saveRun(run);
      this.savedRunExists = true;
    }
    this.scene.setShowcase(this.currentDistrict(), true);
    this.renderNext();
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
      ? (this.lastUnlockedAscension ? 'The Curator is down and color returns. Ascension 0–5 is unlocked.' : 'The Curator is down and color returns to the Night Market.')
      : abandoned
        ? 'Run abandoned. Your Ink Marks are banked.'
        : 'Rin falls. The run’s Ink Tags are gone; your Ink Marks are banked.';
    const tagEntries = Object.entries(run.tags).filter(([, c]) => c > 0);
    const tagsHtml = tagEntries.length ? tagEntries.map(([id, c]) => miniTagHtml(id, c)).join('') : `<span class="empty-note">No tags this run</span>`;
    const pathHtml = path.length > 0
      ? path.map((p, i) => `<div class="path-item ${i === path.length - 1 && victory && run.path[i]?.type === 'boss' ? 'is-boss' : ''}">${esc(p)}</div>`).join('')
      : `<div class="empty-note">No rooms cleared</div>`;
    this.uiRoot.innerHTML = `
      <div class="screen screen--results">
        <div class="result-panel">
          <div class="result-head">
            <div>
              <div class="result-banner ${victory ? 'is-win' : 'is-loss'}">${victory ? 'COLOR RESTORED' : abandoned ? 'RUN ABANDONED' : 'INKED OUT'}</div>
              <p class="result-sub">${esc(sub)}</p>
            </div>
          </div>
          <div class="result-grid">
            <div class="result-stats">
              <div class="stat-grid">
                <div class="stat-cell is-gold"><span>Ink Marks</span><b>+${marks}</b></div>
                <div class="stat-cell"><span>Rooms</span><b>${run.stats.roomsCleared}</b></div>
                <div class="stat-cell"><span>Elites</span><b>${run.stats.elitesCleared}</b></div>
                <div class="stat-cell"><span>Kills</span><b>${run.stats.kills}</b></div>
                <div class="stat-cell"><span>Max combo</span><b>${run.stats.maxCombo}</b></div>
                <div class="stat-cell"><span>Time</span><b>${fmtTime(run.stats.timeMs)}</b></div>
              </div>
              <div class="result-meta">${esc(style.name)}${run.ascension > 0 ? ` · Asc ${run.ascension}` : ''} <i>·</i> seed ${esc(run.seed)} <i>·</i> Chroma ${run.stats.chromaEarned} <i>·</i> damage taken ${run.stats.damageTaken} <i>·</i> total marks ${this.meta.inkMarks}</div>
              <div class="owned-row">
                <span class="tags-label">Ink Tags</span>
                <div class="owned-strip">${tagsHtml}</div>
              </div>
            </div>
            <div class="result-route">
              <div class="tags-label">Route</div>
              <div class="path-list">${pathHtml}</div>
              <p class="result-note">${victory ? 'Ascension 0–5, new styles and unlockable tags are waiting in the Hideout.' : 'Spend your Ink Marks in the Hideout to widen the next run.'}</p>
            </div>
          </div>
          <div class="result-actions">
            <button class="btn btn--paper" data-act="results-again">Run again <span class="arrow" aria-hidden="true">&gt;</span></button>
            <button class="btn btn--outline-yellow" data-act="results-hideout">Hideout</button>
            <button class="btn btn--quiet" data-act="results-title">Return to title</button>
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
        <div class="pause-panel">
          <h2 class="overlay-title">PAUSED</h2>
          <div class="pause-layout">
            <div class="pause-menu">
              <button class="btn btn--paper btn--hero" data-act="pause-resume">Resume <span class="arrow" aria-hidden="true">&gt;</span></button>
              <button class="btn btn--title" data-act="pause-settings"><span class="menu-caret">▶</span>Options</button>
              <button class="btn btn--title ${this.pauseAbandonArmed ? 'is-danger' : ''}" data-act="pause-abandon"><span class="menu-caret">▶</span>${this.pauseAbandonArmed ? 'Confirm Abandon Run' : 'Abandon Run'}</button>
            </div>
            <div class="pause-moves">
              <div class="pause-moves-title">COMMANDS</div>
              <div class="move-list move-list--compact">${this.moveRowsHtml(false)}</div>
              <div class="pause-rules"><i style="color:var(--red)">RED</i> Guard-Breaker: roll, jump or outspace. <i style="color:var(--violet)">PURPLE</i> Roll-Breaker: block, parry or jump. <i style="color:var(--yellow)">YELLOW</i> Low: jump only. Normal hits: block, roll or parry. Badge absorbs one hit. Solid bodies never get pushed.</div>
            </div>
          </div>
          <div class="pause-note">${this.pauseAbandonArmed ? 'Abandoning ends this run as a defeat. Cleared-room Ink Marks are kept.' : `Resume: <b>${esc(keyLabel(this.input.keyboard.pause) || '-')}</b> / <b>${esc(PAD_BUTTON_LABELS[this.input.gamepad.pause] ?? '-')}</b>`}</div>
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
    this.updateHudHints();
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
    this.howToOpen = false;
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
    this.howToOpen = false;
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
        { action: 'up', label: 'Move Up', hint: 'Hold with Defend + Attack = Rising Ink' },
        { action: 'down', label: 'Move Down', hint: 'Hold with Defend + Attack = Paint Slam' },
        { action: 'attack', label: 'Attack', hint: 'Combo: Jab > Cross > Finisher. Run + Attack = Streak' },
        { action: 'jump', label: 'Jump', hint: 'Press again in air = Double Jump. Defend + Jump = Evade Roll' },
        { action: 'defend', label: 'Defend', hint: 'Hold to Block. Hold + Attack = supers; hold + direction chooses the super' },
        { action: 'pause', label: 'Pause', hint: 'Esc always pauses too' },
      ];
    }
    return [
      { action: 'attack', label: 'Attack (X)', hint: 'Combo: Jab > Cross > Finisher. Run + Attack = Streak' },
      { action: 'jump', label: 'Jump (A)', hint: 'Press again in air = Double Jump. Defend + Jump = Evade Roll' },
      { action: 'defend', label: 'Defend (B)', hint: 'Hold to Block. Hold + Attack = supers; D-pad/stick picks the super' },
      { action: 'pause', label: 'Pause', hint: 'Start always pauses too' },
    ];
  }

  private bindingDisplay(device: DeviceKind, action: string): string {
    if (device === 'keyboard') {
      const code = (this.input.keyboard as unknown as Record<string, string>)[action] ?? '';
      return code ? keyLabel(code) : '-';
    }
    const btn = (this.input.gamepad as unknown as Record<string, number>)[action];
    if (typeof btn !== 'number' || btn < 0) return '-';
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
          <div><span class="kbd-badge ${val === '-' ? 'is-empty' : ''}">${esc(isCapturing ? (tab === 'keyboard' ? 'PRESS A KEY…' : 'PRESS A BUTTON…') : val)}</span></div>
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
        <b class="magenta">${esc(String(this.conflict.value === -1 ? '-' : this.conflict.device === 'keyboard' ? keyLabel(String(this.conflict.value)) : (PAD_BUTTON_LABELS[Number(this.conflict.value)] ?? `Button ${this.conflict.value}`)))}</b> is already used by <b class="yellow">${esc(ACTION_LABEL[this.conflict.other as Action] ?? this.conflict.other)}</b>.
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
      <div class="screen screen--settings">
        <div class="screen-head">
          <h2 class="screen-title">CONTROLS & <em>OPTIONS</em></h2>
          <div class="head-actions">
            <span class="chip chip--cyan">ACTIVE PROFILE <b>${String.fromCharCode(65 + this.settings.activeProfile)}</b></span>
            <button class="btn btn--quiet btn--small" data-act="open-howto">Move List &amp; How to Play</button>
            <button class="btn btn--paper btn--small" data-act="settings-back">&lt; Back</button>
          </div>
        </div>
        <div class="settings-layout">
          <section class="settings-section settings-controls">
            <div class="section-head"><h3>Controls</h3><span class="section-meta">Last input: ${otherName}</span></div>
            <div class="profile-row">
              <span class="field-label">Profile</span>
              ${profs}
              <span class="section-meta profile-note">Each profile saves its own layout.</span>
            </div>
            <div class="device-row">
              <div class="device-tabs">${tabButtons}</div>
            </div>
            ${captureBar}
            ${conflictBar}
            ${msgBar}
            <div class="bind-table">${rows}</div>
            <div class="settings-actions">
              <button class="btn btn--quiet btn--small" data-act="reset-device" data-device="${tab}">Reset ${tab === 'keyboard' ? 'keyboard' : 'controller'}</button>
              <button class="btn btn--quiet btn--small" data-act="reset-profile">Reset profile</button>
              <div class="status-line"><span class="status-dot" id="pad-status-dot"></span><span id="pad-status">Checking for controller…</span></div>
            </div>
            ${tab === 'gamepad'
              ? `<div class="settings-note">Movement always uses the left stick and D-pad. Any face, shoulder, trigger or stick-click button can be assigned. Start always pauses and cancels capture.</div>`
              : `<div class="settings-note">Esc always pauses and cancels menus, even if Pause is rebound. Rebinding consumes the next key press; press Esc to cancel.</div>`}
          </section>
          <aside class="settings-side">
            <section class="settings-section">
              <h3>Audio</h3>
              <div class="field">
                <div class="field-head"><span>Master volume</span><b id="vol-master-val">${Math.round(this.settings.volumes.master * 100)}%</b></div>
                <input type="range" min="0" max="1" step="0.05" value="${this.settings.volumes.master}" data-setting="master" aria-label="Master volume" />
              </div>
              <div class="field">
                <div class="field-head"><span>Music volume</span><b id="vol-music-val">${Math.round(this.settings.volumes.music * 100)}%</b></div>
                <input type="range" min="0" max="1" step="0.05" value="${this.settings.volumes.music}" data-setting="music" aria-label="Music volume" />
              </div>
              <div class="field">
                <div class="field-head"><span>Sound effects</span><b id="vol-sfx-val">${Math.round(this.settings.volumes.sfx * 100)}%</b></div>
                <input type="range" min="0" max="1" step="0.05" value="${this.settings.volumes.sfx}" data-setting="sfx" aria-label="Sound effects volume" />
              </div>
            </section>
            <section class="settings-section">
              <h3>Controller & feel</h3>
              <div class="field">
                <div class="field-head"><span>Stick deadzone</span><b id="deadzone-val">${this.settings.deadzone.toFixed(2)}</b></div>
                <input type="range" min="0.1" max="0.4" step="0.01" value="${this.settings.deadzone}" data-setting="deadzone" aria-label="Controller deadzone" />
              </div>
              <div class="toggle-row">
                <label class="toggle ${this.settings.rumble ? 'is-on' : ''}"><input type="checkbox" data-setting="rumble" ${this.settings.rumble ? 'checked' : ''} /> Vibration</label>
                <label class="toggle ${this.settings.screenShake ? 'is-on' : ''}"><input type="checkbox" data-setting="screenShake" ${this.settings.screenShake ? 'checked' : ''} /> Screen shake</label>
              </div>
            </section>
          </aside>
        </div>
        ${this.howToOpen ? this.howToHtml() : ''}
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
      ? 'Controller connected - press any button to wake it and test a binding.'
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
      this.settingsMsg = 'Rebind cancelled - binding unchanged.';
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
      case 'howto-backdrop':
      case 'close-howto':
        this.sound.play('ui_back');
        this.howToOpen = false;
        if (this.screen === 'settings') this.renderSettings();
        else if (this.screen === 'title') this.renderTitle();
        break;
      case 'open-howto':
        if (this.screen === 'settings') {
          this.sound.play('ui_click');
          this.howToOpen = true;
          this.renderSettings();
        }
        break;
      case 'open-movelist':
        this.sound.play('ui_click');
        this.howToOpen = true;
        if (this.screen === 'title') this.renderTitle();
        break;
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

      // map / next
      case 'choose-node':
        if (data.node) {
          if (this.screen === 'next') this.chooseNextNode(data.node);
          else this.chooseMapNode(data.node);
        }
        break;
      case 'toggle-route': this.toggleRoute(); break;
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
    this.enterNode(node);
  }

  private abandonRunFromMap(): void {
    const run = this.run;
    if (!run) return;
    if (!this.abandonArmed) {
      this.abandonArmed = true;
      this.sound.play('ui_click');
      if (this.screen === 'next') {
        this.renderNext();
        this.refocus('[data-act="abandon-run"]');
      } else {
        this.renderMap();
      }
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

  /** Apply an Ink Tag reward on the Next screen: stays on Next, unlocks rooms and saves the run. */
  private pickReward(tagId: string): boolean {
    const run = this.run;
    if (!run || !run.reward) return false;
    if (!run.reward.choices.includes(tagId)) return false;
    if (!chooseReward(run, tagId)) return false;
    const def = TAG_BY_ID[tagId]!;
    this.sound.play('select');
    this.toast(`${def.name} added to your build.`);
    // Reward is resolved, so saveRun now persists (nextStep is already the next room).
    saveRun(run);
    this.savedRunExists = true;
    this.activeNode = null;
    if (this.screen === 'next') {
      this.routeOpen = false;
      this.renderNext();
      this.refocus('.next-node.is-available');
    }
    return true;
  }

  private doRerollReward(): void {
    const run = this.run;
    if (!run) return;
    if (rerollReward(run)) {
      this.sound.play('reroll');
      if (this.screen === 'next') {
        this.renderNext();
        this.refocus(run.rerolls > 0 ? '[data-act="reroll-reward"]' : '.next-reward-grid .tag-card');
      }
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
    this.savedRunExists = true;
    this.sound.play(choice === 'rest' ? 'heal' : 'select');
    if (choice === 'rest') this.toast(`Rested: HP restored to ${run.hp}/${run.maxHp}.`);
    else {
      const def = res.tagId ? TAG_BY_ID[res.tagId] : null;
      this.toast(def ? `Meditated: gained ${def.name}.` : 'Meditated: no new tags available.');
    }
    this.activeNode = null;
    this.routeOpen = false;
    this.renderNext();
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
    saveRun(run);
    this.savedRunExists = true;
    this.sound.play('ui_click');
    this.activeNode = null;
    this.routeOpen = false;
    this.renderNext();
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
      return;
    }
    if (this.screen === 'settings') {
      this.input.updateGamepads();
      const connected = this.isPadConnected();
      if (connected !== this.lastPadStatus) {
        this.lastPadStatus = connected;
      }
      this.updatePadStatusDom();
      this.handleMenuInput();
      return;
    }
    if (this.paused) {
      if (this.input.pollSystemPause()) this.resumeGame();
      else this.handleMenuInput();
      return;
    }
    if (this.screen !== 'combat' || !this.sim) {
      this.handleMenuInput();
      return;
    }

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
        ready: app.ready, screen: app.screen, paused: app.paused, routeOpen: app.routeOpen,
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
      rigLineup: (opts: Parameters<BattleScene['showLineup']>[0] = {}) => {
        app.sim = null;
        app.paused = true;
        app.hideHud();
        app.uiRoot.innerHTML = '';
        app.scene.showLineup(opts);
      },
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
      /** Resolve the pending reward automatically (first option). Stays on the Next screen. */
      autoPickReward: () => (app.run?.reward ? app.pickReward(app.run.reward.choices[0]!) : false),
      /** Pick a room from the Next screen by node id (in addition to [data-act="choose-node"] buttons). */
      nextNode: (nodeId: string) => {
        if (app.screen !== 'next') return false;
        return app.chooseNextNode(nodeId);
      },
      /** Debug: auto-win current combat via real outcome summary (for flow tests only). */
      autoWinCombat: () => app.debugAutoWinCombat(),
      /** Stage a utility pickup in the active combat (for mechanics tests / icon QA). */
      spawnPickup: (kind: ItemKind, x?: number, y?: number) => app.debugSpawnPickup(kind, x, y),
      /** QA helper: defeat every enemy in the current room (all waves) without leaving combat, to test the exit flow. */
      clearRoom: () => app.debugClearRoom(),
      /** QA helper: have a living enemy's attack land on Rin (for staging guard break / parry visuals). */
      enemyStrike: (amount = 18, opts: { stagger?: number; launch?: boolean; dir?: 1 | -1 } = {}) => app.debugEnemyStrike(amount, opts),
      /** QA helper: spawn a specific enemy near Rin (e.g. 'gilded') to stage poise/break visuals. */
      spawnEnemy: (kind = 'gilded') => app.debugSpawnEnemy(kind),
      /** QA helper: apply a hit (and poise damage) to the first living enemy via the real damage pipeline. */
      strikeEnemy: (damage = 14, poiseDamage = 12, source = 'finisher') => app.debugStrikeEnemy(damage, poiseDamage, source),
      /** QA helper: make living enemies hold off so movement/animation states can be captured cleanly. */
      calmEnemies: (ms = 60000) => {
        if (!app.sim) return false;
        for (const e of app.sim.enemies) { e.ai.cooldownMs = Math.max(e.ai.cooldownMs, ms); e.ai.token = false; }
        return true;
      },
      /** Dev-only item icon contact sheet (world/HUD sizes, grayscale and 8x zoom). */
      showItemSheet: () => app.debugShowItemSheet(),
      /** Dev-only Ink Tag pictogram contact sheet (25 seals at 3x colour/silhouette/grayscale, 2x card, 1x chip). */
      showTagSheet: () => app.debugShowTagSheet(),
      getSavedRun: () => loadSavedRun(),
    };
  }

  private debugClearRoom(): boolean {
    const sim = this.sim;
    if (!sim || this.screen !== 'combat' || sim.phase !== 'fighting') return sim?.phase === 'victory';
    for (let round = 0; round < 5 && sim.phase === 'fighting'; round++) {
      // Use the sim's own kill path so drops/KO/chroma are real, without giant 99999 damage floaters.
      for (const e of [...sim.enemies]) {
        if (!e.dead) (sim as any).killEnemy(e);
      }
      for (let i = 0; i < 100 && sim.phase === 'fighting'; i++) sim.stepFixed(emptyFrame());
    }
    this.afterCombatAdvance(sim);
    return (sim.phase as string) === 'victory';
  }

  private debugEnemyStrike(amount: number, opts: { stagger?: number; launch?: boolean; dir?: 1 | -1 } = {}): boolean {
    const sim = this.sim;
    if (!sim || sim.phase !== 'fighting') return false;
    const e = sim.enemies.find((x) => !x.dead && x.state !== 'spawn');
    if (!e) return false;
    e.ai.cooldownMs = Math.max(e.ai.cooldownMs, 2000);
    const dir = opts.dir ?? (e.x <= sim.player.x ? 1 : -1);
    return (sim as any).hitPlayer(amount, e, {
      dir, stagger: opts.stagger ?? 20, launch: !!opts.launch, hitstop: 70, hitstun: 360, kbX: 220,
    }) as boolean;
  }

  private debugSpawnEnemy(kind: string): boolean {
    const sim = this.sim;
    if (!sim || sim.phase !== 'fighting') return false;
    const dist = kind === 'curator' ? 190 : 130;
    const x = Math.max(90, Math.min(1090, sim.player.x + dist));
    (sim as any).makeEnemy(kind, x, sim.player.y, { spawnMs: 180 });
    return true;
  }

  private debugStrikeEnemy(damage: number, poiseDamage: number, source: string): number {
    const sim = this.sim;
    if (!sim || sim.phase !== 'fighting') return 0;
    const candidates = sim.enemies.filter((x) => !x.dead && x.state !== 'spawn' && x.state !== 'down' && x.state !== 'getup');
    // Prefer strong enemies so staged poise-break QA hits the Gilded / boss instead of a nearby goon.
    const e = candidates.find((x) => x.poiseMax > 0) ?? candidates[0];
    if (!e) return 0;
    e.ai.cooldownMs = Math.max(e.ai.cooldownMs, 2000);
    return (sim as any).hitEnemy(e, damage, {
      sourceKind: source === 'crit' ? 'crit' : source === 'burst' ? 'burst' : 'finisher',
      dir: 1, hitstop: 70, hitstun: 360, kbX: 200, launch: false, poiseDamage,
    }) as number;
  }

  private debugSpawnPickup(kind: ItemKind, x?: number, y?: number): boolean {
    const sim = this.sim;
    if (!sim || sim.phase !== 'fighting') return false;
    sim.spawnPickup(kind, x, y, { z: 0, vz: 0 });
    return true;
  }

  private debugShowItemSheet(): void {
    this.paused = true;
    const big = (k: ItemKind): string => drawItemIcon(k).toCanvas(8).toDataURL('image/png');
    const small = (k: ItemKind): string => itemIconDataUrl(k);
    const cards = ITEM_KINDS.map((k) => {
      const d = ITEM_DEFS[k];
      return `
        <div class="pixel-sheet-row">
          <img class="px-big" src="${big(k)}" alt="">
          <div class="px-sil"><img src="${big(k)}" alt=""></div>
          <div class="px-gray"><img src="${big(k)}" alt=""></div>
          <img class="px-small" src="${small(k)}" alt="">
          <div class="px-info"><b style="color:${d.color}">${esc(d.name)}</b><span>${esc(d.description)}</span><small>16x16 logical px · 32x32 on screen · 2x HUD icon · 8x review</small></div>
        </div>`;
    }).join('');
    this.uiRoot.innerHTML = `
      <div class="pixel-sheet">
        <div class="pixel-sheet-head"><h2>ITEM ICONS</h2><span>silhouette-first · distinct outer shape · value contrast beyond hue</span></div>
        ${cards}
        <div class="pixel-sheet-cols"><span>8x COLOUR</span><span>8x SILHOUETTE</span><span>8x GRAYSCALE</span><span>32 px HUD</span></div>
      </div>`;
  }

  private debugShowTagSheet(): void {
    this.paused = true;
    const cards = TAGS.map((t) => {
      const buf = drawTagIcon(t.id);
      const big = buf.toCanvas(3).toDataURL('image/png');
      return `
        <div class="tag-sheet-card" data-rarity="${t.rarity}">
          <div class="tag-sheet-art">
            <img class="tag-sheet-big" src="${big}" alt="">
            <div class="px-sil"><img src="${big}" alt=""></div>
            <div class="px-gray"><img src="${big}" alt=""></div>
          </div>
          <div class="tag-sheet-meta">
            <img class="tag-sheet-card-icon" src="${tagIconDataUrl(t.id, 2)}" alt="">
            <img class="tag-sheet-chip-icon" src="${tagIconDataUrl(t.id, 1)}" alt="">
            <b>${esc(t.name)}</b>
            <small>${esc(ARCHETYPE_LABEL[t.archetype])} · ${esc(t.rarity)} · ${TAG_ICON_SIZE}x${TAG_ICON_SIZE}</small>
            <span>${esc(t.description)}</span>
          </div>
        </div>`;
    }).join('');
    this.uiRoot.innerHTML = `
      <div class="pixel-sheet tag-sheet">
        <div class="pixel-sheet-head"><h2>INK TAG PICTOGRAMS · ${TAGS.length}</h2><span>archetype seal shape · rarity border · one unique symbol per rule</span></div>
        <div class="tag-sheet-grid">${cards}</div>
        <div class="tag-sheet-legend">Each card: 3x colour · 3x silhouette · 3x grayscale · 2x card · 1x chip — ${TAG_ICON_SIZE}x${TAG_ICON_SIZE} logical pixels</div>
      </div>`;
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
    this.screen = 'next';
    this.activeNode = node;
    this.abandonArmed = false;
    this.routeOpen = false;
    if (run.reward && run.reward.choices.length === 0) run.reward = null;
    if (run.reward === null) {
      saveRun(run);
      this.savedRunExists = true;
    }
    this.scene.setShowcase(this.currentDistrict(), true);
    this.renderNext();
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
      victory: this.run?.result === 'victory' || this.screen === 'next',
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
