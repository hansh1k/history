export interface EditorialModalPayload {
  meta: string;
  title: string;
  lead: string;
  image?: string;
  imageAlt?: string;
  paragraphs: string[];
  milestones?: string[];
}

export class ModalController {
  private readonly root: HTMLElement | null;
  private readonly closeBtn: HTMLButtonElement | null;
  private readonly metaEl: HTMLElement | null;
  private readonly titleEl: HTMLElement | null;
  private readonly leadEl: HTMLElement | null;
  private readonly bodyEl: HTMLElement | null;
  private lastFocused: HTMLElement | null = null;

  constructor() {
    this.root = document.getElementById('editorial-modal');
    this.closeBtn = document.getElementById('btn-modal-close') as HTMLButtonElement | null;
    this.metaEl = document.getElementById('modal-meta');
    this.titleEl = document.getElementById('modal-title');
    this.leadEl = document.getElementById('modal-lead');
    this.bodyEl = document.getElementById('modal-body');

    this.closeBtn?.addEventListener('click', () => this.close());
    this.root?.addEventListener('click', (e: MouseEvent) => {
      if (e.target === this.root) this.close();
    });

    window.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Escape' && this.root && !this.root.hidden) {
        this.close();
      }
    });
  }

  public open(payload: EditorialModalPayload): void {
    if (!this.root || !this.titleEl || !this.bodyEl) return;

    this.lastFocused = document.activeElement as HTMLElement | null;

    if (this.metaEl) this.metaEl.textContent = payload.meta;
    this.titleEl.textContent = payload.title;
    if (this.leadEl) this.leadEl.textContent = payload.lead;

    this.bodyEl.textContent = '';

    if (payload.image) {
      const mediaWrap = document.createElement('div');
      mediaWrap.className = 'modal-media';
      const img = document.createElement('img');
      img.src = payload.image;
      img.alt = payload.imageAlt || payload.title;
      img.referrerPolicy = 'no-referrer';
      mediaWrap.appendChild(img);
      this.bodyEl.appendChild(mediaWrap);
    }

    for (const text of payload.paragraphs) {
      const p = document.createElement('p');
      p.className = 'modal-paragraph';
      p.textContent = text;
      this.bodyEl.appendChild(p);
    }

    if (payload.milestones && payload.milestones.length > 0) {
      const ul = document.createElement('ul');
      ul.className = 'modal-milestones';
      for (const item of payload.milestones) {
        const li = document.createElement('li');
        li.textContent = item;
        ul.appendChild(li);
      }
      this.bodyEl.appendChild(ul);
    }

    this.root.hidden = false;
    document.body.style.overflow = 'hidden';
    this.closeBtn?.focus();
  }

  public close(): void {
    if (!this.root) return;
    this.root.hidden = true;
    document.body.style.overflow = '';
    this.lastFocused?.focus();
  }
}
