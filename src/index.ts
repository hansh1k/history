import {BACKDROP_PHOTO_PATH, SCHOOL_CREST_PATH} from './data/heroData.ts';
import {AmbientStage3D} from './scene/AmbientStage3D.ts';
import {TopLeftEmblem3D} from './scene/TopLeftEmblem3D.ts';
import {BiographyController} from './ui/BiographyController.ts';
import {CombatMapController} from './ui/CombatMapController.ts';
import {IntroSplashController} from './ui/IntroSplashController.ts';
import {ModalController} from './ui/ModalController.ts';
import {
  bindEditorialHoverEffects,
  initHeroHeadlineLetterFX,
  observeSectionMaskReveals,
  playIntroChoreography,
  setupScrollProgressBar,
} from './ui/animations.ts';
import {prepareTransparentCrestUrl} from './utils/crestProcessor.ts';

// Tier 1 Google Maps Platform Quota Defense (module root)
let gmpQuotaExceeded = false;
const notifyGmpQuotaExceeded = (): void => {
  gmpQuotaExceeded = true;
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

(window as Window & {gm_authFailure?: () => void}).gm_authFailure = () => {
  notifyGmpQuotaExceeded();
};

const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  origConsoleError.apply(console, args);
  const msg = args.map((a) => String(a)).join(' ');
  if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
    notifyGmpQuotaExceeded();
  }
};

function setupGmpQuotaBanner(): void {
  const banner = document.getElementById('gmp-quota-banner');
  const dismissBtn = document.getElementById('btn-dismiss-gmp-quota');
  if (!banner) return;

  const showBanner = () => {
    banner.hidden = false;
  };

  if (gmpQuotaExceeded) {
    showBanner();
  }

  window.addEventListener('gmp-quota-exceeded', showBanner);
  dismissBtn?.addEventListener('click', () => {
    banner.hidden = true;
  });
}

async function bootstrapMemorialPoster(): Promise<void> {
  setupGmpQuotaBanner();
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = reducedMotionQuery.matches;

  // 1. Mount full-bleed atmospheric backdrop photo (`fon.png`)
  const backdropImg = document.getElementById(
    'poster-backdrop-img'
  ) as HTMLImageElement | null;
  if (backdropImg) {
    backdropImg.src = BACKDROP_PHOTO_PATH;
  }

  // 2. Prepare clean circular transparent school emblem from `gerb.png`
  const crestUrl = await prepareTransparentCrestUrl(SCHOOL_CREST_PATH);

  const footerCrest = document.getElementById(
    'footer-school-crest'
  ) as HTMLImageElement | null;
  if (footerCrest) {
    footerCrest.src = crestUrl;
  }

  // 3. Mount Top-Left 3D School Emblem & Ambient 3D Ember Stage
  const topLeftEmblemHost = document.getElementById('brand-emblem-3d');
  const emblem3d = topLeftEmblemHost
    ? new TopLeftEmblem3D(topLeftEmblemHost, crestUrl)
    : null;
  emblem3d?.setReducedMotion(reducedMotion);

  const stageHost = document.getElementById('stage');
  const ambientStage = stageHost ? new AmbientStage3D(stageHost) : null;
  ambientStage?.setReducedMotion(reducedMotion);

  // 4. Core Editorial Motion & Typography FX
  setupScrollProgressBar();
  bindEditorialHoverEffects();
  initHeroHeadlineLetterFX();

  // 5. Interactive Content Controllers (Biography, Photo Archive, Chronicle Modal, Combat Map)
  const modal = new ModalController();
  new BiographyController(modal);
  new CombatMapController();

  // 6. Single-Page Scroll-Spy Navigation & Mobile Drawer
  const navLinks = document.querySelectorAll<HTMLAnchorElement>('.topbar-nav .nav-link');
  const mobileBtn = document.getElementById('btn-mobile-menu') as HTMLButtonElement | null;
  const mobileDrawer = document.getElementById('mobile-drawer');

  const closeMobileDrawer = () => {
    if (!mobileDrawer || !mobileBtn) return;
    mobileDrawer.hidden = true;
    mobileBtn.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('drawer-open');
  };

  mobileBtn?.addEventListener('click', () => {
    if (!mobileDrawer) return;
    const willOpen = Boolean(mobileDrawer.hidden);
    mobileDrawer.hidden = !willOpen;
    mobileBtn.setAttribute('aria-expanded', String(willOpen));
    document.body.classList.toggle('drawer-open', willOpen);
  });

  mobileDrawer?.querySelectorAll<HTMLAnchorElement>('a').forEach((link) => {
    link.addEventListener('click', closeMobileDrawer);
  });

  const sections = Array.from(document.querySelectorAll<HTMLElement>('main section[id]'));
  if (typeof IntersectionObserver !== 'undefined' && sections.length > 0) {
    const spy = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const id = entry.target.id;
            navLinks.forEach((link) => {
              link.classList.toggle('is-active', link.getAttribute('href') === `#${id}`);
            });
          }
        }
      },
      {rootMargin: '-32% 0px -52% 0px'}
    );
    sections.forEach((s) => spy.observe(s));
  }

  // 7. Launch Intro Splash Cinema (gerb.png Reveal) + Replay Button
  const introSplash = new IntroSplashController(crestUrl, () => {
    playIntroChoreography(reducedMotion);
    observeSectionMaskReveals(reducedMotion);
  });
  introSplash.setReducedMotion(reducedMotion);

  const replayIntro = () => {
    closeMobileDrawer();
    introSplash.setReducedMotion(false);
    introSplash.play();
  };

  document.getElementById('btn-replay-intro')?.addEventListener('click', replayIntro);
  document
    .getElementById('btn-mobile-replay-intro')
    ?.addEventListener('click', replayIntro);

  reducedMotionQuery.addEventListener('change', (ev) => {
    reducedMotion = ev.matches;
    emblem3d?.setReducedMotion(reducedMotion);
    ambientStage?.setReducedMotion(reducedMotion);
    introSplash.setReducedMotion(reducedMotion);
  });

  if (!reducedMotion) {
    introSplash.play();
  } else {
    playIntroChoreography(true);
    observeSectionMaskReveals(true);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  void bootstrapMemorialPoster();
});
