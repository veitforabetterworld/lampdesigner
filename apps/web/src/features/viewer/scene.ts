import {
  ACESFilmicToneMapping,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { bounds, buildLampTriangles, estimateTriangles, type LampParams } from "@lampdesigner/lamp";

/**
 * Die 3D-Ansicht ohne React: three.js-Szene mit der Lampe aus @lampdesigner/lamp (dieselben Dreiecke wie das STL, nur
 * ohne Mindest-Wandstärke), warmes Licht innen, Boden, OrbitControls. LampViewer.tsx kapselt sie in React.
 */

/** Ab so vielen Dreiecken zeigt die Vorschau nur die Außenhülle (wie die alte Vorschau). */
const FULL_MESH_LIMIT = 600_000;
/** Darüber wird gar nicht gerendert (der Editor warnt). */
export const VIEWER_LIMIT = 2_000_000;

/** Vorschaubilder: immer gleiche Größe (4:3), gleiche Blickrichtung, Lampe füllt das Bild gleich weit aus. */
export const PREVIEW_WIDTH = 800;
export const PREVIEW_HEIGHT = 600;
/** Blickrichtung der Vorschau (von schräg oben vorne), dieselbe wie beim ersten Öffnen der 3D-Ansicht. */
const VIEW_DIRECTION = new Vector3(0.9, 0.45, 1.1).normalize();
/** Anteil des Bildwinkels, den die Hüllkugel der Lampe in der Vorschau einnimmt (Rest ist Rand). */
const PREVIEW_FILL = 1;

export type LampSceneOptions = { autoRotate?: boolean };

export class LampScene {
  readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(38, 1, 0.5, 20000);
  private readonly controls: OrbitControls;
  private readonly material = new MeshStandardMaterial({
    color: 0xeeeeee, // theme-color-ignore: Grundmaterial, wird durch die Lampenfarbe ersetzt
    roughness: 0.62,
    metalness: 0.04,
    side: DoubleSide,
    flatShading: true,
  });
  private readonly glow = new PointLight(0xffc27a, 1, 0, 2); // theme-color-ignore: Glühlampenlicht, unabhängig vom Theme
  private readonly floor: Mesh;
  /** Weicher Kontaktschatten unter der Lampe, nur im Vorschaubild (statt des Bodens, der Grund bleibt durchsichtig). */
  private readonly shadow: Mesh;
  private readonly center = new Vector3();
  private radius = 1;
  private mesh: Mesh | null = null;
  private frame = 0;
  private fitted = false;
  private fittedSize = 0;
  private disposed = false;
  /** Dreiecke der zuletzt gebauten Lampe; 0 = zu groß oder leer. */
  triangles = 0;

  constructor(
    private readonly host: HTMLElement,
    options: LampSceneOptions = {},
  ) {
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.domElement.className = "block size-full touch-none outline-none";
    host.appendChild(this.renderer.domElement);

    this.scene.add(new HemisphereLight(0xfff1e0, 0x2a1d14, 1.4));
    const key = new DirectionalLight(0xffffff, 2.2);
    key.position.set(-1.2, 1.6, 1.4);
    this.scene.add(key);
    const rim = new DirectionalLight(0xffd9a8, 1.1);
    rim.position.set(1.5, 0.8, -1.6);
    this.scene.add(rim);
    this.scene.add(this.glow);

    this.floor = new Mesh(
      new CircleGeometry(1, 96),
      new MeshStandardMaterial({ roughness: 0.95, metalness: 0, transparent: true, opacity: 0.55 }),
    );
    this.refreshTheme();
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.y = -0.2;
    this.scene.add(this.floor);

    this.shadow = new Mesh(
      new CircleGeometry(1, 64),
      new MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, toneMapped: false }),
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.visible = false;
    this.scene.add(this.shadow);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.autoRotate = options.autoRotate ?? false;
    this.controls.autoRotateSpeed = 0.9;
    this.controls.maxPolarAngle = Math.PI * 0.62;

    this.resize();
    const loop = () => {
      if (this.disposed) return;
      this.frame = requestAnimationFrame(loop);
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    };
    loop();
  }

  /** Theme-abhängige Farben (Token --stage-floor aus brand.css) neu lesen, z. B. nach einem Wechsel hell/dunkel. */
  refreshTheme(): void {
    const floor = getComputedStyle(this.host).getPropertyValue("--stage-floor").trim();
    if (floor) (this.floor.material as MeshStandardMaterial).color.setStyle(floor, SRGBColorSpace);
  }

  setAutoRotate(on: boolean): void {
    this.controls.autoRotate = on;
  }

  setWireframe(on: boolean): void {
    this.material.wireframe = on;
  }

  resize(): void {
    const width = Math.max(1, this.host.clientWidth);
    const height = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** Baut die Lampe neu; `refit` richtet die Kamera neu aus (beim ersten Mal immer). */
  setLamp(params: LampParams, refit = false): { triangles: number; tooComplex: boolean } {
    const estimate = estimateTriangles(params);
    if (estimate > VIEWER_LIMIT * 1.2) {
      this.clearMesh();
      this.triangles = 0;
      return { triangles: 0, tooComplex: true };
    }
    let buffer;
    try {
      buffer = buildLampTriangles(params, { inner: estimate <= FULL_MESH_LIMIT }, VIEWER_LIMIT);
    } catch {
      this.clearMesh();
      this.triangles = 0;
      return { triangles: 0, tooComplex: true };
    }
    const source = buffer.positions();
    // Lampe: z nach oben; three.js: y nach oben (wie die alte Vorschau: x, z, -y).
    const positions = new Float32Array(source.length);
    for (let i = 0; i < source.length; i += 3) {
      positions[i] = source[i];
      positions[i + 1] = source[i + 2];
      positions[i + 2] = -source[i + 1];
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    this.clearMesh();
    this.mesh = new Mesh(geometry, this.material);
    this.scene.add(this.mesh);
    this.material.color.set(params.color);
    this.glow.color.set(new Color(params.color).lerp(new Color(0xffc27a), 0.6)); // theme-color-ignore: Glühlampenlicht

    const { min, max } = bounds(positions);
    const center = new Vector3((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
    const size = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2], 1);
    this.glow.position.set(center.x, min[1] + (max[1] - min[1]) * 0.35, center.z);
    this.glow.intensity = size * size * 0.9;
    const radius = Math.max(max[0] - min[0], max[2] - min[2]) / 2;
    this.floor.scale.setScalar(Math.max(radius * 1.8, size * 0.6));
    this.floor.position.set(center.x, min[1] - 0.2, center.z);
    this.shadow.scale.setScalar(Math.max(radius * 1.5, size * 0.3));
    this.shadow.position.set(center.x, min[1] - 0.1, center.z);
    this.center.copy(center);
    this.radius = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2 || 1;
    // Neu ausrichten beim ersten Mal und wenn die Lampe deutlich gewachsen oder geschrumpft ist.
    if (refit || !this.fitted || size > this.fittedSize * 1.35 || size < this.fittedSize / 1.8) {
      this.fitted = true;
      this.fittedSize = size;
      this.controls.target.copy(center);
      const distance = (size / 2 / Math.tan((this.camera.fov * Math.PI) / 360)) * 1.9;
      this.camera.position.copy(center).addScaledVector(VIEW_DIRECTION, distance);
      this.camera.near = Math.max(0.1, distance / 200);
      this.camera.far = distance * 50;
      this.camera.updateProjectionMatrix();
      this.controls.minDistance = size * 0.3;
      this.controls.maxDistance = size * 8;
      this.controls.update();
    }
    this.triangles = buffer.count;
    return { triangles: buffer.count, tooComplex: false };
  }

  private clearMesh(): void {
    if (!this.mesh) return;
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh = null;
  }

  /**
   * Vorschaubild in Einheitsansicht: PREVIEW_WIDTH × PREVIEW_HEIGHT, durchsichtiger Grund mit weichem Schatten, feste
   * Blickrichtung, Lampe nach ihrer Hüllkugel eingepasst (unabhängig davon, wie der Nutzer die Ansicht gedreht hat). WebP
   * mit Alphakanal; Browser ohne WebP-Encoder (Safari) liefern PNG. Die Ansicht des Nutzers bleibt danach unverändert.
   */
  async capturePreview(): Promise<Blob> {
    const canvas = this.renderer.domElement;
    const ratio = this.renderer.getPixelRatio();
    const saved = { position: this.camera.position.clone(), near: this.camera.near, far: this.camera.far };
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(PREVIEW_WIDTH, PREVIEW_HEIGHT, false);
    this.camera.aspect = PREVIEW_WIDTH / PREVIEW_HEIGHT;
    const vertical = (this.camera.fov * Math.PI) / 180;
    const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * this.camera.aspect);
    const distance = this.radius / Math.sin((Math.min(vertical, horizontal) * PREVIEW_FILL) / 2);
    this.camera.position.copy(this.center).addScaledVector(VIEW_DIRECTION, distance);
    this.camera.near = Math.max(0.1, distance / 200);
    this.camera.far = distance * 50;
    this.camera.lookAt(this.center);
    this.camera.updateProjectionMatrix();
    this.floor.visible = false;
    this.shadow.visible = true;
    this.renderer.render(this.scene, this.camera);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.9));
    this.shadow.visible = false;
    this.floor.visible = true;
    this.camera.position.copy(saved.position);
    this.camera.near = saved.near;
    this.camera.far = saved.far;
    this.camera.lookAt(this.controls.target);
    this.renderer.setPixelRatio(ratio);
    this.resize();
    if (!blob) throw new Error("canvas.toBlob failed");
    return blob;
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.controls.dispose();
    this.clearMesh();
    this.material.dispose();
    this.floor.geometry.dispose();
    (this.floor.material as MeshStandardMaterial).dispose();
    this.shadow.geometry.dispose();
    const shadow = this.shadow.material as MeshBasicMaterial;
    shadow.map?.dispose();
    shadow.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

/** Radialer Verlauf von halbdurchsichtigem Schwarz zu durchsichtig: Kontaktschatten, der auf hellem und dunklem Grund wirkt. */
function shadowTexture(): CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (context) {
    const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    // theme-color-ignore: Schatten ist Abdunklung, auf hellem und dunklem Grund gleich
    gradient.addColorStop(0, "rgba(0, 0, 0, 0.42)");
    gradient.addColorStop(0.55, "rgba(0, 0, 0, 0.18)"); // theme-color-ignore: Schatten
    gradient.addColorStop(1, "rgba(0, 0, 0, 0)"); // theme-color-ignore: Schatten
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
