import {COMBAT_MAP_STAGES, type CombatMapStage} from '../data/heroData.ts';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Interactive SVG Tactical Combat Path Map for Ivan Alkhovik:
 * Наровля -> Печи (Борисов) -> Термез / р. Амударья -> Хайратон–Саланг–Кабул -> Наровля.
 * Supports direct waypoint clicks, timeline pills, Prev/Next navigation,
 * animated SVG route progression, and an automated guided tour playback.
 */
export class CombatMapController {
  private readonly svgHost: HTMLElement | null;
  private readonly timelineHost: HTMLElement | null;
  private readonly dossierHost: HTMLElement | null;
  private readonly prevBtn: HTMLButtonElement | null;
  private readonly nextBtn: HTMLButtonElement | null;
  private readonly tourBtn: HTMLButtonElement | null;

  private activeIndex = 0;
  private tourActive = false;
  private tourTimer: number | null = null;

  private activeRoutePath: SVGPathElement | null = null;
  private returnRoutePath: SVGPathElement | null = null;
  private movingMarker: SVGGElement | null = null;
  private routeLength = 1;
  private waypointEls: SVGGElement[] = [];

  // Fraction along the forward combat path [0..1] for stages 0..3
  private readonly stageFractions = [0, 0.16, 0.68, 1.0];

  constructor() {
    this.svgHost = document.getElementById('combat-map-svg-host');
    this.timelineHost = document.getElementById('combat-map-timeline');
    this.dossierHost = document.getElementById('combat-map-dossier');
    this.prevBtn = document.getElementById('btn-map-prev') as HTMLButtonElement | null;
    this.nextBtn = document.getElementById('btn-map-next') as HTMLButtonElement | null;
    this.tourBtn = document.getElementById('btn-map-tour') as HTMLButtonElement | null;

    this.buildSvgMap();
    this.buildTimelineControls();
    this.bindControls();
    this.selectStage(0);
  }

  private createSvgEl<K extends keyof SVGElementTagNameMap>(
    tag: K,
    attrs: Record<string, string | number> = {}
  ): SVGElementTagNameMap[K] {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  }

  private buildSvgMap(): void {
    if (!this.svgHost) return;
    this.svgHost.textContent = '';

    const svg = this.createSvgEl('svg', {
      viewBox: '0 0 880 480',
      class: 'combat-map-svg',
      role: 'img',
      'aria-label': 'Интерактивная карта боевого пути Ивана Альховика',
    });

    // Defs: gradients and glow filter
    const defs = this.createSvgEl('defs');

    const bgGrad = this.createSvgEl('linearGradient', {
      id: 'mapBgGrad',
      x1: '0%',
      y1: '0%',
      x2: '100%',
      y2: '100%',
    });
    bgGrad.append(
      this.createSvgEl('stop', {offset: '0%', 'stop-color': '#12161f'}),
      this.createSvgEl('stop', {offset: '55%', 'stop-color': '#10141c'}),
      this.createSvgEl('stop', {offset: '100%', 'stop-color': '#171412'})
    );

    const routeGrad = this.createSvgEl('linearGradient', {
      id: 'routeAmberGrad',
      x1: '0%',
      y1: '0%',
      x2: '100%',
      y2: '100%',
    });
    routeGrad.append(
      this.createSvgEl('stop', {offset: '0%', 'stop-color': '#f2b857'}),
      this.createSvgEl('stop', {offset: '55%', 'stop-color': '#d98a2b'}),
      this.createSvgEl('stop', {offset: '100%', 'stop-color': '#c93b2b'})
    );

    const mtnGrad = this.createSvgEl('radialGradient', {
      id: 'hinduKushGrad',
      cx: '78%',
      cy: '72%',
      r: '34%',
    });
    mtnGrad.append(
      this.createSvgEl('stop', {offset: '0%', 'stop-color': 'rgba(217, 138, 43, 0.16)'}),
      this.createSvgEl('stop', {offset: '65%', 'stop-color': 'rgba(201, 59, 43, 0.05)'}),
      this.createSvgEl('stop', {offset: '100%', 'stop-color': 'rgba(16, 20, 28, 0)'})
    );

    defs.append(bgGrad, routeGrad, mtnGrad);
    svg.appendChild(defs);

    // Base map plate
    svg.appendChild(
      this.createSvgEl('rect', {
        x: 0,
        y: 0,
        width: 880,
        height: 480,
        fill: 'url(#mapBgGrad)',
      })
    );

    // Hindu Kush mountain thermal highlight zone
    svg.appendChild(
      this.createSvgEl('rect', {
        x: 0,
        y: 0,
        width: 880,
        height: 480,
        fill: 'url(#hinduKushGrad)',
      })
    );

    // Coordinate graticule grid
    const gridGroup = this.createSvgEl('g', {class: 'map-grid'});
    for (let x = 80; x < 880; x += 80) {
      gridGroup.appendChild(
        this.createSvgEl('line', {
          x1: x,
          y1: 0,
          x2: x,
          y2: 480,
          stroke: 'rgba(255,255,255,0.05)',
          'stroke-width': 1,
        })
      );
    }
    for (let y = 80; y < 480; y += 80) {
      gridGroup.appendChild(
        this.createSvgEl('line', {
          x1: 0,
          y1: y,
          x2: 880,
          y2: y,
          stroke: 'rgba(255,255,255,0.05)',
          'stroke-width': 1,
        })
      );
    }
    svg.appendChild(gridGroup);

    // Stylized geographic region silhouettes (Belarus Polesie + Central Asia + Afghan Mountains)
    const landGroup = this.createSvgEl('g', {class: 'map-topography'});

    // Belarus / European sector outline hint
    landGroup.appendChild(
      this.createSvgEl('path', {
        d: 'M 40 60 C 120 45, 255 58, 310 120 C 335 160, 290 250, 225 278 C 155 300, 68 272, 42 200 Z',
        fill: 'rgba(255, 255, 255, 0.025)',
        stroke: 'rgba(255, 255, 255, 0.1)',
        'stroke-width': 1,
        'stroke-dasharray': '4 5',
      })
    );

    // Pripyat River stylized curve near Narovlya
    landGroup.appendChild(
      this.createSvgEl('path', {
        d: 'M 48 182 Q 98 168, 134 186 T 222 198',
        fill: 'none',
        stroke: 'rgba(126, 174, 214, 0.38)',
        'stroke-width': 1.8,
      })
    );

    // Amu Darya Border River (Термез — Хайратон)
    landGroup.appendChild(
      this.createSvgEl('path', {
        d: 'M 438 228 C 482 256, 514 282, 558 292 C 606 303, 646 290, 696 274',
        fill: 'none',
        stroke: 'rgba(104, 172, 226, 0.62)',
        'stroke-width': 3.2,
      })
    );
    landGroup.appendChild(
      this.createSvgEl('path', {
        d: 'M 438 228 C 482 256, 514 282, 558 292 C 606 303, 646 290, 696 274',
        fill: 'none',
        stroke: 'rgba(201, 59, 43, 0.42)',
        'stroke-width': 1,
        'stroke-dasharray': '6 6',
        transform: 'translate(0, 7)',
      })
    );

    // Hindu Kush topographic mountain contour rings (Salang Pass / Kabul area)
    const contourPaths = [
      'M 588 386 C 632 320, 718 296, 808 326 C 844 352, 846 418, 796 446 C 718 468, 616 442, 588 386 Z',
      'M 634 382 C 668 336, 730 322, 784 344 C 814 364, 812 406, 774 424 C 718 442, 650 422, 634 382 Z',
      'M 678 378 C 702 350, 742 344, 768 360 C 786 376, 780 398, 756 406 C 718 416, 686 402, 678 378 Z',
    ];
    contourPaths.forEach((d, idx) => {
      landGroup.appendChild(
        this.createSvgEl('path', {
          d,
          fill: idx === 2 ? 'rgba(217, 138, 43, 0.08)' : 'none',
          stroke: idx === 2 ? 'rgba(217, 138, 43, 0.34)' : 'rgba(255, 255, 255, 0.12)',
          'stroke-width': 1.1,
        })
      );
    });

    // Subtle map cartography region inscriptions
    const regionLabels = [
      {x: 84, y: 78, text: 'БЕЛОРУССКАЯ ССР'},
      {x: 345, y: 175, text: 'МАРШ ЭШЕЛОНА · ~3 450 КМ'},
      {x: 472, y: 248, text: 'Р. АМУДАРЬЯ (ГРАНИЦА)'},
      {x: 694, y: 316, text: 'ГОРЫ ГИНДУКУШ · ПЕРЕВАЛ САЛАНГ'},
      {x: 646, y: 454, text: 'ДЕМОКРАТИЧЕСКАЯ РЕСПУБЛИКА АФГАНИСТАН'},
    ];
    for (const lbl of regionLabels) {
      const t = this.createSvgEl('text', {
        x: lbl.x,
        y: lbl.y,
        class: 'map-region-label',
      });
      t.textContent = lbl.text;
      landGroup.appendChild(t);
    }

    // Compass rose in top-right corner
    const compass = this.createSvgEl('g', {transform: 'translate(816, 62)'});
    compass.appendChild(
      this.createSvgEl('circle', {
        cx: 0,
        cy: 0,
        r: 22,
        fill: 'rgba(10,12,16,0.55)',
        stroke: 'rgba(255,255,255,0.18)',
        'stroke-width': 1,
      })
    );
    compass.appendChild(
      this.createSvgEl('path', {
        d: 'M 0 -17 L 4 0 L 0 17 L -4 0 Z',
        fill: '#d98a2b',
      })
    );
    compass.appendChild(
      this.createSvgEl('path', {
        d: 'M -17 0 L 0 -3 L 17 0 L 0 3 Z',
        fill: 'rgba(255,255,255,0.45)',
      })
    );
    const northText = this.createSvgEl('text', {
      x: 0,
      y: -27,
      'text-anchor': 'middle',
      class: 'map-compass-label',
    });
    northText.textContent = 'С';
    compass.appendChild(northText);
    landGroup.appendChild(compass);

    svg.appendChild(landGroup);

    // Forward Combat Route Path (Stage 0 -> 1 -> 2 -> 3)
    const forwardD =
      'M 112 162 C 142 128, 178 106, 215 102 C 330 92, 434 222, 540 288 C 606 328, 672 346, 738 368';

    // Base subtle ghost route
    svg.appendChild(
      this.createSvgEl('path', {
        d: forwardD,
        fill: 'none',
        stroke: 'rgba(255, 255, 255, 0.16)',
        'stroke-width': 2.5,
        'stroke-dasharray': '5 6',
      })
    );

    // Progressive active amber-crimson route
    this.activeRoutePath = this.createSvgEl('path', {
      d: forwardD,
      fill: 'none',
      stroke: 'url(#routeAmberGrad)',
      'stroke-width': 3.6,
      'stroke-linecap': 'round',
      class: 'map-active-route',
    });
    svg.appendChild(this.activeRoutePath);

    // Return home arc (Stage 3 -> Stage 4 Narovlya Alley of Memory)
    const returnD = 'M 738 368 C 562 436, 338 368, 170 256';
    this.returnRoutePath = this.createSvgEl('path', {
      d: returnD,
      fill: 'none',
      stroke: '#e8c170',
      'stroke-width': 2.4,
      'stroke-dasharray': '7 6',
      opacity: 0.2,
      class: 'map-return-route',
    });
    svg.appendChild(this.returnRoutePath);

    // Animated Tactical Convoy Marker
    this.movingMarker = this.createSvgEl('g', {class: 'map-moving-marker'});
    this.movingMarker.appendChild(
      this.createSvgEl('circle', {
        cx: 0,
        cy: 0,
        r: 13,
        fill: 'rgba(217, 138, 43, 0.22)',
        stroke: '#f2a43b',
        'stroke-width': 1.5,
      })
    );
    this.movingMarker.appendChild(
      this.createSvgEl('circle', {
        cx: 0,
        cy: 0,
        r: 4.5,
        fill: '#ffffff',
      })
    );
    svg.appendChild(this.movingMarker);

    // Interactive Waypoint Nodes
    this.waypointEls = [];
    COMBAT_MAP_STAGES.forEach((stage, index) => {
      const g = this.createSvgEl('g', {
        class: 'map-waypoint',
        transform: `translate(${stage.svgX}, ${stage.svgY})`,
        tabindex: '0',
        role: 'button',
        'aria-label': `Этап ${stage.step}: ${stage.location}`,
        'data-cursor': 'pin',
      });

      // Hit area
      g.appendChild(
        this.createSvgEl('circle', {
          cx: 0,
          cy: 0,
          r: 26,
          fill: 'transparent',
        })
      );

      // Outer tactical diamond frame
      g.appendChild(
        this.createSvgEl('rect', {
          x: -11,
          y: -11,
          width: 22,
          height: 22,
          transform: 'rotate(45)',
          class: 'waypoint-diamond',
        })
      );

      // Center core
      g.appendChild(
        this.createSvgEl('circle', {
          cx: 0,
          cy: 0,
          r: 4,
          class: 'waypoint-core',
        })
      );

      // Label placement tuned per stage so zero labels ever overlap
      const labelOffsets: Array<[number, number, string]> = [
        [-16, -24, 'start'], // 01 Narovlya
        [18, -18, 'start'], // 02 Pechi
        [18, -20, 'start'], // 03 Termez / Amu Darya
        [-14, -26, 'end'], // 04 Afghanistan
        [18, 22, 'start'], // 05 Return Narovlya
      ];
      const [lx, ly, anchor] = labelOffsets[index] ?? [16, -16, 'start'];

      const stepTag = this.createSvgEl('text', {
        x: lx,
        y: ly - 13,
        'text-anchor': anchor,
        class: 'waypoint-step-label',
      });
      stepTag.textContent = `${stage.step} · ${stage.period.split(' · ')[0]}`;

      const cityTag = this.createSvgEl('text', {
        x: lx,
        y: ly + 2,
        'text-anchor': anchor,
        class: 'waypoint-city-label',
      });
      cityTag.textContent = stage.location;

      g.append(stepTag, cityTag);

      g.addEventListener('click', () => {
        this.stopTour();
        this.selectStage(index);
      });
      g.addEventListener('keydown', (e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.stopTour();
          this.selectStage(index);
        }
      });

      svg.appendChild(g);
      this.waypointEls.push(g);
    });

    this.svgHost.appendChild(svg);

    // Measure SVG path length once mounted
    if (this.activeRoutePath) {
      this.routeLength = Math.max(this.activeRoutePath.getTotalLength(), 1);
      this.activeRoutePath.style.strokeDasharray = `${this.routeLength}`;
      this.activeRoutePath.style.strokeDashoffset = `${this.routeLength}`;
    }
  }

  private buildTimelineControls(): void {
    if (!this.timelineHost) return;
    this.timelineHost.textContent = '';

    COMBAT_MAP_STAGES.forEach((stage, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'map-step-btn';
      btn.dataset.stageIndex = String(idx);
      btn.dataset.cursor = 'hover';

      const num = document.createElement('span');
      num.className = 'map-step-num mono-num';
      num.textContent = stage.step;

      const name = document.createElement('span');
      name.className = 'map-step-name';
      name.textContent = stage.location;

      btn.append(num, name);
      btn.addEventListener('click', () => {
        this.stopTour();
        this.selectStage(idx);
      });

      this.timelineHost?.appendChild(btn);
    });
  }

  private bindControls(): void {
    this.prevBtn?.addEventListener('click', () => {
      this.stopTour();
      this.selectStage(
        (this.activeIndex - 1 + COMBAT_MAP_STAGES.length) % COMBAT_MAP_STAGES.length
      );
    });

    this.nextBtn?.addEventListener('click', () => {
      this.stopTour();
      this.selectStage((this.activeIndex + 1) % COMBAT_MAP_STAGES.length);
    });

    this.tourBtn?.addEventListener('click', () => {
      if (this.tourActive) {
        this.stopTour();
      } else {
        this.startTour();
      }
    });
  }

  public selectStage(index: number): void {
    const safeIdx =
      ((index % COMBAT_MAP_STAGES.length) + COMBAT_MAP_STAGES.length) %
      COMBAT_MAP_STAGES.length;
    this.activeIndex = safeIdx;
    const stage = COMBAT_MAP_STAGES[safeIdx];

    // Update waypoint active & visited states
    this.waypointEls.forEach((el, idx) => {
      el.classList.toggle('is-active', idx === safeIdx);
      el.classList.toggle('is-visited', idx < safeIdx);
    });

    // Update timeline tab buttons
    this.timelineHost
      ?.querySelectorAll<HTMLButtonElement>('.map-step-btn')
      .forEach((btn, idx) => {
        btn.classList.toggle('is-active', idx === safeIdx);
        btn.setAttribute('aria-pressed', String(idx === safeIdx));
      });

    // Animate progressive SVG path & convoy marker
    if (this.activeRoutePath) {
      const forwardFrac = safeIdx >= 4 ? 1 : (this.stageFractions[safeIdx] ?? 0);
      const offset = this.routeLength * (1 - forwardFrac);
      this.activeRoutePath.style.strokeDashoffset = `${offset.toFixed(1)}`;
    }

    if (this.returnRoutePath) {
      this.returnRoutePath.setAttribute('opacity', safeIdx === 4 ? '0.92' : '0.2');
    }

    if (this.movingMarker) {
      this.movingMarker.setAttribute(
        'transform',
        `translate(${stage.svgX}, ${stage.svgY})`
      );
    }

    this.renderDossier(stage);
  }

  private renderDossier(stage: CombatMapStage): void {
    if (!this.dossierHost) return;
    this.dossierHost.textContent = '';

    const head = document.createElement('div');
    head.className = 'map-dossier-head';

    const meta = document.createElement('div');
    meta.className = 'map-dossier-meta mono-num';
    meta.textContent = `Этап ${stage.step} · ${stage.period}`;

    const title = document.createElement('h3');
    title.className = 'map-dossier-title';
    title.textContent = stage.location;

    const region = document.createElement('div');
    region.className = 'map-dossier-region';
    region.textContent = `${stage.region} · ${stage.coordsLabel}`;

    head.append(meta, title, region);

    const stats = document.createElement('div');
    stats.className = 'map-dossier-stats';
    const statRole = document.createElement('div');
    statRole.className = 'map-stat-row';
    statRole.innerHTML = `<span class="map-stat-label">Задача этапа</span><span class="map-stat-val"></span>`;
    statRole.querySelector('.map-stat-val')!.textContent = stage.shortRole;

    const statDist = document.createElement('div');
    statDist.className = 'map-stat-row';
    statDist.innerHTML = `<span class="map-stat-label">Рубеж / ориентир</span><span class="map-stat-val mono-num"></span>`;
    statDist.querySelector('.map-stat-val')!.textContent = stage.elevationOrDist;

    stats.append(statRole, statDist);

    const desc = document.createElement('p');
    desc.className = 'map-dossier-desc';
    desc.textContent = stage.description;

    const ul = document.createElement('ul');
    ul.className = 'map-dossier-tasks';
    for (const task of stage.tasks) {
      const li = document.createElement('li');
      li.textContent = task;
      ul.appendChild(li);
    }

    const quote = document.createElement('blockquote');
    quote.className = 'map-dossier-quote';
    quote.textContent = stage.memoryQuote;

    this.dossierHost.append(head, stats, desc, ul, quote);
  }

  private startTour(): void {
    this.tourActive = true;
    if (this.tourBtn) {
      this.tourBtn.textContent = 'Остановить маршрут';
      this.tourBtn.classList.add('is-playing');
    }
    this.selectStage(0);
    this.tourTimer = window.setInterval(() => {
      const next = this.activeIndex + 1;
      if (next >= COMBAT_MAP_STAGES.length) {
        this.stopTour();
        return;
      }
      this.selectStage(next);
    }, 3400);
  }

  private stopTour(): void {
    this.tourActive = false;
    if (this.tourTimer !== null) {
      clearInterval(this.tourTimer);
      this.tourTimer = null;
    }
    if (this.tourBtn) {
      this.tourBtn.textContent = 'Проложить маршрут';
      this.tourBtn.classList.remove('is-playing');
    }
  }

  public dispose(): void {
    this.stopTour();
  }
}
