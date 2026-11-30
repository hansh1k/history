import {
  ARCHIVE_PHOTOS,
  COMBAT_MAP_BOUNDS,
  COMBAT_MAP_STAGES,
  COMBAT_ROUTE_LEGS,
  RETURN_ROUTE_COORDS,
  type CombatMapStage,
  type GeoCoord,
} from '../data/heroData.ts';

const SVG_NS = 'http://www.w3.org/2000/svg';

interface ProjectedPoint {
  xPx: number;
  yPx: number;
  xPct: number;
  yPct: number;
}

/**
 * Interactive Satellite Map Photograph with SVG Combat Route & Clickable Pins:
 * Наровля -> Печи (Борисов) -> Термез / р. Амударья -> Хайратон–Саланг–Кабул -> Наровля.
 * Uses a real NASA Blue Marble Equirectangular satellite photograph cropped to
 * [20°E..78°E, 28°N..60°N] so every coordinate maps mathematically onto the terrain.
 */
export class CombatMapController {
  private readonly mapHost: HTMLElement | null;
  private readonly timelineHost: HTMLElement | null;
  private readonly dossierHost: HTMLElement | null;
  private readonly overviewBtn: HTMLButtonElement | null;
  private readonly prevBtn: HTMLButtonElement | null;
  private readonly nextBtn: HTMLButtonElement | null;
  private readonly tourBtn: HTMLButtonElement | null;

  private activeIndex = 0;
  private zoomedIn = false;
  private tourActive = false;
  private tourTimer: number | null = null;

  private stageLayer: HTMLElement | null = null;
  private activeCasingPath: SVGPathElement | null = null;
  private activeRoutePath: SVGPathElement | null = null;
  private returnRoutePath: SVGPathElement | null = null;
  private pulseRing: SVGCircleElement | null = null;
  private pulseDot: SVGCircleElement | null = null;
  private routeTotalLength = 1;
  private stagePathFractions: number[] = [0, 0.12, 0.88, 1];
  private pinButtons: HTMLButtonElement[] = [];

  constructor() {
    this.mapHost = document.getElementById('combat-map-canvas');
    this.timelineHost = document.getElementById('combat-map-timeline');
    this.dossierHost = document.getElementById('combat-map-dossier');
    this.overviewBtn = document.getElementById('btn-map-overview') as HTMLButtonElement | null;
    this.prevBtn = document.getElementById('btn-map-prev') as HTMLButtonElement | null;
    this.nextBtn = document.getElementById('btn-map-next') as HTMLButtonElement | null;
    this.tourBtn = document.getElementById('btn-map-tour') as HTMLButtonElement | null;

    this.buildPhotoMap();
    this.buildTimelineControls();
    this.bindControls();
    this.selectStage(0, {zoomCamera: false});
  }

  private project(lat: number, lng: number): ProjectedPoint {
    const xNorm =
      (lng - COMBAT_MAP_BOUNDS.minLng) /
      (COMBAT_MAP_BOUNDS.maxLng - COMBAT_MAP_BOUNDS.minLng);
    const yNorm =
      (COMBAT_MAP_BOUNDS.maxLat - lat) /
      (COMBAT_MAP_BOUNDS.maxLat - COMBAT_MAP_BOUNDS.minLat);
    return {
      xPx: xNorm * COMBAT_MAP_BOUNDS.width,
      yPx: yNorm * COMBAT_MAP_BOUNDS.height,
      xPct: xNorm * 100,
      yPct: yNorm * 100,
    };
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

  private buildSmoothPath(coords: GeoCoord[]): string {
    if (coords.length === 0) return '';
    const pts = coords.map((c) => this.project(c.lat, c.lng));
    if (pts.length === 1) {
      return `M ${pts[0].xPx.toFixed(1)} ${pts[0].yPx.toFixed(1)}`;
    }

    let d = `M ${pts[0].xPx.toFixed(1)} ${pts[0].yPx.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];

      const cp1x = p1.xPx + (p2.xPx - p0.xPx) / 6;
      const cp1y = p1.yPx + (p2.yPx - p0.yPx) / 6;
      const cp2x = p2.xPx - (p3.xPx - p1.xPx) / 6;
      const cp2y = p2.yPx - (p3.yPx - p1.yPx) / 6;

      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.xPx.toFixed(1)} ${p2.yPx.toFixed(1)}`;
    }
    return d;
  }

  private collectForwardCoords(): GeoCoord[] {
    const merged: GeoCoord[] = [];
    COMBAT_ROUTE_LEGS.forEach((leg, legIdx) => {
      leg.forEach((pt, ptIdx) => {
        if (legIdx > 0 && ptIdx === 0) return;
        merged.push(pt);
      });
    });
    return merged;
  }

  private buildPhotoMap(): void {
    if (!this.mapHost) return;
    this.mapHost.textContent = '';

    const viewport = document.createElement('div');
    viewport.className = 'photo-map-viewport';

    const stage = document.createElement('div');
    stage.className = 'photo-map-stage';
    this.stageLayer = stage;

    // 1. Real NASA Blue Marble Satellite Map Photograph
    const img = document.createElement('img');
    img.src = ARCHIVE_PHOTOS.combatMap;
    img.alt =
      'Спутниковая физическая карта Евразии от Беларуси до Афганистана с маршрутом боевого пути Ивана Альховика';
    img.className = 'photo-map-img';
    img.referrerPolicy = 'no-referrer';
    img.draggable = false;

    // Subtle atmospheric vignette so markers and route pop cleanly over snow & desert
    const vignette = document.createElement('div');
    vignette.className = 'photo-map-vignette';
    vignette.setAttribute('aria-hidden', 'true');

    // 2. SVG Route & Cartographic Overlay synced 1:1 to photo aspect ratio (1740x960)
    const svg = this.createSvgEl('svg', {
      viewBox: `0 0 ${COMBAT_MAP_BOUNDS.width} ${COMBAT_MAP_BOUNDS.height}`,
      class: 'photo-map-svg',
      'aria-hidden': 'true',
    });

    const defs = this.createSvgEl('defs');

    const routeGrad = this.createSvgEl('linearGradient', {
      id: 'photoRouteGrad',
      x1: '10%',
      y1: '15%',
      x2: '90%',
      y2: '80%',
    });
    routeGrad.append(
      this.createSvgEl('stop', {offset: '0%', 'stop-color': '#f2b857'}),
      this.createSvgEl('stop', {offset: '55%', 'stop-color': '#e87924'}),
      this.createSvgEl('stop', {offset: '100%', 'stop-color': '#e03e2d'})
    );

    const arrowMarker = this.createSvgEl('marker', {
      id: 'routeArrowHead',
      viewBox: '0 0 12 12',
      refX: 9,
      refY: 6,
      markerWidth: 7,
      markerHeight: 7,
      orient: 'auto-start-reverse',
    });
    arrowMarker.appendChild(
      this.createSvgEl('path', {
        d: 'M 1 1 L 11 6 L 1 11 L 3.5 6 Z',
        fill: '#f2b857',
        stroke: '#0a0c10',
        'stroke-width': 0.8,
      })
    );

    defs.append(routeGrad, arrowMarker);
    svg.appendChild(defs);

    // Subtle geographic graticule (every 10° lon / 8° lat)
    const grid = this.createSvgEl('g', {class: 'photo-map-grid'});
    for (let lng = 30; lng <= 70; lng += 10) {
      const pTop = this.project(COMBAT_MAP_BOUNDS.maxLat, lng);
      const pBot = this.project(COMBAT_MAP_BOUNDS.minLat, lng);
      grid.appendChild(
        this.createSvgEl('line', {
          x1: pTop.xPx,
          y1: pTop.yPx,
          x2: pBot.xPx,
          y2: pBot.yPx,
          stroke: 'rgba(255,255,255,0.12)',
          'stroke-width': 1,
          'stroke-dasharray': '4 8',
        })
      );
    }
    for (let lat = 36; lat <= 52; lat += 8) {
      const pLeft = this.project(lat, COMBAT_MAP_BOUNDS.minLng);
      const pRight = this.project(lat, COMBAT_MAP_BOUNDS.maxLng);
      grid.appendChild(
        this.createSvgEl('line', {
          x1: pLeft.xPx,
          y1: pLeft.yPx,
          x2: pRight.xPx,
          y2: pRight.yPx,
          stroke: 'rgba(255,255,255,0.12)',
          'stroke-width': 1,
          'stroke-dasharray': '4 8',
        })
      );
    }
    svg.appendChild(grid);

    // Geographic landmark inscriptions anchored to exact lat/lng on the satellite photo
    const geoLabels: Array<{lat: number; lng: number; text: string; water?: boolean}> = [
      {lat: 56.2, lng: 27.6, text: 'БЕЛАРУСЬ'},
      {lat: 43.3, lng: 34.4, text: 'ЧЁРНОЕ МОРЕ', water: true},
      {lat: 41.8, lng: 50.8, text: 'КАСПИЙСКОЕ МОРЕ', water: true},
      {lat: 45.2, lng: 59.6, text: 'АРАЛ', water: true},
      {lat: 53.6, lng: 51.5, text: 'МАРШ ЭШЕЛОНА · ~3 450 КМ'},
      {lat: 33.4, lng: 64.8, text: 'АФГАНИСТАН'},
      {lat: 36.2, lng: 72.8, text: 'ГИНДУКУШ'},
    ];
    for (const lbl of geoLabels) {
      const pos = this.project(lbl.lat, lbl.lng);
      const textEl = this.createSvgEl('text', {
        x: pos.xPx,
        y: pos.yPx,
        'text-anchor': 'middle',
        class: lbl.water ? 'photo-geo-label is-water' : 'photo-geo-label',
      });
      textEl.textContent = lbl.text;
      svg.appendChild(textEl);
    }

    // Forward route path (Narovlya -> Pechi -> Termez/Amu Darya -> Salang/Kabul)
    const forwardCoords = this.collectForwardCoords();
    const forwardD = this.buildSmoothPath(forwardCoords);

    // Full preview dashed route
    svg.appendChild(
      this.createSvgEl('path', {
        d: forwardD,
        fill: 'none',
        stroke: 'rgba(255, 255, 255, 0.36)',
        'stroke-width': 3.2,
        'stroke-dasharray': '10 10',
      })
    );

    // Dark contrast casing under active forward route
    this.activeCasingPath = this.createSvgEl('path', {
      d: forwardD,
      fill: 'none',
      stroke: 'rgba(10, 12, 16, 0.82)',
      'stroke-width': 10,
      'stroke-linecap': 'round',
      class: 'photo-route-animated',
    });
    svg.appendChild(this.activeCasingPath);

    // Active crimson-gold combat route
    this.activeRoutePath = this.createSvgEl('path', {
      d: forwardD,
      fill: 'none',
      stroke: 'url(#photoRouteGrad)',
      'stroke-width': 5.5,
      'stroke-linecap': 'round',
      'marker-mid': 'url(#routeArrowHead)',
      'marker-end': 'url(#routeArrowHead)',
      class: 'photo-route-animated',
    });
    svg.appendChild(this.activeRoutePath);

    // Return home arc (Afghanistan -> Narovlya)
    const returnD = this.buildSmoothPath(RETURN_ROUTE_COORDS);
    this.returnRoutePath = this.createSvgEl('path', {
      d: returnD,
      fill: 'none',
      stroke: '#f5d07a',
      'stroke-width': 4,
      'stroke-dasharray': '13 9',
      'stroke-linecap': 'round',
      opacity: 0.36,
      class: 'photo-return-route',
    });
    svg.appendChild(this.returnRoutePath);

    // Animated pulse ring on active geographic point
    const firstPt = this.project(COMBAT_MAP_STAGES[0].lat, COMBAT_MAP_STAGES[0].lng);
    this.pulseRing = this.createSvgEl('circle', {
      cx: firstPt.xPx,
      cy: firstPt.yPx,
      r: 22,
      fill: 'rgba(201, 59, 43, 0.25)',
      stroke: '#f2a43b',
      'stroke-width': 2.5,
      class: 'photo-map-pulse',
    });
    this.pulseDot = this.createSvgEl('circle', {
      cx: firstPt.xPx,
      cy: firstPt.yPx,
      r: 7,
      fill: '#ffffff',
      stroke: '#c93b2b',
      'stroke-width': 3,
      class: 'photo-map-pulse-dot',
    });
    svg.append(this.pulseRing, this.pulseDot);

    // 3. Clickable HTML Marker Pins Layer
    const pinsLayer = document.createElement('div');
    pinsLayer.className = 'photo-map-pins';

    this.pinButtons = [];
    // Per-stage pin placement direction so all 5 labels stay crisp & non-overlapping
    const pinAlignClasses = [
      'align-right', // 01 Narovlya
      'align-right-top', // 02 Pechi (Borisov)
      'align-left-top', // 03 Termez / Amu Darya
      'align-left-bottom', // 04 Salang / Kabul
      'align-bottom-offset', // 05 Narovlya Alley of Memory
    ];

    COMBAT_MAP_STAGES.forEach((stageData, idx) => {
      const pos = this.project(stageData.lat, stageData.lng);

      const pin = document.createElement('button');
      pin.type = 'button';
      pin.className = `photo-map-pin ${pinAlignClasses[idx] ?? 'align-right'}`;
      pin.style.left = `${pos.xPct.toFixed(3)}%`;
      pin.style.top = `${pos.yPct.toFixed(3)}%`;
      pin.setAttribute('aria-label', `Этап ${stageData.step}: ${stageData.location}`);
      pin.dataset.cursor = 'pin';

      const dot = document.createElement('span');
      dot.className = 'photo-pin-anchor';

      const card = document.createElement('span');
      card.className = 'photo-pin-card';

      const stepEl = document.createElement('span');
      stepEl.className = 'photo-pin-step mono-num';
      stepEl.textContent = stageData.step;

      const labelEl = document.createElement('span');
      labelEl.className = 'photo-pin-label';
      labelEl.textContent = stageData.shortLabel;

      card.append(stepEl, labelEl);
      pin.append(dot, card);

      pin.addEventListener('click', () => {
        this.stopTour();
        this.selectStage(idx, {zoomCamera: true});
      });

      pinsLayer.appendChild(pin);
      this.pinButtons.push(pin);
    });

    stage.append(img, vignette, svg, pinsLayer);
    viewport.appendChild(stage);

    // Small cartography attribution badge (NASA Blue Marble Public Domain)
    const credit = document.createElement('div');
    credit.className = 'photo-map-credit mono-num';
    credit.textContent = 'Спутниковая съёмка NASA Blue Marble · 20°–78° в. д.';
    viewport.appendChild(credit);

    this.mapHost.appendChild(viewport);

    // Measure SVG forward path length and compute cumulative leg fractions
    if (this.activeRoutePath) {
      this.routeTotalLength = Math.max(this.activeRoutePath.getTotalLength(), 1);
      this.activeRoutePath.style.strokeDasharray = `${this.routeTotalLength}`;
      this.activeCasingPath!.style.strokeDasharray = `${this.routeTotalLength}`;

      // Approximate cumulative distances along legs 0, 1, 2
      const legLengths = COMBAT_ROUTE_LEGS.map((leg) => {
        let len = 0;
        for (let i = 1; i < leg.length; i++) {
          const a = this.project(leg[i - 1].lat, leg[i - 1].lng);
          const b = this.project(leg[i].lat, leg[i].lng);
          len += Math.hypot(b.xPx - a.xPx, b.yPx - a.yPx);
        }
        return len;
      });
      const sum = Math.max(
        legLengths.reduce((acc, v) => acc + v, 0),
        1
      );
      this.stagePathFractions = [
        0,
        legLengths[0] / sum,
        (legLengths[0] + legLengths[1]) / sum,
        1,
      ];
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
        this.selectStage(idx, {zoomCamera: true});
      });

      this.timelineHost?.appendChild(btn);
    });
  }

  private bindControls(): void {
    this.overviewBtn?.addEventListener('click', () => {
      this.stopTour();
      this.resetOverview();
    });

    this.prevBtn?.addEventListener('click', () => {
      this.stopTour();
      this.selectStage(
        (this.activeIndex - 1 + COMBAT_MAP_STAGES.length) % COMBAT_MAP_STAGES.length,
        {zoomCamera: true}
      );
    });

    this.nextBtn?.addEventListener('click', () => {
      this.stopTour();
      this.selectStage((this.activeIndex + 1) % COMBAT_MAP_STAGES.length, {
        zoomCamera: true,
      });
    });

    this.tourBtn?.addEventListener('click', () => {
      if (this.tourActive) {
        this.stopTour();
      } else {
        this.startTour();
      }
    });
  }

  private resetOverview(): void {
    this.zoomedIn = false;
    if (this.stageLayer) {
      this.stageLayer.style.transform = 'translate3d(0%, 0%, 0) scale(1)';
    }
    this.overviewBtn?.classList.add('is-active');
  }

  private focusCameraOnStage(stage: CombatMapStage): void {
    if (!this.stageLayer) return;
    this.zoomedIn = true;
    this.overviewBtn?.classList.remove('is-active');

    const pos = this.project(stage.lat, stage.lng);
    const scale = 1.55;
    // Clamp pan so the zoomed photo never reveals empty margins outside its frame
    const maxShift = ((scale - 1) / (2 * scale)) * 100;
    const rawTx = 50 - pos.xPct;
    const rawTy = 50 - pos.yPct;
    const tx = Math.max(-maxShift, Math.min(maxShift, rawTx));
    const ty = Math.max(-maxShift, Math.min(maxShift, rawTy));

    this.stageLayer.style.transform = `scale(${scale}) translate3d(${tx.toFixed(2)}%, ${ty.toFixed(2)}%, 0)`;
  }

  public selectStage(
    index: number,
    options: {zoomCamera?: boolean} = {zoomCamera: true}
  ): void {
    const safeIdx =
      ((index % COMBAT_MAP_STAGES.length) + COMBAT_MAP_STAGES.length) %
      COMBAT_MAP_STAGES.length;
    this.activeIndex = safeIdx;
    const stage = COMBAT_MAP_STAGES[safeIdx];

    // Update marker pin active & visited classes
    this.pinButtons.forEach((btn, idx) => {
      btn.classList.toggle('is-active', idx === safeIdx);
      btn.classList.toggle('is-visited', idx < safeIdx);
    });

    // Update timeline tab buttons
    this.timelineHost
      ?.querySelectorAll<HTMLButtonElement>('.map-step-btn')
      .forEach((btn, idx) => {
        btn.classList.toggle('is-active', idx === safeIdx);
        btn.setAttribute('aria-pressed', String(idx === safeIdx));
      });

    // Animate progressive combat route line
    if (this.activeRoutePath && this.activeCasingPath) {
      // On initial un-zoomed overview show the complete route clearly; when stepping through stages animate progressively
      const frac =
        !options.zoomCamera && !this.zoomedIn && safeIdx === 0
          ? 1
          : safeIdx >= 4
            ? 1
            : (this.stagePathFractions[safeIdx] ?? 0);
      const offset = this.routeTotalLength * (1 - frac);
      this.activeRoutePath.style.strokeDashoffset = `${offset.toFixed(1)}`;
      this.activeCasingPath.style.strokeDashoffset = `${offset.toFixed(1)}`;
    }

    // Highlight return arc when Stage 05 is active
    if (this.returnRoutePath) {
      this.returnRoutePath.setAttribute('opacity', safeIdx === 4 ? '0.96' : '0.36');
    }

    // Move pulsing coordinate ring
    const pos = this.project(stage.lat, stage.lng);
    if (this.pulseRing && this.pulseDot) {
      this.pulseRing.setAttribute('cx', pos.xPx.toFixed(1));
      this.pulseRing.setAttribute('cy', pos.yPx.toFixed(1));
      this.pulseDot.setAttribute('cx', pos.xPx.toFixed(1));
      this.pulseDot.setAttribute('cy', pos.yPx.toFixed(1));
    }

    if (options.zoomCamera) {
      this.focusCameraOnStage(stage);
    } else {
      this.resetOverview();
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
    const roleLabel = document.createElement('span');
    roleLabel.className = 'map-stat-label';
    roleLabel.textContent = 'Задача этапа';
    const roleVal = document.createElement('span');
    roleVal.className = 'map-stat-val';
    roleVal.textContent = stage.shortRole;
    statRole.append(roleLabel, roleVal);

    const statDist = document.createElement('div');
    statDist.className = 'map-stat-row';
    const distLabel = document.createElement('span');
    distLabel.className = 'map-stat-label';
    distLabel.textContent = 'Рубеж / ориентир';
    const distVal = document.createElement('span');
    distVal.className = 'map-stat-val mono-num';
    distVal.textContent = stage.elevationOrDist;
    statDist.append(distLabel, distVal);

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
    this.selectStage(0, {zoomCamera: true});
    this.tourTimer = window.setInterval(() => {
      const next = this.activeIndex + 1;
      if (next >= COMBAT_MAP_STAGES.length) {
        this.stopTour();
        this.resetOverview();
        return;
      }
      this.selectStage(next, {zoomCamera: true});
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
