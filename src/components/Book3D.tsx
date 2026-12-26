import { ContactShadows, OrbitControls } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import {
  drawBackCoverCanvas,
  drawCoverCanvas,
  drawPageEdgeCanvas,
  drawSpineCanvas,
  ensureCanvasFonts,
  type BookTextureInput,
} from '../lib/textures';
import type { Book } from '../types/book';

/** Book proportions: 1.45 : 2.2 (close to a 140×210 mm paperback). */
export const BOOK_WIDTH = 1.45;
export const BOOK_HEIGHT = 2.2;

const DEFAULT_PAGE_COUNT = 320;

export function getBookThickness(pageCount: number | null): number {
  const pages = pageCount ?? DEFAULT_PAGE_COUNT;
  const raw = 0.08 + (pages / 1000) * 0.45;
  return Math.min(0.65, Math.max(0.12, raw));
}

export type Book3DSource = Pick<
  Book,
  | 'id'
  | 'title'
  | 'author'
  | 'accentColor'
  | 'pageCount'
  | 'publisher'
  | 'publishedYear'
  | 'isbn'
  | 'coverBlob'
  | 'spineBlob'
  | 'backCoverBlob'
>;

interface BookResources {
  textures: THREE.Texture[];
  materials: THREE.Material[];
}

function disposeResources(resources: BookResources): void {
  new Set(resources.materials).forEach((material) => material.dispose());
  new Set(resources.textures).forEach((texture) => texture.dispose());
}

function blobSignature(blob: Blob | null): string {
  return blob ? `${blob.size}:${blob.type}` : 'none';
}

/**
 * Loads a Blob into a Three.js texture via a temporary object URL.
 * The URL is always revoked as soon as the image is decoded.
 */
async function loadBlobTexture(blob: Blob): Promise<THREE.Texture> {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.decoding = 'async';
    image.src = url;
    await image.decode();
    const texture = new THREE.Texture(image);
    texture.needsUpdate = true;
    return texture;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function canvasTexture(canvas: HTMLCanvasElement): THREE.Texture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

async function textureFromBlobOrCanvas(
  blob: Blob | null,
  drawFallback: () => HTMLCanvasElement,
): Promise<THREE.Texture> {
  if (blob) {
    try {
      return await loadBlobTexture(blob);
    } catch (err) {
      console.warn('Failed to decode book image, using generated texture', err);
    }
  }
  return canvasTexture(drawFallback());
}

/**
 * Builds the 6 face materials of the book box.
 * BoxGeometry material order: [+X, -X, +Y, -Y, +Z, -Z]
 *   +X fore-edge (pages) · -X spine · +Y top (pages) · -Y bottom (pages)
 *   +Z front cover · -Z back cover
 * Default BoxGeometry UVs keep every face upright and non-mirrored when viewed
 * from outside, and textures use flipY=true so Canvas/image tops map to +V.
 */
async function buildBookResources(
  source: Book3DSource,
  thickness: number,
  maxAnisotropy: number,
): Promise<BookResources> {
  await ensureCanvasFonts();

  const input: BookTextureInput = {
    title: source.title,
    author: source.author,
    accentColor: source.accentColor,
    publisher: source.publisher,
    publishedYear: source.publishedYear,
    isbn: source.isbn,
    seedKey: `${source.title}:${source.author}`,
  };

  // Procedural spine keeps the real aspect ratio of the box face
  const spineHeightPx = 1024;
  const spineWidthPx = Math.max(64, Math.round((spineHeightPx * thickness) / BOOK_HEIGHT));

  const results = await Promise.allSettled([
    textureFromBlobOrCanvas(source.coverBlob, () => drawCoverCanvas(input, 2)),
    textureFromBlobOrCanvas(source.backCoverBlob, () => drawBackCoverCanvas(input, 2)),
    textureFromBlobOrCanvas(source.spineBlob, () =>
      drawSpineCanvas(input, spineWidthPx, spineHeightPx),
    ),
  ]);

  const loaded = results
    .filter((r): r is PromiseFulfilledResult<THREE.Texture> => r.status === 'fulfilled')
    .map((r) => r.value);
  if (loaded.length !== results.length) {
    loaded.forEach((texture) => texture.dispose());
    throw new Error('Failed to build book textures');
  }

  const [front, back, spine] = loaded;
  const foreEdge = canvasTexture(drawPageEdgeCanvas('across', source.accentColor));
  const topBottomEdge = canvasTexture(drawPageEdgeCanvas('along', source.accentColor));

  const textures = [front, back, spine, foreEdge, topBottomEdge];
  for (const texture of textures) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, maxAnisotropy);
  }

  const coverMaterial = (map: THREE.Texture) =>
    new THREE.MeshStandardMaterial({ map, roughness: 0.62, metalness: 0.03 });
  const pageMaterial = (map: THREE.Texture) =>
    new THREE.MeshStandardMaterial({ map, roughness: 0.94, metalness: 0 });

  const foreEdgeMaterial = pageMaterial(foreEdge);
  const topBottomMaterial = pageMaterial(topBottomEdge);
  const spineMaterial = coverMaterial(spine);
  const frontMaterial = coverMaterial(front);
  const backMaterial = coverMaterial(back);

  return {
    textures,
    materials: [
      foreEdgeMaterial, // +X
      spineMaterial, // -X
      topBottomMaterial, // +Y
      topBottomMaterial, // -Y
      frontMaterial, // +Z
      backMaterial, // -Z
    ],
  };
}

function BookMesh({
  source,
  textureRevision,
}: {
  source: Book3DSource;
  textureRevision: number;
}) {
  const thickness = getBookThickness(source.pageCount);
  const maxAnisotropy = useThree((state) => state.gl.capabilities.getMaxAnisotropy());
  const [resources, setResources] = useState<BookResources | null>(null);

  // Geometry is recreated only when thickness changes; the previous one is disposed
  const geometry = useMemo(
    () => new THREE.BoxGeometry(BOOK_WIDTH, BOOK_HEIGHT, thickness),
    [thickness],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);

  // Rebuild textures only when visual inputs change (not on status updates)
  const signature = [
    source.id,
    source.title,
    source.author,
    source.accentColor,
    source.publisher ?? '',
    source.publishedYear ?? '',
    source.isbn ?? '',
    blobSignature(source.coverBlob),
    blobSignature(source.spineBlob),
    blobSignature(source.backCoverBlob),
    source.spineBlob ? '' : thickness.toFixed(2),
    String(textureRevision),
  ].join('|');

  useEffect(() => {
    let cancelled = false;
    buildBookResources(source, thickness, maxAnisotropy)
      .then((next) => {
        if (cancelled) disposeResources(next);
        else setResources(next);
      })
      .catch((err) => {
        console.error('Failed to build 3D book resources', err);
      });
    return () => {
      cancelled = true;
    };
    // `signature` captures every visual input of `source` and `thickness`
  }, [signature, maxAnisotropy]);

  // Dispose the previous set of textures/materials once it is replaced or unmounted
  useEffect(() => {
    if (!resources) return;
    return () => disposeResources(resources);
  }, [resources]);

  if (!resources) {
    return (
      <mesh geometry={geometry} dispose={null}>
        <meshStandardMaterial color={source.accentColor} roughness={0.7} />
      </mesh>
    );
  }

  return <mesh geometry={geometry} material={resources.materials} dispose={null} />;
}

interface Book3DProps {
  source: Book3DSource;
  textureRevision?: number;
  className?: string;
}

/**
 * Interactive 3D book: drag to rotate, pinch/scroll to zoom (pan disabled).
 */
export function Book3D({ source, textureRevision = 0, className }: Book3DProps) {
  return (
    <div className={className} style={{ touchAction: 'none' }}>
      <Canvas
        flat
        dpr={[1, 2]}
        camera={{ position: [0, 0.55, 5.4], fov: 35, near: 0.1, far: 50 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        aria-label={`3D-модель книги «${source.title}»`}
      >
        <ambientLight intensity={1.1} />
        <directionalLight position={[3, 4, 5]} intensity={2.4} />
        <directionalLight position={[-4, 1.5, 2]} intensity={1.0} />
        <directionalLight position={[0, 3, -5]} intensity={0.6} />

        {/* Slight initial turn so the spine is visible */}
        <group rotation={[0, 0.5, 0]}>
          <BookMesh source={source} textureRevision={textureRevision} />
        </group>

        <ContactShadows
          position={[0, -BOOK_HEIGHT / 2 - 0.06, 0]}
          opacity={0.55}
          scale={6}
          blur={2.6}
          far={2.2}
          resolution={256}
          color="#000000"
        />

        <OrbitControls
          makeDefault
          enablePan={false}
          enableDamping
          dampingFactor={0.08}
          rotateSpeed={0.85}
          minDistance={3.2}
          maxDistance={7.5}
          minPolarAngle={0.35}
          maxPolarAngle={Math.PI * 0.72}
        />
      </Canvas>
    </div>
  );
}

export default Book3D;
