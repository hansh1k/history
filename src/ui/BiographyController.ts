import {
  BIO_CHAPTERS,
  CHRONICLE_CARDS,
  CONTEST_REPORT_SPEECH,
  DOSSIER_SPECS,
  HERO_HIGHLIGHTS,
  NAROVLYA_VETERANS,
  PHOTO_ARCHIVE_ITEMS,
} from '../data/heroData.ts';
import type {ModalController} from './ModalController.ts';

const VETERAN_PHOTO_STORAGE_KEY = 'narovlya_alkhovik_personal_photo_v1';

/**
 * Renders the hero highlights, biographical dossier with personal archival photo
 * upload slot, 5-chapter biography reader, 6 photo chronicle cards, interactive
 * T-62 & combat-path photo archive gallery, and Narovlya veterans roster.
 */
export class BiographyController {
  private readonly modal: ModalController;
  private activeChapterId = BIO_CHAPTERS[0].id;
  private activePhotoIndex = 0;

  constructor(modal: ModalController) {
    this.modal = modal;
    this.renderHeroHighlights();
    this.renderDossierSpecs();
    this.initPersonalPhotoSlot();
    this.renderBioChapterTabs();
    this.renderActiveBioChapter();
    this.renderChronicleCards();
    this.initPhotoArchive();
    this.renderVeteransRoster();
    this.bindReportSpeechButton();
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
   * Lets the student attach a genuine personal archival photo of Ivan Alkhovik
   * (from the school museum or family archive) with localStorage persistence.
   */
  private initPersonalPhotoSlot(): void {
    const input = document.getElementById('veteran-photo-input') as HTMLInputElement | null;
    const uploadBtn = document.getElementById('btn-upload-veteran-photo');
    const clearBtn = document.getElementById('btn-clear-veteran-photo');
    const previewImg = document.getElementById(
      'veteran-photo-img'
    ) as HTMLImageElement | null;
    const emptyState = document.getElementById('veteran-photo-empty');

    const applyPhoto = (dataUrl: string | null) => {
      if (!previewImg || !emptyState || !clearBtn) return;
      if (dataUrl) {
        previewImg.src = dataUrl;
        previewImg.hidden = false;
        emptyState.hidden = true;
        clearBtn.hidden = false;
      } else {
        previewImg.removeAttribute('src');
        previewImg.hidden = true;
        emptyState.hidden = false;
        clearBtn.hidden = true;
      }
    };

    try {
      const saved = window.localStorage.getItem(VETERAN_PHOTO_STORAGE_KEY);
      if (saved) applyPhoto(saved);
    } catch {
      // Ignore storage errors in restricted environments
    }

    uploadBtn?.addEventListener('click', () => input?.click());

    input?.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : null;
        if (!result) return;
        applyPhoto(result);
        try {
          window.localStorage.setItem(VETERAN_PHOTO_STORAGE_KEY, result);
        } catch {
          // Ignore quota exceeded on large files
        }
      };
      reader.readAsDataURL(file);
      input.value = '';
    });

    clearBtn?.addEventListener('click', () => {
      applyPhoto(null);
      try {
        window.localStorage.removeItem(VETERAN_PHOTO_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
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
        media.className = 'chronicle-card-media';
        const img = document.createElement('img');
        img.src = item.image;
        img.alt = item.imageAlt || item.title;
        img.referrerPolicy = 'no-referrer';
        media.appendChild(img);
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
    if (codeEl) codeEl.textContent = `КАДР ${item.index} / 0${PHOTO_ARCHIVE_ITEMS.length} · ${item.period.toUpperCase()}`;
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
}
