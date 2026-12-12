import * as THREE from 'three';
import { LOG_PREFIX } from './config.ts';
import { toHashKey } from './livesync.ts';

/** Skip computeVertexNormals above this triangle count (avoids WebGL context loss). */
const NORMALS_TRIANGLE_LIMIT = 250_000;

type MrsonNode = {
  id: string;
  type: string;
  refs?: Record<string, string[]>;
  points?: string;
  triangles?: string;
  color?: number[];
  opacity?: number;
  visible?: boolean;
  matrix?: number[];
};

type MrsonScene = {
  blobBase?: string;
  nodes?: Record<string, MrsonNode>;
};

type MeshGeom = {
  positions: Float32Array;
  indices: Uint32Array;
  pointsHash: string;
  trianglesHash: string;
};

function displayFor(mesh: MrsonNode, nodes: Map<string, MrsonNode>): MrsonNode | null {
  const ids = mesh.refs?.display || [];
  for (const id of ids) {
    const node = nodes.get(id);
    if (node?.type === 'modelDisplay') return node;
  }
  return null;
}

function colorFromDisplay(display: MrsonNode | null): THREE.Color {
  const rgb = Array.isArray(display?.color) ? display!.color! : [0.88, 0.88, 0.88];
  return new THREE.Color(
    Number(rgb[0] ?? 0.88),
    Number(rgb[1] ?? 0.88),
    Number(rgb[2] ?? 0.88)
  );
}

function visibleFromDisplay(display: MrsonNode | null): boolean {
  if (display?.visible == null) return true;
  return Boolean(display.visible);
}

function opacityFromDisplay(display: MrsonNode | null): number {
  if (display?.opacity == null) return 1.0;
  const value = Number(display.opacity);
  if (!Number.isFinite(value)) return 1.0;
  return Math.max(0, Math.min(1, value));
}

function copyFloat32FromBytes(bytes: Uint8Array): Float32Array {
  const aligned = new Uint8Array(bytes.byteLength);
  aligned.set(bytes);
  return new Float32Array(aligned.buffer);
}

function copyUint32FromBytes(bytes: Uint8Array): Uint32Array {
  const aligned = new Uint8Array(bytes.byteLength);
  aligned.set(bytes);
  return new Uint32Array(aligned.buffer);
}

function indicesValid(positions: Float32Array, indices: Uint32Array): boolean {
  const vertexCount = Math.floor(positions.length / 3);
  if (vertexCount < 1 || indices.length < 3) return false;
  for (let i = 0; i < indices.length; i++) {
    if (indices[i] >= vertexCount) return false;
  }
  return true;
}

export class MeshScene {
  readonly root = new THREE.Group();
  private readonly nodes = new Map<string, MrsonNode>();
  private readonly geomCache = new Map<string, MeshGeom>();
  private readonly threeMeshes = new Map<string, THREE.Mesh>();
  /** Last points|triangles hash applied per mesh id (for replace detection). */
  private readonly meshGeomKey = new Map<string, string>();

  constructor(private readonly hashToBytes: Map<string, Uint8Array>) {}

  private buildGeometry(meshNode: MrsonNode): MeshGeom | null {
    const pointsHash = toHashKey(String(meshNode.points || ''));
    const trianglesHash = toHashKey(String(meshNode.triangles || ''));
    if (!pointsHash || !trianglesHash) {
      console.warn(
        `${LOG_PREFIX} mesh ${meshNode.id}: missing points/triangles hash`,
        { points: meshNode.points, triangles: meshNode.triangles }
      );
      return null;
    }
    const key = `${pointsHash}|${trianglesHash}`;
    const cached = this.geomCache.get(key);
    if (cached) return cached;
    const pointsBytes = this.hashToBytes.get(pointsHash);
    const triBytes = this.hashToBytes.get(trianglesHash);
    if (!pointsBytes || !triBytes) {
      console.warn(
        `${LOG_PREFIX} mesh ${meshNode.id}: blobs not cached`,
        { pointsHash, trianglesHash, havePoints: Boolean(pointsBytes), haveTris: Boolean(triBytes) }
      );
      return null;
    }
    const positions = copyFloat32FromBytes(pointsBytes);
    const indices = copyUint32FromBytes(triBytes);
    if (!indicesValid(positions, indices)) {
      console.warn(
        `${LOG_PREFIX} mesh ${meshNode.id}: invalid indices (verts=${Math.floor(positions.length / 3)} tris=${Math.floor(indices.length / 3)})`
      );
      return null;
    }
    const geom: MeshGeom = { positions, indices, pointsHash, trianglesHash };
    this.geomCache.set(key, geom);
    return geom;
  }

  private applyMaterialStyle(
    mesh: THREE.Mesh,
    display: MrsonNode | null,
    useBasic: boolean
  ): void {
    const color = colorFromDisplay(display);
    const opacity = opacityFromDisplay(display);
    const wantBasic = useBasic;
    const isBasic = mesh.material instanceof THREE.MeshBasicMaterial;
    if (wantBasic !== isBasic) {
      (mesh.material as THREE.Material).dispose();
      mesh.material = wantBasic
        ? new THREE.MeshBasicMaterial({
            color,
            opacity,
            transparent: opacity < 1,
            side: THREE.DoubleSide,
          })
        : new THREE.MeshStandardMaterial({
            color,
            opacity,
            transparent: opacity < 1,
            side: THREE.DoubleSide,
            flatShading: true,
          });
    } else {
      const material = mesh.material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
      material.color.copy(color);
      material.opacity = opacity;
      material.transparent = opacity < 1;
      material.needsUpdate = true;
    }
  }

  private syncMeshNode(meshNode: MrsonNode): void {
    const geomData = this.buildGeometry(meshNode);
    if (!geomData) return;

    const display = displayFor(meshNode, this.nodes);
    const visible = visibleFromDisplay(display);
    const triCount = Math.floor(geomData.indices.length / 3);
    const skipNormals = triCount > NORMALS_TRIANGLE_LIMIT;
    const geomKey = `${geomData.pointsHash}|${geomData.trianglesHash}`;

    let mesh = this.threeMeshes.get(meshNode.id);
    const prevKey = this.meshGeomKey.get(meshNode.id);
    const needNewGeom = !mesh || prevKey !== geomKey;

    if (!mesh) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        'position',
        new THREE.BufferAttribute(geomData.positions, 3)
      );
      geometry.setIndex(new THREE.BufferAttribute(geomData.indices, 1));
      if (!skipNormals) {
        geometry.computeVertexNormals();
      } else {
        console.info(
          `${LOG_PREFIX} mesh ${meshNode.id}: skip normals (${triCount} tris > ${NORMALS_TRIANGLE_LIMIT})`
        );
      }
      const material = skipNormals
        ? new THREE.MeshBasicMaterial({
            color: colorFromDisplay(display),
            opacity: opacityFromDisplay(display),
            transparent: opacityFromDisplay(display) < 1,
            side: THREE.DoubleSide,
          })
        : new THREE.MeshStandardMaterial({
            color: colorFromDisplay(display),
            opacity: opacityFromDisplay(display),
            transparent: opacityFromDisplay(display) < 1,
            side: THREE.DoubleSide,
          });
      mesh = new THREE.Mesh(geometry, material);
      mesh.name = meshNode.id;
      this.threeMeshes.set(meshNode.id, mesh);
      this.root.add(mesh);
      this.meshGeomKey.set(meshNode.id, geomKey);
    } else if (needNewGeom) {
      mesh.geometry.dispose();
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        'position',
        new THREE.BufferAttribute(geomData.positions, 3)
      );
      geometry.setIndex(new THREE.BufferAttribute(geomData.indices, 1));
      if (!skipNormals) {
        geometry.computeVertexNormals();
      } else {
        console.info(
          `${LOG_PREFIX} mesh ${meshNode.id}: replace geom, skip normals (${triCount} tris)`
        );
      }
      mesh.geometry = geometry;
      this.applyMaterialStyle(mesh, display, skipNormals);
      this.meshGeomKey.set(meshNode.id, geomKey);
    } else {
      this.applyMaterialStyle(mesh, display, skipNormals);
    }

    mesh.visible = visible;
    if (Array.isArray(meshNode.matrix) && meshNode.matrix.length >= 16) {
      mesh.matrixAutoUpdate = false;
      mesh.matrix.fromArray(meshNode.matrix.slice(0, 16).map(Number));
      mesh.matrixWorldNeedsUpdate = true;
    } else {
      mesh.matrixAutoUpdate = true;
    }
  }

  private removeNode(id: string): void {
    this.nodes.delete(id);
    this.meshGeomKey.delete(id);
    const mesh = this.threeMeshes.get(id);
    if (!mesh) return;
    this.threeMeshes.delete(id);
    this.root.remove(mesh);
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
  }

  private rebuildAll(): void {
    for (const node of this.nodes.values()) {
      if (node.type === 'mesh') this.syncMeshNode(node);
    }
  }

  /** Remove all meshes and cached node state (keeps blob byte cache). */
  clear(): void {
    for (const mesh of this.threeMeshes.values()) {
      this.root.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    this.threeMeshes.clear();
    this.nodes.clear();
    this.geomCache.clear();
    this.meshGeomKey.clear();
  }

  applySnapshot(scene: MrsonScene): void {
    this.nodes.clear();
    for (const [id, node] of Object.entries(scene.nodes || {})) {
      this.nodes.set(id, { ...node, id });
    }
    for (const mesh of this.threeMeshes.values()) {
      this.root.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    this.threeMeshes.clear();
    this.meshGeomKey.clear();
    this.rebuildAll();
    const meshNodes = [...this.nodes.values()].filter((n) => n.type === 'mesh');
    console.info(
      `${LOG_PREFIX} Snapshot applied: ${this.threeMeshes.size}/${meshNodes.length} mesh(es) visible`
    );
  }

  applyWire(wire: unknown): void {
    if (!wire || typeof wire !== 'object') return;
    const w = wire as Record<string, unknown>;
    const event = String(w.event || '');
    if (event === 'Snapshot') {
      this.applySnapshot((w.scene as MrsonScene) || {});
      return;
    }
    if (event === 'NodeAdded') {
      const node = w.node as MrsonNode | undefined;
      if (!node?.id || !node.type) return;
      this.nodes.set(node.id, node);
      if (node.type === 'mesh') this.syncMeshNode(node);
      else this.rebuildAll();
      return;
    }
    if (event === 'NodeRemoved') {
      const id = String(w.id || '');
      if (!id) return;
      this.removeNode(id);
      this.rebuildAll();
      return;
    }
    if (w.op === 'put' && typeof w.id === 'string' && w.node && typeof w.node === 'object') {
      const node = { ...(w.node as MrsonNode), id: String(w.id) };
      this.nodes.set(node.id, node);
      if (node.type === 'mesh') this.syncMeshNode(node);
      else this.rebuildAll();
    }
  }
}
