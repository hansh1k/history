import {importLibrary, setOptions} from '@googlemaps/js-api-loader';

import {
  COMBAT_MAP_STAGES,
  COMBAT_ROUTE_LEGS,
  RETURN_ROUTE_COORDS,
  type CombatMapStage,
  type GeoCoord,
} from '../data/heroData.ts';

let mapsApiConfigured = false;

/**
 * Interactive 2D Google Map showing Ivan Alkhovik's historical combat path (1979–1981):
 * Наровля -> Печи (Борисов) -> Термез / р. Амударья -> Хайратон–Саланг–Кабул -> Наровля.
 * Uses @googlemaps/js-api-loader (setOptions + importLibrary), AdvancedMarkerElement,
 * and geodesic Polylines with directional arrows.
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
  private hasInteracted = false;
  private tourActive = false;
  private tourTimer: number | null = null;
  private mapInitPromise: Promise<void> | null = null;
  private observer: IntersectionObserver | null = null;

  private map: google.maps.Map | null = null;
  private routeBounds: google.maps.LatLngBounds | null = null;
  private ghostPolyline: google.maps.Polyline | null = null;
  private activeCasingPolyline: google.maps.Polyline | null = null;
  private activePolyline: google.maps.Polyline | null = null;
  private returnPolyline: google.maps.Polyline | null = null;
  private markers: google.maps.marker.AdvancedMarkerElement[] = [];
  private pinElements: HTMLButtonElement[] = [];
  private symbolPathForwardArrow: google.maps.SymbolPath | null = null;

  constructor() {
    this.mapHost = document.getElementById('combat-map-canvas');
    this.timelineHost = document.getElementById('combat-map-timeline');
    this.dossierHost = document.getElementById('combat-map-dossier');
    this.overviewBtn = document.getElementById('btn-map-overview') as HTMLButtonElement | null;
    this.prevBtn = document.getElementById('btn-map-prev') as HTMLButtonElement | null;
    this.nextBtn = document.getElementById('btn-map-next') as HTMLButtonElement | null;
    this.tourBtn = document.getElementById('btn-map-tour') as HTMLButtonElement | null;

    this.buildTimelineControls();
    this.bindControls();
    this.renderLoadingState('Загрузка интерактивной карты маршрута…');
    this.selectStage(0, {focusCamera: false});
    this.setupDeferredInit();
  }

  private setupDeferredInit(): void {
    if (!this.mapHost) return;
    if (typeof IntersectionObserver === 'undefined') {
      void this.ensureMapInitialized();
      return;
    }

    this.observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          this.observer?.disconnect();
          this.observer = null;
          void this.ensureMapInitialized();
        }
      },
      {rootMargin: '700px 0px'}
    );
    this.observer.observe(this.mapHost);
  }

  private renderLoadingState(message: string): void {
    if (!this.mapHost || this.map) return;
    this.mapHost.textContent = '';
    const box = document.createElement('div');
    box.className = 'combat-map-status';
    box.textContent = message;
    this.mapHost.appendChild(box);
  }

  private ensureMapInitialized(): Promise<void> {
    if (this.mapInitPromise) return this.mapInitPromise;
    this.mapInitPromise = this.initGoogleMap();
    return this.mapInitPromise;
  }

  private async initGoogleMap(): Promise<void> {
    if (!this.mapHost) return;

    const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim();
    if (!apiKey) {
      this.renderLoadingState(
        'Карта маршрута временно недоступна: не задан ключ Google Maps API (VITE_GOOGLE_MAPS_API_KEY).'
      );
      return;
    }

    try {
      if (!mapsApiConfigured) {
        setOptions({
          key: apiKey,
          v: 'weekly',
          language: 'ru',
          region: 'BY',
        });
        mapsApiConfigured = true;
      }

      const [mapsLib, markerLib, coreLib] = await Promise.all([
        importLibrary('maps') as Promise<google.maps.MapsLibrary>,
        importLibrary('marker') as Promise<google.maps.MarkerLibrary>,
        importLibrary('core') as Promise<google.maps.CoreLibrary>,
      ]);

      const {Map: GoogleMap, Polyline} = mapsLib;
      const {AdvancedMarkerElement} = markerLib;
      const {LatLngBounds, SymbolPath} = coreLib;
      this.symbolPathForwardArrow = SymbolPath.FORWARD_CLOSED_ARROW;

      // Clear loading placeholder before mounting map
      this.mapHost.textContent = '';

      this.map = new GoogleMap(this.mapHost, {
        center: {lat: 45.2, lng: 48.5},
        zoom: 4,
        minZoom: 3,
        maxZoom: 15,
        mapId: 'DEMO_MAP_ID',
        mapTypeId: 'roadmap',
        mapTypeControl: true,
        mapTypeControlOptions: {
          mapTypeIds: ['roadmap', 'terrain', 'hybrid'],
        },
        streetViewControl: false,
        fullscreenControl: true,
        zoomControl: true,
        gestureHandling: 'cooperative',
        internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
      });

      // Compute bounds covering all historical route coordinates
      const bounds = new LatLngBounds();
      for (const stage of COMBAT_MAP_STAGES) {
        bounds.extend({lat: stage.lat, lng: stage.lng});
      }
      for (const leg of COMBAT_ROUTE_LEGS) {
        for (const pt of leg) {
          bounds.extend(pt);
        }
      }
      this.routeBounds = bounds;

      // 1. Full outbound preview route (subtle dashed line across all stages)
      const fullForwardPath = this.collectForwardPath(COMBAT_ROUTE_LEGS.length);
      this.ghostPolyline = new Polyline({
        map: this.map,
        path: fullForwardPath,
        geodesic: true,
        strokeColor: '#1f2937',
        strokeOpacity: 0,
        strokeWeight: 3,
        zIndex: 1,
        icons: [
          {
            icon: {
              path: 'M 0,-1 0,1',
              strokeOpacity: 0.45,
              strokeColor: '#334155',
              scale: 3,
            },
            offset: '0',
            repeat: '14px',
          },
        ],
      });

      // 2. Active outbound route dark casing for sharp readability over any map type
      this.activeCasingPolyline = new Polyline({
        map: this.map,
        path: [],
        geodesic: true,
        strokeColor: '#11151d',
        strokeOpacity: 0.82,
        strokeWeight: 7,
        zIndex: 3,
      });

      // 3. Active progressive combat route (guards crimson with bronze-gold directional arrows)
      this.activePolyline = new Polyline({
        map: this.map,
        path: [],
        geodesic: true,
        strokeColor: '#c93b2b',
        strokeOpacity: 0.96,
        strokeWeight: 4,
        zIndex: 4,
        icons: [
          {
            icon: {
              path: this.symbolPathForwardArrow,
              scale: 3.4,
              strokeColor: '#11151d',
              strokeWeight: 1.2,
              fillColor: '#f2a43b',
              fillOpacity: 1,
            },
            offset: '18%',
            repeat: '110px',
          },
        ],
      });

      // 4. Return arc back to Narovlya (bronze-gold dashed route)
      this.returnPolyline = new Polyline({
        map: this.map,
        path: RETURN_ROUTE_COORDS,
        geodesic: true,
        strokeColor: '#b4690e',
        strokeOpacity: 0,
        strokeWeight: 3,
        zIndex: 2,
        icons: [
          {
            icon: {
              path: 'M 0,-1 0,1',
              strokeOpacity: 0.42,
              strokeColor: '#b4690e',
              scale: 3.2,
            },
            offset: '0',
            repeat: '16px',
          },
        ],
      });

      // 5. Interactive custom numbered AdvancedMarkerElement pins for all 5 stages
      this.markers = [];
      this.pinElements = [];
      COMBAT_MAP_STAGES.forEach((stage, index) => {
        const pinEl = this.createPinElement(stage);
        const marker = new AdvancedMarkerElement({
          map: this.map,
          position: {lat: stage.lat, lng: stage.lng},
          title: `Этап ${stage.step}: ${stage.location}`,
          zIndex: 20 + index,
        });
        marker.append(pinEl);

        // Plain 'click' listener for reliable compatibility on v='weekly'
        marker.addListener('click', () => {
          this.stopTour();
          this.selectStage(index, {focusCamera: true});
        });

        pinEl.addEventListener('keydown', (e: KeyboardEvent) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            this.stopTour();
            this.selectStage(index, {focusCamera: true});
          }
        });

        this.markers.push(marker);
        this.pinElements.push(pinEl);
      });

      // Sync visual route/marker highlight with current activeIndex
      this.updateMapVisuals(this.activeIndex, {
        focusCamera: this.hasInteracted,
        fitAll: !this.hasInteracted,
      });
    } catch (error) {
      console.error('Failed to initialize Google Map:', error);
      this.renderLoadingState(
        'Не удалось загрузить интерактивную карту. Проверьте подключение к сети или квоту Google Maps.'
      );
    }
  }

  private createPinElement(stage: CombatMapStage): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'gmap-stage-pin';
    btn.setAttribute('aria-label', `Этап ${stage.step}: ${stage.location}`);

    const badge = document.createElement('span');
    badge.className = 'gmap-pin-step mono-num';
    badge.textContent = stage.step;

    const label = document.createElement('span');
    label.className = 'gmap-pin-label';
    label.textContent = stage.shortLabel;

    btn.append(badge, label);
    return btn;
  }

  private collectForwardPath(legsCount: number): GeoCoord[] {
    const pts: GeoCoord[] = [];
    const clamped = Math.max(0, Math.min(legsCount, COMBAT_ROUTE_LEGS.length));
    for (let i = 0; i < clamped; i++) {
      const leg = COMBAT_ROUTE_LEGS[i];
      for (let j = 0; j < leg.length; j++) {
        // Avoid duplicating junction vertex between consecutive legs
        if (i > 0 && j === 0) continue;
        pts.push(leg[j]);
      }
    }
    return pts;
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
        this.selectStage(idx, {focusCamera: true});
      });

      this.timelineHost?.appendChild(btn);
    });
  }

  private bindControls(): void {
    this.overviewBtn?.addEventListener('click', () => {
      this.stopTour();
      void this.ensureMapInitialized().then(() => {
        this.fitFullRoute();
      });
    });

    this.prevBtn?.addEventListener('click', () => {
      this.stopTour();
      this.selectStage(
        (this.activeIndex - 1 + COMBAT_MAP_STAGES.length) % COMBAT_MAP_STAGES.length,
        {focusCamera: true}
      );
    });

    this.nextBtn?.addEventListener('click', () => {
      this.stopTour();
      this.selectStage((this.activeIndex + 1) % COMBAT_MAP_STAGES.length, {
        focusCamera: true,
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

  private fitFullRoute(): void {
    if (!this.map || !this.routeBounds) return;
    this.map.fitBounds(this.routeBounds, {
      top: 56,
      right: 56,
      bottom: 56,
      left: 56,
    });
  }

  public selectStage(
    index: number,
    options: {focusCamera?: boolean} = {focusCamera: true}
  ): void {
    const safeIdx =
      ((index % COMBAT_MAP_STAGES.length) + COMBAT_MAP_STAGES.length) %
      COMBAT_MAP_STAGES.length;
    this.activeIndex = safeIdx;
    if (options.focusCamera) {
      this.hasInteracted = true;
    }

    const stage = COMBAT_MAP_STAGES[safeIdx];

    // Update timeline tab buttons
    this.timelineHost
      ?.querySelectorAll<HTMLButtonElement>('.map-step-btn')
      .forEach((btn, idx) => {
        btn.classList.toggle('is-active', idx === safeIdx);
        btn.setAttribute('aria-pressed', String(idx === safeIdx));
      });

    this.renderDossier(stage);

    if (this.map) {
      this.updateMapVisuals(safeIdx, {
        focusCamera: Boolean(options.focusCamera),
        fitAll: false,
      });
    } else if (options.focusCamera) {
      void this.ensureMapInitialized();
    }
  }

  private updateMapVisuals(
    stageIdx: number,
    camera: {focusCamera: boolean; fitAll: boolean}
  ): void {
    if (!this.map) return;
    const stage = COMBAT_MAP_STAGES[stageIdx];

    // Update marker states and z-index layering
    this.pinElements.forEach((el, idx) => {
      el.classList.toggle('is-active', idx === stageIdx);
      el.classList.toggle('is-visited', idx < stageIdx);
      const marker = this.markers[idx];
      if (marker) {
        marker.zIndex = idx === stageIdx ? 120 : 20 + idx;
      }
    });

    // Update active forward route progression:
    // Stage 0 shows full overview line softly on initial load, or highlights start;
    // Stages 1..4 progressively draw legs 0..stageIdx (Stage 4 shows full forward + highlighted return).
    const activeLegs =
      !this.hasInteracted && stageIdx === 0
        ? COMBAT_ROUTE_LEGS.length
        : Math.min(stageIdx, COMBAT_ROUTE_LEGS.length);
    const activePath = this.collectForwardPath(activeLegs);
    this.activeCasingPolyline?.setPath(activePath);
    this.activePolyline?.setPath(activePath);

    // Highlight return arc when Stage 05 (Возвращение) is selected
    if (this.returnPolyline) {
      const isReturn = stageIdx === COMBAT_MAP_STAGES.length - 1;
      this.returnPolyline.setOptions({
        zIndex: isReturn ? 5 : 2,
        icons: [
          {
            icon: {
              path: 'M 0,-1 0,1',
              strokeOpacity: isReturn ? 0.96 : 0.36,
              strokeColor: isReturn ? '#d98a2b' : '#b4690e',
              scale: isReturn ? 3.8 : 2.8,
            },
            offset: '0',
            repeat: '15px',
          },
          ...(isReturn && this.symbolPathForwardArrow !== null
            ? [
                {
                  icon: {
                    path: this.symbolPathForwardArrow,
                    scale: 3.3,
                    strokeColor: '#11151d',
                    strokeWeight: 1.1,
                    fillColor: '#f2a43b',
                    fillOpacity: 1,
                  },
                  offset: '50%',
                  repeat: '130px',
                },
              ]
            : []),
        ],
      });
    }

    if (camera.fitAll) {
      this.fitFullRoute();
    } else if (camera.focusCamera) {
      this.map.panTo({lat: stage.lat, lng: stage.lng});
      this.map.setZoom(stage.zoom);
    }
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
    this.selectStage(0, {focusCamera: true});
    this.tourTimer = window.setInterval(() => {
      const next = this.activeIndex + 1;
      if (next >= COMBAT_MAP_STAGES.length) {
        this.stopTour();
        this.fitFullRoute();
        return;
      }
      this.selectStage(next, {focusCamera: true});
    }, 3600);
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
    this.observer?.disconnect();
    this.observer = null;
    this.ghostPolyline?.setMap(null);
    this.activeCasingPolyline?.setMap(null);
    this.activePolyline?.setMap(null);
    this.returnPolyline?.setMap(null);
    for (const marker of this.markers) {
      marker.map = null;
    }
    this.markers = [];
    this.pinElements = [];
    this.map = null;
  }
}
