const TOTAL_DURATION_MS = 4100;

interface SplashEmber {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  tone: 'gold' | 'flame' | 'ivory';
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutCubic(t: number): number {
  const c = clamp01(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

/**
 * Fullscreen launch cinema splash modeled directly on the reference portal:
 * nocturnal slate studio backdrop, volumetric golden & crimson floodlight beams,
 * outward-drawing architectural axis line, rising embers, and a crisp vertical
 * curtain reveal of the school crest (`gerb.png`) with a diagonal metallic sheen.
 */
export class IntroSplashController {
  private readonly rootEl: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly progressBar: HTMLElement | null;
  private readonly skipBtn: HTMLButtonElement | null;
  private readonly onComplete: () => void;

  private crestOffscreen: HTMLCanvasElement | null = null;
  private sheenScratch: HTMLCanvasElement | null = null;
  private embers: SplashEmber[] = [];
  private width = 1280;
  private height = 720;
  private active = false;
  private reducedMotion = false;
  private startTime = 0;
  private rafId: number | null = null;

  private readonly boundResize: () => void;

  constructor(crestUrl: string, onComplete: () => void) {
    this.rootEl = document.getElementById('intro-splash') as HTMLElement;
    this.canvas = document.getElementById('intro-canvas') as HTMLCanvasElement;
    this.ctx = this.canvas?.getContext('2d') ?? null;
    this.progressBar = document.getElementById('intro-progress-bar');
    this.skipBtn = document.getElementById('btn-skip-intro') as HTMLButtonElement | null;
    this.onComplete = onComplete;

    this.boundResize = () => this.resize();
    window.addEventListener('resize', this.boundResize);

    this.skipBtn?.addEventListener('click', () => this.finish());
    window.addEventListener('keydown', (e: KeyboardEvent) => {
      if (this.active && (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        this.finish();
      }
    });

    this.loadCrestImage(crestUrl);
    this.resize();
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  private loadCrestImage(url: string): void {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const size = 900;
      const off = document.createElement('canvas');
      off.width = size;
      off.height = size;
      const octx = off.getContext('2d');
      if (octx) {
        octx.imageSmoothingEnabled = true;
        octx.imageSmoothingQuality = 'high';
        octx.drawImage(img, 0, 0, size, size);
      }
      this.crestOffscreen = off;

      const scratch = document.createElement('canvas');
      scratch.width = size;
      scratch.height = size;
      this.sheenScratch = scratch;
    };
    img.src = url;
  }

  private resize(): void {
    if (!this.canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(window.innerWidth, 320);
    this.height = Math.max(window.innerHeight, 320);
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private seedEmbers(): void {
    this.embers = [];
    const tones: Array<SplashEmber['tone']> = ['gold', 'gold', 'flame', 'ivory'];
    for (let i = 0; i < 68; i++) {
      this.embers.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        vx: (Math.random() - 0.5) * 0.48,
        vy: -0.35 - Math.random() * 0.82,
        size: 1.1 + Math.random() * 2.2,
        alpha: 0.25 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
        tone: tones[i % tones.length],
      });
    }
  }

  public play(): void {
    if (!this.rootEl || this.reducedMotion) {
      this.finish();
      return;
    }

    this.resize();
    this.seedEmbers();
    this.active = true;
    this.startTime = performance.now();
    this.rootEl.hidden = false;
    this.rootEl.classList.remove('is-exiting');
    this.rootEl.classList.add('is-active');
    document.body.classList.add('intro-active');

    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(this.tick);
  }

  public finish(): void {
    if (!this.active) {
      if (this.rootEl) this.rootEl.hidden = true;
      document.body.classList.remove('intro-active');
      this.onComplete();
      return;
    }

    this.active = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.rootEl.classList.add('is-exiting');
    window.setTimeout(() => {
      this.rootEl.classList.remove('is-active', 'is-exiting');
      this.rootEl.hidden = true;
      document.body.classList.remove('intro-active');
      this.onComplete();
    }, 520);
  }

  private tick = (now: number): void => {
    if (!this.active) return;

    const elapsed = now - this.startTime;
    const progress = clamp01(elapsed / TOTAL_DURATION_MS);

    if (this.progressBar) {
      this.progressBar.style.transform = `scaleX(${progress.toFixed(4)})`;
    }

    this.drawFrame(elapsed, progress);

    if (progress >= 1) {
      this.finish();
      return;
    }

    this.rafId = requestAnimationFrame(this.tick);
  };

  private drawFrame(elapsedMs: number, progress: number): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const cy = h * 0.41;
    const tSec = elapsedMs * 0.001;

    // 1. Deep nocturnal obsidian-slate studio backdrop
    ctx.fillStyle = '#0a0c10';
    ctx.fillRect(0, 0, w, h);

    // 2. Atmospheric volumetric memorial beams (warm amber-gold + subtle banner crimson)
    const beamIntro = easeOutCubic(elapsedMs / 1000);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    const goldBeamX = cx - w * 0.22 + Math.sin(tSec * 0.45) * 38;
    const goldGrad = ctx.createRadialGradient(
      goldBeamX,
      h * 0.08,
      10,
      cx,
      cy,
      Math.max(w, h) * 0.62
    );
    goldGrad.addColorStop(0, `rgba(217, 138, 43, ${(0.14 * beamIntro).toFixed(4)})`);
    goldGrad.addColorStop(0.45, `rgba(175, 110, 35, ${(0.045 * beamIntro).toFixed(4)})`);
    goldGrad.addColorStop(1, 'rgba(10, 12, 16, 0)');
    ctx.fillStyle = goldGrad;
    ctx.fillRect(0, 0, w, h);

    const flameBeamX = cx + w * 0.2 - Math.cos(tSec * 0.38) * 34;
    const flameGrad = ctx.createRadialGradient(
      flameBeamX,
      h * 0.82,
      10,
      cx,
      cy,
      Math.max(w, h) * 0.56
    );
    flameGrad.addColorStop(0, `rgba(201, 59, 43, ${(0.12 * beamIntro).toFixed(4)})`);
    flameGrad.addColorStop(0.45, `rgba(128, 34, 24, ${(0.04 * beamIntro).toFixed(4)})`);
    flameGrad.addColorStop(1, 'rgba(10, 12, 16, 0)');
    ctx.fillStyle = flameGrad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // 3. Delicate horizontal architectural axis line drawing outward behind the crest
    const axisProgress = easeOutCubic((elapsedMs - 100) / 900);
    if (axisProgress > 0) {
      const lineSpan = Math.min(w * 0.44, 480) * axisProgress;
      const lineFade = 0.36 * (1 - clamp01((elapsedMs - 3200) / 800) * 0.5);
      ctx.save();
      const hLineGrad = ctx.createLinearGradient(cx - lineSpan, cy, cx + lineSpan, cy);
      hLineGrad.addColorStop(0, 'rgba(217, 138, 43, 0)');
      hLineGrad.addColorStop(0.32, `rgba(217, 138, 43, ${lineFade.toFixed(3)})`);
      hLineGrad.addColorStop(0.5, `rgba(255, 244, 224, ${(lineFade * 1.45).toFixed(3)})`);
      hLineGrad.addColorStop(0.68, `rgba(217, 138, 43, ${lineFade.toFixed(3)})`);
      hLineGrad.addColorStop(1, 'rgba(217, 138, 43, 0)');
      ctx.strokeStyle = hLineGrad;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - lineSpan, cy);
      ctx.lineTo(cx + lineSpan, cy);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Floating golden-bronze, flame & ivory dust embers
    const emberFadeIn = clamp01(elapsedMs / 800);
    for (const p of this.embers) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.y < -12) {
        p.y = h + 12;
        p.x = Math.random() * w;
      }
      const twinkle = 0.6 + 0.4 * Math.sin(tSec * 2.4 + p.phase);
      const a = p.alpha * twinkle * emberFadeIn;
      if (p.tone === 'gold') {
        ctx.fillStyle = `rgba(232, 168, 62, ${(a * 0.85).toFixed(3)})`;
      } else if (p.tone === 'flame') {
        ctx.fillStyle = `rgba(209, 75, 56, ${(a * 0.76).toFixed(3)})`;
      } else {
        ctx.fillStyle = `rgba(246, 240, 228, ${(a * 0.68).toFixed(3)})`;
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Crisp HD School Crest (`gerb.png`) Vertical Curtain Reveal + Diagonal Metallic Sheen
    const revealT = easeInOutCubic((elapsedMs - 260) / 1100);
    const scaleBoost = 0.88 + 0.12 * easeOutCubic((elapsedMs - 200) / 1400);
    if (revealT > 0 && this.crestOffscreen && this.sheenScratch) {
      const targetSize = Math.min(w * 0.54, h * 0.43, 356) * scaleBoost;
      const drawX = cx - targetSize * 0.5;
      const drawY = cy - targetSize * 0.5;

      const sctx = this.sheenScratch.getContext('2d');
      if (sctx) {
        const bw = this.sheenScratch.width;
        const bh = this.sheenScratch.height;
        sctx.clearRect(0, 0, bw, bh);
        sctx.globalCompositeOperation = 'source-over';
        sctx.drawImage(this.crestOffscreen, 0, 0);

        const sheenT = clamp01((elapsedMs - 1150) / 1150);
        if (sheenT > 0 && sheenT < 1) {
          sctx.save();
          sctx.globalCompositeOperation = 'source-atop';
          const sx = -bw * 0.6 + sheenT * bw * 2.2;
          sctx.translate(sx, bh * 0.5);
          sctx.rotate(-0.42);
          const sheenGrad = sctx.createLinearGradient(-bw * 0.24, 0, bw * 0.24, 0);
          sheenGrad.addColorStop(0, 'rgba(255, 250, 235, 0)');
          sheenGrad.addColorStop(0.45, 'rgba(255, 238, 200, 0.42)');
          sheenGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.72)');
          sheenGrad.addColorStop(0.55, 'rgba(255, 226, 170, 0.36)');
          sheenGrad.addColorStop(1, 'rgba(255, 250, 235, 0)');
          sctx.fillStyle = sheenGrad;
          sctx.fillRect(-bw * 0.24, -bh * 1.4, bw * 0.48, bh * 2.8);
          sctx.restore();
        }
      }

      // Soft backlit warm bronze-gold aura behind crest
      const glow = ctx.createRadialGradient(cx, cy, 12, cx, cy, targetSize * 0.72);
      glow.addColorStop(0, `rgba(217, 138, 43, ${(0.24 * revealT).toFixed(3)})`);
      glow.addColorStop(0.55, `rgba(201, 59, 43, ${(0.06 * revealT).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(10, 12, 16, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(cx - targetSize, cy - targetSize, targetSize * 2, targetSize * 2);

      // Vertical curtain reveal of the crisp circular school emblem
      const revealH = targetSize * (0.14 + 0.86 * revealT);
      ctx.save();
      ctx.beginPath();
      ctx.rect(
        drawX - 10,
        drawY + (targetSize - revealH) * 0.5,
        targetSize + 20,
        revealH + 20
      );
      ctx.clip();
      ctx.globalAlpha = easeOutCubic(revealT) * (1 - clamp01((progress - 0.92) / 0.08));
      ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 14;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(this.sheenScratch, drawX, drawY, targetSize, targetSize);
      ctx.restore();
    }
  }

  public dispose(): void {
    this.active = false;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.boundResize);
  }
}
