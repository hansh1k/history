import {
  ARCHIVE_PHOTOS,
  BIO_CHAPTERS,
  CHRONICLE_CARDS,
  CONTEST_REPORT_SPEECH,
  DOSSIER_SPECS,
  HERO_HIGHLIGHTS,
  NAROVLYA_VETERANS,
  PHOTO_ARCHIVE_ITEMS,
} from '../data/heroData.ts';
import type {ModalController} from './ModalController.ts';

/**
 * Renders the hero highlights, biographical dossier with fixed veteran portrait
 * + lightbox inspect, 5-chapter biography reader, 6 photo chronicle cards,
 * interactive photo archive gallery, Narovlya veterans roster, and live
 * cursor-tracking specular glare / 3D micro-tilt across photo surfaces.
 */
export class BiographyController {
  private readonly modal: ModalController;
  private activeChapterId = BIO_CHAPTERS[0].id;
  private activePhotoIndex = 0;

  constructor(modal: ModalController) {
    this.modal = modal;
    this.renderHeroHighlights();
    this.renderDossierSpecs();
    this.initVeteranPortraitInspect();
    this.renderBioChapterTabs();
    this.renderActiveBioChapter();
    this.renderChronicleCards();
    this.initPhotoArchive();
    this.renderVeteransRoster();
    this.bindReportSpeechButton();
    this.initPhotoGlareEffects();
  }

  private renderHeroHighlights(): void {
    const host = document.getElementById('hero-highlights-grid');
    if (!host) return;
    host.textContent = '';

    for (const item of HERO_HIGHLIGHTS) {
      const card = document.createElement('article');
      card.className = 'highlight-card';
      card.dataset.cursor = 'hover';

      const idx = document.createElement('span');
      idx.className = 'card-index mono-num';
      idx.textContent = item.index;

      const title = document.createElement('h3');
      title.className = 'highlight-title';
      title.textContent = item.title;

      const detail = document.createElement('p');
      detail.className = 'highlight-detail';
      detail.textContent = item.detail;

      card.append(idx, title, detail);
      host.appendChild(card);
    }
  }

  private renderDossierSpecs(): void {
    const host = document.getElementById('dossier-cards-host');
    if (!host) return;
    host.textContent = '';

    for (const spec of DOSSIER_SPECS) {
      const row = document.createElement('div');
      row.className = 'dossier-card';

      const label = document.createElement('span');
      label.className = 'dossier-card-label';
      label.textContent = spec.label;

      const val = document.createElement('span');
      val.className = 'dossier-card-val';
      val.textContent = spec.value;

      row.append(label, val);
      host.appendChild(row);
    }
  }

  /**
   * Opens the fixed portrait photograph of Ivan Kalistratovich Alkhovik in the
   * editorial lightbox modal on click.
   */
  private initVeteranPortraitInspect(): void {
    const frame = document.getElementById('veteran-photo-frame');
    frame?.addEventListener('click', () => {
      this.modal.open({
        meta: 'Портрет героя · г. Наровля, февраль 2026 г.',
        title: 'Альховик Иван Калистратович',
        lead: 'Воин-интернационалист, механик-водитель среднего танка Т-62 (Афганистан, 1979–1981).',
        image: ARCHIVE_PHOTOS.alkhovikPortrait,
        imageAlt:
          'Воин-интернационалист Иван Калистратович Альховик на памятной встрече с учащимися Наровли',
        paragraphs: [
          'Иван Калистратович Альховик в форме с боевыми и юбилейными наградами рядом с тематической экспозицией «Афганский альбом» и учащимися «Школы мира» в Наровле.',
          'В преддверии Дня памяти воинов-интернационалистов ветеран встретился с молодёжью, рассказал о переправе через Амударью, службе в интернациональном танковом экипаже и ответил на вопросы ребят.',
        ],
      });
    });
  }

  private renderBioChapterTabs(): void {
    const tabsHost = document.getElementById('bio-chapter-tabs');
    if (!tabsHost) return;
    tabsHost.textContent = '';

    for (const chapter of BIO_CHAPTERS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bio-tab-btn';
      btn.textContent = chapter.tabLabel;
      btn.dataset.chapterId = chapter.id;
      btn.dataset.cursor = 'hover';
      btn.setAttribute('aria-pressed', String(chapter.id === this.activeChapterId));
      if (chapter.id === this.activeChapterId) {
        btn.classList.add('is-active');
      }

      btn.addEventListener('click', () => {
        this.activeChapterId = chapter.id;
        tabsHost.querySelectorAll<HTMLButtonElement>('.bio-tab-btn').forEach((b) => {
          const active = b.dataset.chapterId === this.activeChapterId;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        this.renderActiveBioChapter();
      });

      tabsHost.appendChild(btn);
    }
  }

  private renderActiveBioChapter(): void {
    const host = document.getElementById('bio-chapter-body');
    if (!host) return;

    const chapter =
      BIO_CHAPTERS.find((c) => c.id === this.activeChapterId) ?? BIO_CHAPTERS[0];

    host.textContent = '';

    const period = document.createElement('div');
    period.className = 'bio-chapter-period mono-num';
    period.textContent = chapter.period;

    const heading = document.createElement('h3');
    heading.className = 'bio-chapter-heading';
    heading.textContent = chapter.heading;

    const summary = document.createElement('p');
    summary.className = 'bio-chapter-summary';
    summary.textContent = chapter.summary;

    host.append(period, heading, summary);

    for (const text of chapter.paragraphs) {
      const p = document.createElement('p');
      p.className = 'bio-chapter-text';
      p.textContent = text;
      host.appendChild(p);
    }

    const fact = document.createElement('div');
    fact.className = 'bio-chapter-fact';
    const factLabel = document.createElement('span');
    factLabel.className = 'bio-fact-label';
    factLabel.textContent = chapter.keyFactLabel;
    const factValue = document.createElement('span');
    factValue.className = 'bio-fact-value';
    factValue.textContent = chapter.keyFactValue;
    fact.append(factLabel, factValue);

    host.appendChild(fact);
  }

  private renderChronicleCards(): void {
    const host = document.getElementById('chronicle-facts-grid');
    if (!host) return;
    host.textContent = '';

    for (const item of CHRONICLE_CARDS) {
      const card = document.createElement('article');
      card.className = 'chronicle-fact-card reveal-card';
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.dataset.cursor = 'inspect';

      if (item.image) {
        const media = document.createElement('div');
        media.className = 'chronicle-card-media photo-fx-surface';
        const img = document.createElement('img');
        img.src = item.image;
        img.alt = item.imageAlt || item.title;
        img.referrerPolicy = 'no-referrer';
        const glare = document.createElement('span');
        glare.className = 'photo-glare-layer';
        glare.setAttribute('aria-hidden', 'true');
        const sheen = document.createElement('span');
        sheen.className = 'photo-sheen-layer';
        sheen.setAttribute('aria-hidden', 'true');
        media.append(img, glare, sheen);
        card.appendChild(media);
      }

      const body = document.createElement('div');
      body.className = 'chronicle-card-body';

      const years = document.createElement('div');
      years.className = 'chronicle-years mono-num';
      years.textContent = `${item.years} · ${item.category}`;

      const title = document.createElement('h3');
      title.className = 'chronicle-title';
      title.textContent = item.title;

      const summary = document.createElement('p');
      summary.className = 'chronicle-summary';
      summary.textContent = item.summary;

      const action = document.createElement('span');
      action.className = 'chronicle-read-more';
      action.textContent = 'Читать эпизод →';

      body.append(years, title, summary, action);
      card.appendChild(body);

      const openCard = () => {
        this.modal.open({
          meta: `${item.years} · ${item.category}`,
          title: item.title,
          lead: item.lead,
          image: item.image,
          imageAlt: item.imageAlt,
          paragraphs: item.paragraphs,
          milestones: item.milestones,
        });
      };

      card.addEventListener('click', openCard);
      card.addEventListener('keydown', (e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openCard();
        }
      });

      host.appendChild(card);
    }
  }

  /**
   * Interactive Documentary Photo Showcase (T-62 & Afghan Combat Path),
   * replacing the 3D T-62 model with crisp curated photography + lightbox zoom.
   */
  private initPhotoArchive(): void {
    const tabsHost = document.getElementById('photo-archive-tabs');
    const prevBtn = document.getElementById('btn-photo-prev');
    const nextBtn = document.getElementById('btn-photo-next');
    const zoomBtn = document.getElementById('btn-photo-zoom');
    const mainStage = document.getElementById('photo-stage-frame');

    if (tabsHost) {
      tabsHost.textContent = '';
      PHOTO_ARCHIVE_ITEMS.forEach((item, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = idx === 0 ? 'photo-thumb-btn is-active' : 'photo-thumb-btn';
        btn.dataset.cursor = 'hover';
        btn.setAttribute('aria-pressed', String(idx === 0));

        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'photo-thumb-media';
        const img = document.createElement('img');
        img.src = item.image;
        img.alt = item.imageAlt;
        img.referrerPolicy = 'no-referrer';
        thumbWrap.appendChild(img);

        const meta = document.createElement('div');
        meta.className = 'photo-thumb-meta';
        const num = document.createElement('span');
        num.className = 'photo-thumb-num mono-num';
        num.textContent = item.tabLabel;
        const caption = document.createElement('span');
        caption.className = 'photo-thumb-period';
        caption.textContent = item.period;
        meta.append(num, caption);

        btn.append(thumbWrap, meta);
        btn.addEventListener('click', () => this.selectPhoto(idx));
        tabsHost.appendChild(btn);
      });
    }

    prevBtn?.addEventListener('click', () => {
      this.selectPhoto(
        (this.activePhotoIndex - 1 + PHOTO_ARCHIVE_ITEMS.length) %
          PHOTO_ARCHIVE_ITEMS.length
      );
    });

    nextBtn?.addEventListener('click', () => {
      this.selectPhoto((this.activePhotoIndex + 1) % PHOTO_ARCHIVE_ITEMS.length);
    });

    const openActiveInModal = () => {
      const item = PHOTO_ARCHIVE_ITEMS[this.activePhotoIndex];
      if (!item) return;
      this.modal.open({
        meta: `Фотохроника ${item.index} · ${item.period}`,
        title: item.title,
        lead: item.spec,
        image: item.image,
        imageAlt: item.imageAlt,
        paragraphs: [item.caption],
      });
    };

    zoomBtn?.addEventListener('click', openActiveInModal);
    mainStage?.addEventListener('click', openActiveInModal);

    this.selectPhoto(0);
  }

  private selectPhoto(index: number): void {
    const safeIdx =
      ((index % PHOTO_ARCHIVE_ITEMS.length) + PHOTO_ARCHIVE_ITEMS.length) %
      PHOTO_ARCHIVE_ITEMS.length;
    this.activePhotoIndex = safeIdx;
    const item = PHOTO_ARCHIVE_ITEMS[safeIdx];

    const imgEl = document.getElementById('photo-stage-img') as HTMLImageElement | null;
    const codeEl = document.getElementById('photo-plate-code');
    const periodEl = document.getElementById('photo-archive-period');
    const titleEl = document.getElementById('photo-archive-title');
    const specEl = document.getElementById('photo-archive-spec');
    const descEl = document.getElementById('photo-archive-desc');

    if (imgEl) {
      imgEl.src = item.image;
      imgEl.alt = item.imageAlt;
    }
    const totalLabel = String(PHOTO_ARCHIVE_ITEMS.length).padStart(2, '0');
    if (codeEl) codeEl.textContent = `КАДР ${item.index} / ${totalLabel} · ${item.period.toUpperCase()}`;
    if (periodEl) periodEl.textContent = item.period;
    if (titleEl) titleEl.textContent = item.title;
    if (specEl) specEl.textContent = item.spec;
    if (descEl) descEl.textContent = item.caption;

    document
      .querySelectorAll<HTMLButtonElement>('#photo-archive-tabs .photo-thumb-btn')
      .forEach((btn, idx) => {
        btn.classList.toggle('is-active', idx === safeIdx);
        btn.setAttribute('aria-pressed', String(idx === safeIdx));
      });
  }

  private renderVeteransRoster(): void {
    const host = document.getElementById('veterans-roster-grid');
    if (!host) return;
    host.textContent = '';

    NAROVLYA_VETERANS.forEach((vet, index) => {
      const card = document.createElement('div');
      card.className = 'veteran-card';
      if (vet.featured) card.classList.add('is-featured');
      if (vet.memoriam) card.classList.add('is-memoriam');

      const num = document.createElement('span');
      num.className = 'veteran-num mono-num';
      num.textContent = String(index + 1).padStart(2, '0');

      const name = document.createElement('div');
      name.className = 'veteran-name';
      name.textContent = vet.fullName;

      const note = document.createElement('div');
      note.className = 'veteran-note';
      note.textContent = vet.note;

      card.append(num, name, note);
      host.appendChild(card);
    });
  }

  private bindReportSpeechButton(): void {
    const openSpeech = () => {
      this.modal.open({
        meta: CONTEST_REPORT_SPEECH.meta,
        title: CONTEST_REPORT_SPEECH.title,
        lead: CONTEST_REPORT_SPEECH.lead,
        paragraphs: CONTEST_REPORT_SPEECH.paragraphs,
        milestones: CONTEST_REPORT_SPEECH.milestones,
      });
    };

    document.getElementById('btn-open-report')?.addEventListener('click', openSpeech);
    document.getElementById('btn-footer-report')?.addEventListener('click', openSpeech);
  }

  /**
   * Attaches live cursor-tracking specular highlights, subtle image parallax,
   * and gentle 3D glass tilt to every interactive photograph surface.
   */
  private initPhotoGlareEffects(): void {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const surfaces = document.querySelectorAll<HTMLElement>('.photo-fx-surface');

    surfaces.forEach((surface) => {
      const enableTilt = surface.id === 'veteran-photo-frame';

      surface.addEventListener('pointermove', (e: PointerEvent) => {
        const rect = surface.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;

        const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
        const cx = nx - 0.5;
        const cy = ny - 0.5;

        surface.style.setProperty('--gx', `${(nx * 100).toFixed(1)}%`);
        surface.style.setProperty('--gy', `${(ny * 100).toFixed(1)}%`);
        surface.style.setProperty('--px', `${(-cx * 12).toFixed(1)}px`);
        surface.style.setProperty('--py', `${(-cy * 10).toFixed(1)}px`);

        if (enableTilt && !reducedMotion) {
          surface.style.setProperty('--rx', `${(-cy * 5.5).toFixed(2)}deg`);
          surface.style.setProperty('--ry', `${(cx * 6.5).toFixed(2)}deg`);
        }
      });

      surface.addEventListener('pointerleave', () => {
        surface.style.setProperty('--gx', '50%');
        surface.style.setProperty('--gy', '50%');
        surface.style.setProperty('--px', '0px');
        surface.style.setProperty('--py', '0px');
        if (enableTilt) {
          surface.style.setProperty('--rx', '0deg');
          surface.style.setProperty('--ry', '0deg');
        }
      });
    });
  }
}
