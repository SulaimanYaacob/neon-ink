import '@fontsource/sora/latin-600.css';
import '@fontsource/sora/latin-700.css';
import '@fontsource/sora/latin-800.css';
import '@fontsource/manrope/latin-500.css';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/latin-700.css';
import '@fontsource/silkscreen/latin-400.css';
import '@fontsource/silkscreen/latin-700.css';
import './styles.css';
import './pixel.css';
import Phaser from 'phaser';
import { BattleScene } from './game/GameScene';
import { App } from './app';

/**
 * Pick the fastest available renderer.
 * Real GPUs get WebGL (with full tint/flash support). Software WebGL stacks such as SwiftShader
 * (headless Chromium, VMs) are dramatically slower than Phaser's Canvas renderer for this game,
 * so we automatically use Canvas there. FORCE_CANVAS / FORCE_WEBGL still override the choice.
 */
function chooseRenderer(): number {
  const w = window as unknown as { FORCE_CANVAS?: boolean; FORCE_WEBGL?: boolean };
  if (w.FORCE_WEBGL) return Phaser.AUTO;
  if (w.FORCE_CANVAS) return Phaser.CANVAS;
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return Phaser.CANVAS;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererName = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|software|basic render/i.test(rendererName)) return Phaser.CANVAS;
    return Phaser.AUTO;
  } catch {
    return Phaser.CANVAS;
  }
}

async function boot(): Promise<void> {
  // Make sure display fonts are ready before Phaser generates Canvas-based textures (signs, labels).
  try {
    await Promise.all([
      document.fonts.load('600 16px Sora'),
      document.fonts.load('700 64px Sora'),
      document.fonts.load('800 64px Sora'),
      document.fonts.load('500 16px Manrope'),
      document.fonts.load('600 16px Manrope'),
      document.fonts.load('700 16px Manrope'),
      document.fonts.load('400 16px Silkscreen'),
      document.fonts.load('700 16px Silkscreen'),
    ]);
    await document.fonts.ready;
  } catch {
    // Fall back to system fonts if font loading fails.
  }

  const scene = new BattleScene();
  const game = new Phaser.Game({
    type: chooseRenderer(),
    width: 1280,
    height: 720,
    parent: 'game-root',
    backgroundColor: '#080d18',
    banner: false,
    pixelArt: true,
    render: { antialias: false, roundPixels: true, pixelArt: true, transparent: false, sdfShapes: false },
    scale: { mode: Phaser.Scale.NONE, width: 1280, height: 720 },
    input: { keyboard: false, mouse: false, touch: false, gamepad: false },
    audio: { noAudio: true },
    scene: [scene],
  });
  const app = new App(scene);
  scene.setTickHandler((dt) => app.onFrame(dt));
  (window as unknown as { __NEONINK_GAME__?: Phaser.Game }).__NEONINK_GAME__ = game;

  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      game.destroy(true);
    });
  }
}

void boot();
