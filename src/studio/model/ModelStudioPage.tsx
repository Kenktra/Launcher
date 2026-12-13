import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import {
  Box,
  Circle,
  Copy,
  Cylinder,
  Download,
  Focus,
  Grid3X3,
  Move3D,
  Rotate3D,
  Save,
  Scaling,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { StudioToolHeader } from '@/studio/StudioShell';
import { STUDIO_PROJECT_KEYS } from '@/studio/store';

type PrimitiveType = 'cube' | 'sphere' | 'cylinder' | 'plane' | 'torus';
type TransformMode = 'translate' | 'rotate' | 'scale';
type Vector3Tuple = [number, number, number];

interface SceneObjectInfo {
  id: string;
  name: string;
  type: PrimitiveType | 'model';
  position: Vector3Tuple;
  rotation: Vector3Tuple;
  scale: Vector3Tuple;
  color: string;
  metalness: number;
  roughness: number;
  visible: boolean;
  data?: string;
}

interface SavedProject {
  objects: SceneObjectInfo[];
  camera: { position: Vector3Tuple; target: Vector3Tuple };
}

interface ThreeContext {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  orbit: OrbitControls;
  transform: TransformControls;
  objectsRoot: THREE.Group;
  objects: Map<string, THREE.Object3D>;
  raycaster: THREE.Raycaster;
}

const PROJECT_KEY = STUDIO_PROJECT_KEYS.model[0];
const DEFAULT_COLOR = '#67e8f9';

function createPrimitiveMesh(type: PrimitiveType): THREE.Mesh {
  let geometry: THREE.BufferGeometry;
  switch (type) {
    case 'sphere':
      geometry = new THREE.SphereGeometry(0.75, 40, 24);
      break;
    case 'cylinder':
      geometry = new THREE.CylinderGeometry(0.65, 0.65, 1.4, 36);
      break;
    case 'plane':
      geometry = new THREE.PlaneGeometry(3, 3);
      break;
    case 'torus':
      geometry = new THREE.TorusGeometry(0.8, 0.28, 20, 48);
      break;
    default:
      geometry = new THREE.BoxGeometry(1.2, 1.2, 1.2);
  }
  const material = new THREE.MeshStandardMaterial({
    color: DEFAULT_COLOR,
    metalness: 0.18,
    roughness: 0.38,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (type === 'plane') {
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.02;
  } else {
    mesh.position.y = type === 'sphere' ? 0.9 : 0.7;
  }
  return mesh;
}

function toDegrees(value: number): number {
  return Math.round(THREE.MathUtils.radToDeg(value) * 10) / 10;
}

function describeObject(object: THREE.Object3D): SceneObjectInfo {
  const material = (object as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
  const type = (object.userData.type as PrimitiveType | 'model' | undefined) ?? 'model';
  return {
    id: String(object.userData.id ?? ''),
    name: object.name || 'Objet',
    type,
    position: [object.position.x, object.position.y, object.position.z],
    rotation: [toDegrees(object.rotation.x), toDegrees(object.rotation.y), toDegrees(object.rotation.z)],
    scale: [object.scale.x, object.scale.y, object.scale.z],
    color: material?.color ? `#${material.color.getHexString()}` : DEFAULT_COLOR,
    metalness: material?.metalness ?? 0,
    roughness: material?.roughness ?? 1,
    visible: object.visible,
  };
}

function disposeObject(object: THREE.Object3D) {
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    mesh.geometry?.dispose();
    const material = mesh.material;
    if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
    else material?.dispose();
  });
}

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

function fromBase64(value: string): ArrayBuffer {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes.buffer;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
}

export function ModelStudioPage() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const threeRef = useRef<ThreeContext | null>(null);
  const selectedRef = useRef<THREE.Object3D | null>(null);
  const [objects, setObjects] = useState<SceneObjectInfo[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<TransformMode>('translate');
  const [status, setStatus] = useState('Prêt. Clique sur un objet pour le transformer.');
  const selected = objects.find((object) => object.id === selectedId) ?? null;

  const syncObjects = () => {
    const context = threeRef.current;
    if (!context) return;
    setObjects([...context.objects.values()].map(describeObject));
  };

  const selectObject = (object: THREE.Object3D | null) => {
    const context = threeRef.current;
    if (!context) return;
    selectedRef.current = object;
    if (object) {
      context.transform.attach(object);
      setSelectedId(String(object.userData.id ?? ''));
    } else {
      context.transform.detach();
      setSelectedId(null);
    }
  };

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 2000);
    camera.position.set(5.5, 4.2, 6.5);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    stage.appendChild(renderer.domElement);

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.08;
    orbit.target.set(0, 0.8, 0);
    orbit.minDistance = 1.5;
    orbit.maxDistance = 60;

    const grid = new THREE.GridHelper(40, 40, 0x64748b, 0x263241);
    grid.position.y = 0;
    scene.add(grid);

    const hemisphere = new THREE.HemisphereLight(0xcffafe, 0x0f172a, 1.6);
    scene.add(hemisphere);
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
    keyLight.position.set(6, 10, 5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 40;
    keyLight.shadow.camera.left = -10;
    keyLight.shadow.camera.right = 10;
    keyLight.shadow.camera.top = 10;
    keyLight.shadow.camera.bottom = -10;
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x67e8f9, 0.7);
    rimLight.position.set(-6, 4, -5);
    scene.add(rimLight);

    const objectsRoot = new THREE.Group();
    scene.add(objectsRoot);

    const transform = new TransformControls(camera, renderer.domElement);
    transform.setSize(0.9);
    transform.setSpace('world');
    scene.add(transform.getHelper());
    transform.addEventListener('dragging-changed', (event) => {
      orbit.enabled = !(event as unknown as { value: boolean }).value;
    });
    transform.addEventListener('objectChange', () => {
      syncObjects();
    });

    const context: ThreeContext = {
      renderer,
      scene,
      camera,
      orbit,
      transform,
      objectsRoot,
      objects: new Map(),
      raycaster: new THREE.Raycaster(),
    };

    const resize = () => {
      const width = stage.clientWidth || 640;
      const height = stage.clientHeight || 480;
      renderer.setSize(width, height, false);
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(stage);

    const pointer = new THREE.Vector2();
    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      context.raycaster.setFromCamera(pointer, camera);
      const hits = context.raycaster.intersectObjects([...context.objects.values()], true);
      const hit = hits[0]?.object;
      if (!hit) return;
      let node: THREE.Object3D | null = hit;
      while (node && !node.userData.id) node = node.parent;
      if (node?.userData.id) selectObject(node);
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const loop = () => {
      orbit.update();
      renderer.render(scene, camera);
    };
    renderer.setAnimationLoop(loop);

    threeRef.current = context;

    const addObject = (object: THREE.Object3D) => {
      context.objectsRoot.add(object);
      context.objects.set(String(object.userData.id), object);
    };

    const restore = async () => {
      try {
        const raw = window.localStorage.getItem(PROJECT_KEY);
        if (raw) {
          const project = JSON.parse(raw) as SavedProject;
          for (const item of project.objects) {
            if (item.data) {
              try {
                const gltf = await new GLTFLoader().parseAsync(fromBase64(item.data), '');
                const object = gltf.scene;
                object.userData = { ...object.userData, id: crypto.randomUUID(), type: 'model' };
                object.name = item.name;
                object.position.fromArray(item.position);
                object.rotation.set(
                  THREE.MathUtils.degToRad(item.rotation[0]),
                  THREE.MathUtils.degToRad(item.rotation[1]),
                  THREE.MathUtils.degToRad(item.rotation[2]),
                );
                object.scale.fromArray(item.scale);
                object.visible = item.visible;
                object.traverse((child) => {
                  if ((child as THREE.Mesh).isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                  }
                });
                addObject(object);
                continue;
              } catch {
                continue;
              }
            }
            if (item.type === 'model') continue;
            const mesh = createPrimitiveMesh(item.type);
            mesh.userData = { id: crypto.randomUUID(), type: item.type };
            mesh.name = item.name;
            mesh.position.fromArray(item.position);
            mesh.rotation.set(
              THREE.MathUtils.degToRad(item.rotation[0]),
              THREE.MathUtils.degToRad(item.rotation[1]),
              THREE.MathUtils.degToRad(item.rotation[2]),
            );
            mesh.scale.fromArray(item.scale);
            mesh.visible = item.visible;
            const material = mesh.material as THREE.MeshStandardMaterial;
            material.color.set(item.color);
            material.metalness = item.metalness;
            material.roughness = item.roughness;
            addObject(mesh);
          }
          if (project.camera) {
            camera.position.fromArray(project.camera.position);
            orbit.target.fromArray(project.camera.target);
            orbit.update();
          }
        }
      } catch {
        // projet illisible : on repart sur la scène par défaut
      }

      if (context.objects.size === 0) {
        const mesh = createPrimitiveMesh('cube');
        mesh.userData = { id: crypto.randomUUID(), type: 'cube' };
        mesh.name = 'Cube de départ';
        addObject(mesh);
      }
      syncObjects();
      const first = context.objects.values().next().value as THREE.Object3D | undefined;
      if (first) selectObject(first);
    };
    void restore();

    return () => {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      transform.detach();
      transform.dispose();
      orbit.dispose();
      context.objects.forEach(disposeObject);
      renderer.dispose();
      if (renderer.domElement.parentElement === stage) stage.removeChild(renderer.domElement);
      threeRef.current = null;
      selectedRef.current = null;
    };
  }, []);

  useEffect(() => {
    threeRef.current?.transform.setMode(mode);
  }, [mode]);

  const addPrimitive = (type: PrimitiveType) => {
    const context = threeRef.current;
    if (!context) return;
    const id = crypto.randomUUID();
    const mesh = createPrimitiveMesh(type);
    mesh.userData = { id, type };
    const names: Record<PrimitiveType, string> = {
      cube: 'Cube',
      sphere: 'Sphère',
      cylinder: 'Cylindre',
      plane: 'Plan',
      torus: 'Tore',
    };
    mesh.name = names[type];
    context.objectsRoot.add(mesh);
    context.objects.set(id, mesh);
    selectObject(mesh);
    syncObjects();
    setStatus(`${mesh.name} ajouté.`);
  };

  const removeSelected = () => {
    const context = threeRef.current;
    const object = selectedRef.current;
    if (!context || !object) return;
    const id = String(object.userData.id ?? '');
    context.transform.detach();
    context.objectsRoot.remove(object);
    context.objects.delete(id);
    disposeObject(object);
    selectedRef.current = null;
    setSelectedId(null);
    syncObjects();
    setStatus('Objet supprimé.');
  };

  const duplicateSelected = () => {
    const context = threeRef.current;
    const object = selectedRef.current;
    if (!context || !object) return;
    const clone = object.clone(true);
    clone.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      const material = mesh.material;
      if (Array.isArray(material)) mesh.material = material.map((entry) => entry.clone());
      else if (material) mesh.material = material.clone();
    });
    const id = crypto.randomUUID();
    clone.userData = { ...clone.userData, id };
    clone.name = `${object.name} copie`;
    clone.position.x += 0.6;
    context.objectsRoot.add(clone);
    context.objects.set(id, clone);
    selectObject(clone);
    syncObjects();
    setStatus('Objet dupliqué.');
  };

  const updateTransform = (
    field: 'position' | 'rotation' | 'scale',
    axis: 0 | 1 | 2,
    value: number,
  ) => {
    const object = selectedRef.current;
    if (!object || !Number.isFinite(value)) return;
    const next = field === 'rotation' ? THREE.MathUtils.degToRad(value) : value;
    const vector = field === 'position' ? object.position : field === 'rotation' ? object.rotation : object.scale;
    vector[axis === 0 ? 'x' : axis === 1 ? 'y' : 'z'] = next;
    syncObjects();
  };

  const updateMaterial = (field: 'color' | 'metalness' | 'roughness', value: string | number) => {
    const object = selectedRef.current as THREE.Mesh | null;
    const material = object?.material as THREE.MeshStandardMaterial | undefined;
    if (!object || !material) return;
    if (field === 'color' && typeof value === 'string') material.color.set(value);
    if (field === 'metalness' && typeof value === 'number') material.metalness = value;
    if (field === 'roughness' && typeof value === 'number') material.roughness = value;
    syncObjects();
  };

  const updateName = (name: string) => {
    const object = selectedRef.current;
    if (!object) return;
    object.name = name;
    syncObjects();
  };

  const updateVisible = (visible: boolean) => {
    const object = selectedRef.current;
    if (!object) return;
    object.visible = visible;
    syncObjects();
  };

  const focusSelected = () => {
    const context = threeRef.current;
    const object = selectedRef.current;
    if (!context || !object) return;
    const box = new THREE.Box3().setFromObject(object);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3()).length();
    context.orbit.target.copy(center);
    const direction = context.camera.position.clone().sub(context.orbit.target).normalize();
    context.camera.position.copy(center).add(direction.multiplyScalar(Math.max(2.5, size * 1.8)));
    context.orbit.update();
  };

  const resetView = () => {
    const context = threeRef.current;
    if (!context) return;
    context.camera.position.set(5.5, 4.2, 6.5);
    context.orbit.target.set(0, 0.8, 0);
    context.orbit.update();
  };

  const saveProject = async () => {
    const context = threeRef.current;
    if (!context) return;
    const objects = [...context.objects.values()];
    const infos = objects.map(describeObject);
    const exporter = new GLTFExporter();
    for (const [index, object] of objects.entries()) {
      if (infos[index].type !== 'model') continue;
      try {
        const clone = object.clone(true);
        clone.position.set(0, 0, 0);
        clone.rotation.set(0, 0, 0);
        clone.scale.set(1, 1, 1);
        const result = await exporter.parseAsync(clone, { binary: true });
        if (result instanceof ArrayBuffer) infos[index].data = toBase64(result);
      } catch {
        // le modèle reste utilisable dans la scène, mais ne sera pas restauré
      }
    }
    const project: SavedProject = {
      objects: infos,
      camera: {
        position: context.camera.position.toArray() as Vector3Tuple,
        target: context.orbit.target.toArray() as Vector3Tuple,
      },
    };
    try {
      window.localStorage.setItem(PROJECT_KEY, JSON.stringify(project));
      setStatus('Projet enregistré sur cet appareil, modèles importés inclus.');
    } catch {
      setStatus('Espace insuffisant : réduis les modèles importés avant d’enregistrer.');
    }
  };

  const exportGlb = async () => {
    const context = threeRef.current;
    if (!context) return;
    try {
      const exporter = new GLTFExporter();
      const result = await exporter.parseAsync(context.objectsRoot, { binary: true });
      if (result instanceof ArrayBuffer) {
        downloadBlob(new Blob([result], { type: 'model/gltf-binary' }), 'atelier-3d.glb');
        setStatus('Modèle exporté en GLB.');
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Export impossible.');
    }
  };

  const importModel = async (file: File | undefined) => {
    const context = threeRef.current;
    if (!context || !file) return;
    const extension = file.name.split('.').pop()?.toLowerCase();
    const url = URL.createObjectURL(file);
    try {
      let object: THREE.Object3D | null = null;
      if (extension === 'glb' || extension === 'gltf') {
        const gltf = await new GLTFLoader().loadAsync(url);
        object = gltf.scene;
      } else if (extension === 'obj') {
        object = new OBJLoader().parse(await file.text());
      }
      if (!object) throw new Error('Format non pris en charge. Utilise .glb, .gltf ou .obj.');
      const id = crypto.randomUUID();
      object.userData = { ...object.userData, id, type: 'model' };
      object.name = file.name.replace(/\.[^.]+$/, '');
      object.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      context.objectsRoot.add(object);
      context.objects.set(id, object);
      selectObject(object);
      syncObjects();
      setStatus(`${file.name} importé.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Import impossible.');
    } finally {
      URL.revokeObjectURL(url);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="space-y-4" data-screen="studio-model">
      <StudioToolHeader
        appId="model"
        actions={
          <>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-xs text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
            >
              <Upload className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              Importer
            </button>
            <button
              type="button"
              onClick={() => void exportGlb()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-xs text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              Exporter GLB
            </button>
            <button
              type="button"
              onClick={saveProject}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90"
            >
              <Save className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              Enregistrer
            </button>
          </>
        }
      />
      <input
        ref={fileRef}
        type="file"
        accept=".glb,.gltf,.obj"
        className="hidden"
        onChange={(event) => void importModel(event.target.files?.[0])}
      />

      <div className="grid gap-3 xl:grid-cols-[210px_minmax(0,1fr)_240px]">
        <aside className="space-y-3">
          <section className="liquid-glass-panel rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <h2 className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">Ajouter</h2>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {[
                { type: 'cube' as const, label: 'Cube', icon: Box },
                { type: 'sphere' as const, label: 'Sphère', icon: Circle },
                { type: 'cylinder' as const, label: 'Cylindre', icon: Cylinder },
                { type: 'plane' as const, label: 'Plan', icon: Square },
                { type: 'torus' as const, label: 'Tore', icon: Sparkles },
              ].map((entry) => {
                const Icon = entry.icon;
                return (
                  <button
                    key={entry.type}
                    type="button"
                    onClick={() => addPrimitive(entry.type)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[11px] text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
                  >
                    <Icon className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                    {entry.label}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="liquid-glass-panel rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <h2 className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">Scène</h2>
            <div className="mt-2 max-h-64 space-y-0.5 overflow-y-auto">
              {objects.map((object) => (
                <button
                  key={object.id}
                  type="button"
                  onClick={() => {
                    const node = threeRef.current?.objects.get(object.id);
                    if (node) selectObject(node);
                  }}
                  className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[11px] transition-colors ${
                    selectedId === object.id
                      ? 'bg-white/[0.1] text-ink-primary'
                      : 'text-ink-secondary hover:bg-white/[0.05] hover:text-ink-primary'
                  }`}
                >
                  {object.type === 'model' ? (
                    <Sparkles className="h-3 w-3 shrink-0 text-accent" strokeWidth={1.8} aria-hidden="true" />
                  ) : (
                    <Box className="h-3 w-3 shrink-0 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />
                  )}
                  <span className="truncate">{object.name}</span>
                </button>
              ))}
            </div>
          </section>

          <button
            type="button"
            onClick={resetView}
            className="w-full rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[11px] text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
          >
            Recentrer la caméra
          </button>
        </aside>

        <section className="liquid-glass-panel order-first overflow-hidden rounded-xl border border-white/10 bg-black/30 xl:order-none">
          <div className="flex flex-wrap items-center gap-1.5 border-b border-white/10 px-2.5 py-2">
            {[
              { mode: 'translate' as const, label: 'Déplacer', icon: Move3D },
              { mode: 'rotate' as const, label: 'Tourner', icon: Rotate3D },
              { mode: 'scale' as const, label: 'Échelle', icon: Scaling },
            ].map((entry) => {
              const Icon = entry.icon;
              return (
                <button
                  key={entry.mode}
                  type="button"
                  onClick={() => setMode(entry.mode)}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] transition-colors ${
                    mode === entry.mode
                      ? 'bg-accent text-accent-contrast'
                      : 'text-ink-secondary hover:bg-white/[0.07] hover:text-ink-primary'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                  {entry.label}
                </button>
              );
            })}
            <span className="ml-auto inline-flex items-center gap-1 text-[10px] text-ink-muted">
              <Grid3X3 className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
              Clic pour sélectionner · glisser pour tourner
            </span>
          </div>
          <div ref={stageRef} className="h-[320px] w-full touch-none sm:h-[420px] xl:h-[520px] [&>canvas]:block [&>canvas]:h-full [&>canvas]:w-full" />
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-2.5 py-1.5 text-[10px] text-ink-muted">
            <span>{status}</span>
            <span>{objects.length} objet(s)</span>
          </div>
        </section>

        <aside className="space-y-3">
          <section className="liquid-glass-panel rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <h2 className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">Transformations</h2>
            {selected ? (
              <div className="mt-2 space-y-3">
                <label className="block">
                  <span className="text-[10px] text-ink-muted">Nom</span>
                  <input
                    value={selected.name}
                    onChange={(event) => updateName(event.target.value)}
                    className="mt-1 w-full rounded-md border border-white/10 bg-black/20 px-2 py-1.5 text-xs text-ink-primary outline-none focus:border-accent/60"
                  />
                </label>
                {(['position', 'rotation', 'scale'] as const).map((field) => (
                  <div key={field}>
                    <p className="text-[10px] uppercase tracking-wide text-ink-muted">
                      {field === 'position' ? 'Position' : field === 'rotation' ? 'Rotation (°)' : 'Échelle'}
                    </p>
                    <div className="mt-1 grid grid-cols-3 gap-1">
                      {([0, 1, 2] as const).map((axis) => {
                        const value = selected[field][axis];
                        return (
                          <input
                            key={axis}
                            type="number"
                            step={field === 'scale' ? 0.05 : 0.1}
                            value={Number(value.toFixed(3))}
                            onChange={(event) => updateTransform(field, axis, Number(event.target.value))}
                            aria-label={`${field}-${axis}`}
                            className="w-full rounded-md border border-white/10 bg-black/20 px-1.5 py-1 text-[11px] text-ink-primary outline-none focus:border-accent/60"
                          />
                        );
                      })}
                    </div>
                  </div>
                ))}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={focusSelected}
                    className="inline-flex items-center justify-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[11px] text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
                  >
                    <Focus className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                    Focus
                  </button>
                  <button
                    type="button"
                    onClick={duplicateSelected}
                    className="inline-flex items-center justify-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[11px] text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
                  >
                    <Copy className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                    Dupliquer
                  </button>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-[11px] text-ink-muted">Sélectionne un objet dans la scène ou la liste.</p>
            )}
          </section>

          {selected ? (
            <section className="liquid-glass-panel rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <h2 className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">Matériau</h2>
              <div className="mt-2 space-y-2">
                <label className="flex items-center justify-between gap-2 text-[11px] text-ink-secondary">
                  Couleur
                  <input
                    type="color"
                    value={selected.color}
                    onChange={(event) => updateMaterial('color', event.target.value)}
                    className="h-7 w-10 cursor-pointer rounded border border-white/15 bg-transparent"
                  />
                </label>
                <label className="block text-[11px] text-ink-secondary">
                  Métal <span className="text-ink-muted">{selected.metalness.toFixed(2)}</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={selected.metalness}
                    onChange={(event) => updateMaterial('metalness', Number(event.target.value))}
                    className="mt-1 w-full accent-[var(--accent-primary)]"
                  />
                </label>
                <label className="block text-[11px] text-ink-secondary">
                  Rugosité <span className="text-ink-muted">{selected.roughness.toFixed(2)}</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={selected.roughness}
                    onChange={(event) => updateMaterial('roughness', Number(event.target.value))}
                    className="mt-1 w-full accent-[var(--accent-primary)]"
                  />
                </label>
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => updateVisible(!selected.visible)}
                    className="rounded-md border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[11px] text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
                  >
                    {selected.visible ? 'Masquer' : 'Afficher'}
                  </button>
                  <button
                    type="button"
                    onClick={removeSelected}
                    className="inline-flex items-center justify-center gap-1 rounded-md border border-red-300/20 bg-red-400/10 px-2 py-1.5 text-[11px] text-red-200 hover:bg-red-400/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                    Supprimer
                  </button>
                </div>
              </div>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
