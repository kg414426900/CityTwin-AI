import * as THREE from 'three';

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context for procedural textures.');
  }
  return [canvas, ctx];
}

export interface FacadeTextureSet {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

export function createAsphaltTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  const rand = createSeededRandom(101);

  ctx.fillStyle = '#1f2530';
  ctx.fillRect(0, 0, 512, 512);

  // Fine mineral aggregate noise
  for (let i = 0; i < 16000; i++) {
    const x = Math.floor(rand() * 512);
    const y = Math.floor(rand() * 512);
    const shade = 24 + Math.floor(rand() * 24);
    const alpha = 0.14 + rand() * 0.18;
    ctx.fillStyle = `rgba(${shade}, ${shade + 4}, ${shade + 10}, ${alpha})`;
    ctx.fillRect(x, y, rand() > 0.7 ? 2 : 1, 1);
  }

  // Subtle tire wear sheen bands
  for (let i = 0; i < 20; i++) {
    const x = rand() * 512;
    ctx.fillStyle = `rgba(12, 16, 24, ${0.04 + rand() * 0.05})`;
    ctx.fillRect(x, 0, 6 + rand() * 14, 512);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function createSidewalkTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  const rand = createSeededRandom(202);

  ctx.fillStyle = '#384152';
  ctx.fillRect(0, 0, 512, 512);

  // Concrete paver slabs
  const tile = 64;
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const tint = -6 + Math.floor(rand() * 12);
      ctx.fillStyle = `rgb(${58 + tint}, ${66 + tint}, ${80 + tint})`;
      ctx.fillRect(col * tile + 2, row * tile + 2, tile - 4, tile - 4);
    }
  }

  // Subtle surface speckle
  for (let i = 0; i < 4000; i++) {
    const x = Math.floor(rand() * 512);
    const y = Math.floor(rand() * 512);
    const light = rand() > 0.5;
    ctx.fillStyle = light ? 'rgba(203, 213, 225, 0.06)' : 'rgba(15, 23, 42, 0.09)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Mortar seams
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.lineWidth = 2;
  for (let p = 0; p <= 512; p += tile) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(6, 6);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function createBuildingFacadeTextures(
  seed: number,
  baseColor: string,
  mullionColor: string,
  windowLitRatio: number,
  warmAccentRatio: number
): FacadeTextureSet {
  const [albedoCanvas, aCtx] = makeCanvas(512, 512);
  const [emissiveCanvas, eCtx] = makeCanvas(512, 512);
  const rand = createSeededRandom(seed);

  aCtx.fillStyle = baseColor;
  aCtx.fillRect(0, 0, 512, 512);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 512, 512);

  const cols = 8;
  const rows = 16;
  const cellW = 512 / cols;
  const cellH = 512 / rows;

  // Floor spandrel bands
  for (let r = 0; r < rows; r++) {
    aCtx.fillStyle = mullionColor;
    aCtx.fillRect(0, r * cellH, 512, 7);

    for (let c = 0; c < cols; c++) {
      const wx = c * cellW + 5;
      const wy = r * cellH + 9;
      const ww = cellW - 10;
      const wh = cellH - 13;

      const lit = rand() < windowLitRatio;
      if (lit) {
        const isWarm = rand() < warmAccentRatio;
        const intensity = 0.5 + rand() * 0.5;
        if (isWarm) {
          const rCol = Math.floor(215 * intensity);
          const gCol = Math.floor(175 * intensity);
          const bCol = Math.floor(110 * intensity);
          aCtx.fillStyle = `rgb(${rCol}, ${gCol}, ${bCol})`;
          eCtx.fillStyle = `rgb(${Math.floor(195 * intensity)}, ${Math.floor(150 * intensity)}, ${Math.floor(85 * intensity)})`;
        } else {
          const rCol = Math.floor(90 * intensity);
          const gCol = Math.floor(165 * intensity);
          const bCol = Math.floor(205 * intensity);
          aCtx.fillStyle = `rgb(${rCol}, ${gCol}, ${bCol})`;
          eCtx.fillStyle = `rgb(${Math.floor(55 * intensity)}, ${Math.floor(135 * intensity)}, ${Math.floor(175 * intensity)})`;
        }
      } else {
        const shade = 20 + Math.floor(rand() * 16);
        aCtx.fillStyle = `rgb(${shade}, ${shade + 8}, ${shade + 20})`;
        eCtx.fillStyle = '#000000';
      }

      aCtx.fillRect(wx, wy, ww, wh);
      eCtx.fillRect(wx, wy, ww, wh);

      // Subtle vertical glass sheen line
      aCtx.fillStyle = 'rgba(148, 163, 184, 0.08)';
      aCtx.fillRect(wx, wy, Math.max(2, ww * 0.25), wh);
    }
  }

  // Vertical mullions
  aCtx.fillStyle = mullionColor;
  for (let c = 0; c <= cols; c++) {
    aCtx.fillRect(c * cellW - 2, 0, 4, 512);
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const emissiveMap = new THREE.CanvasTexture(emissiveCanvas);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = 4;

  return { map, emissiveMap };
}
