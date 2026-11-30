import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

function detectSoftwareWebGL(): boolean {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param) || '');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

/**
 * Interactive HD 3D School Emblem (`gerb.png`) mounted in the top-left header corner.
 * Renders a metallic-rimmed circular 3D medallion with RoomEnvironment clearcoat sheen,
 * cursor-tracked 3D tilt, and smooth native WebGL enlargement on hover.
 */
export class TopLeftEmblem3D {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly emblemGroup = new THREE.Group();
  private readonly isSoftwareGl = detectSoftwareWebGL();
  private readonly disposables: Array<{dispose: () => void}> = [];

  private envTarget: THREE.WebGLRenderTarget | null = null;
  private frontMat!: THREE.MeshPhysicalMaterial;
  private backMat!: THREE.MeshPhysicalMaterial;
  private currentTexture: THREE.Texture | null = null;

  private pointerHoverX = 0;
  private pointerHoverY = 0;
  private isHovered = false;
  private reducedMotion = false;
  private disposed = false;
  private rafId: number | null = null;
  private timerId: number | null = null;
  private lastTime = performance.now();
  private elapsed = 0;

  private readonly boundPointerMove: (e: PointerEvent) => void;
  private readonly boundPointerLeave: () => void;
  private readonly boundContextLost: (e: Event) => void;
  private readonly boundContextRestored: () => void;

  constructor(container: HTMLElement, initialCrestUrl: string) {
    this.container = container;

    const width = 116;
    const height = 104;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(Math.max(window.devicePixelRatio || 2, 2), 3)
    );
    this.renderer.setSize(width, height, false);
    this.renderer.domElement.className = 'brand-crest-canvas';
    this.container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 30);
    this.camera.position.set(0, 0, 4.1);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTarget = pmrem.fromScene(new RoomEnvironment(), 0.05);
    this.scene.environment = this.envTarget.texture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xfff5e4, 0x1a2230, 1.35);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1d6, 1.5);
    key.position.set(2.2, 2.8, 5.0);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0xd98a2b, 1.05);
    rim.position.set(-2.4, -0.8, -2.0);
    this.scene.add(rim);

    this.buildMedallion();
    this.emblemGroup.scale.setScalar(0.68);
    this.scene.add(this.emblemGroup);

    this.setCrestTexture(initialCrestUrl);

    const hoverTarget = container.closest('.brand-link') ?? container;
    this.boundPointerMove = (e: PointerEvent) => {
      const rect = hoverTarget.getBoundingClientRect();
      this.isHovered = true;
      this.pointerHoverX = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      this.pointerHoverY = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1;
    };
    this.boundPointerLeave = () => {
      this.isHovered = false;
      this.pointerHoverX = 0;
      this.pointerHoverY = 0;
    };
    this.boundContextLost = (e: Event) => {
      e.preventDefault();
      this.stopLoop();
    };
    this.boundContextRestored = () => {
      if (!this.disposed) {
        this.lastTime = performance.now();
        this.startLoop();
      }
    };

    hoverTarget.addEventListener('pointermove', this.boundPointerMove as EventListener, {
      passive: true,
    });
    hoverTarget.addEventListener('pointerleave', this.boundPointerLeave);
    this.renderer.domElement.addEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.boundContextRestored
    );

    this.startLoop();
  }

  private track<T extends {dispose: () => void}>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private buildMedallion(): void {
    // Composite 4-part metallic medallion: bronze body cylinder, beveled gold rim torus,
    // front crest plate, and rear embossed backing.
    const bodyGeo = this.track(new THREE.CylinderGeometry(0.92, 0.92, 0.11, 48));
    bodyGeo.rotateX(Math.PI / 2);
    const bodyMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x8f5b1e,
        metalness: 0.88,
        roughness: 0.26,
      })
    );
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    this.emblemGroup.add(bodyMesh);

    const rimGeo = this.track(new THREE.TorusGeometry(0.925, 0.042, 16, 48));
    const rimMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xe3a243,
        metalness: 0.92,
        roughness: 0.18,
        clearcoat: 0.8,
      })
    );
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.position.z = 0.042;
    this.emblemGroup.add(rimMesh);

    const faceGeo = this.track(new THREE.CircleGeometry(0.9, 48));
    this.frontMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        transparent: true,
        alphaTest: 0.05,
        roughness: 0.22,
        metalness: 0.08,
        clearcoat: 0.85,
        clearcoatRoughness: 0.16,
      })
    );
    const frontMesh = new THREE.Mesh(faceGeo, this.frontMat);
    frontMesh.position.z = 0.062;
    this.emblemGroup.add(frontMesh);

    this.backMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        transparent: true,
        alphaTest: 0.05,
        roughness: 0.26,
        metalness: 0.12,
        clearcoat: 0.65,
      })
    );
    const backMesh = new THREE.Mesh(faceGeo, this.backMat);
    backMesh.rotation.y = Math.PI;
    backMesh.position.z = -0.062;
    this.emblemGroup.add(backMesh);
  }

  public setCrestTexture(url: string): void {
    const loader = new THREE.TextureLoader();
    loader.load(url, (tex) => {
      if (this.disposed) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      this.currentTexture?.dispose();
      this.currentTexture = tex;
      this.frontMat.map = tex;
      this.frontMat.needsUpdate = true;
      this.backMat.map = tex;
      this.backMat.needsUpdate = true;
    });
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  private scheduleAfterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          this.timerId = window.setTimeout(poll, 10);
        } else {
          if (sync) gl.deleteSync(sync);
          this.timerId = window.setTimeout(cb, 85);
        }
      };
      this.timerId = window.setTimeout(poll, 10);
    } else {
      this.timerId = window.setTimeout(cb, 90);
    }
  }

  private startLoop(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.loop(performance.now());
    } else {
      this.rafId = requestAnimationFrame(this.loop);
    }
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  private loop = (now: number): void => {
    if (this.disposed) return;

    const dt = Math.min(Math.max((now - this.lastTime) / 1000, 0.001), 0.12);
    this.lastTime = now;
    if (!this.reducedMotion) {
      this.elapsed += dt;
    }

    const damp = this.reducedMotion ? 1 : 1 - Math.exp(-7.5 * dt);

    const targetScale = this.isHovered ? 0.9 : 0.68;
    const nextScale = THREE.MathUtils.lerp(this.emblemGroup.scale.x, targetScale, damp);
    this.emblemGroup.scale.setScalar(nextScale);

    const idleYaw = this.reducedMotion ? 0 : Math.sin(this.elapsed * 0.95) * 0.22;
    const idlePitch = this.reducedMotion ? 0 : Math.cos(this.elapsed * 0.72) * 0.08;

    const targetRotY = this.isHovered ? this.pointerHoverX * 0.48 : idleYaw;
    const targetRotX = this.isHovered ? this.pointerHoverY * 0.34 : idlePitch;

    this.emblemGroup.rotation.y = THREE.MathUtils.lerp(
      this.emblemGroup.rotation.y,
      targetRotY,
      damp
    );
    this.emblemGroup.rotation.x = THREE.MathUtils.lerp(
      this.emblemGroup.rotation.x,
      targetRotX,
      damp
    );

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.scheduleAfterDraw(() => {
        if (!this.disposed) this.loop(performance.now());
      });
    } else {
      this.rafId = requestAnimationFrame(this.loop);
    }
  };

  public dispose(): void {
    this.disposed = true;
    this.stopLoop();
    const hoverTarget = this.container.closest('.brand-link') ?? this.container;
    hoverTarget.removeEventListener('pointermove', this.boundPointerMove as EventListener);
    hoverTarget.removeEventListener('pointerleave', this.boundPointerLeave);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.boundContextRestored
    );
    this.currentTexture?.dispose();
    this.envTarget?.dispose();
    for (const d of this.disposables) d.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
