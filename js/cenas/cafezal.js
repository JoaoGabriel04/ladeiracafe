import * as THREE from 'three';

export const clima = { fundo: '#EFD9B4', nevoa: ['#E8D3AE', 16, 60], brilho: 0.55, sol: { cor: '#ffd9a8', forca: 5.6, pos: [5, 4.4, -2.2] } };

const { smoothstep, lerp } = THREE.MathUtils;

/* ---- shared with ladeira.js ---- */

// seeded, so the plantation is the same on every load
export function sorteio(semente) {
  return () => (semente = (semente * 16807) % 2147483647) / 2147483647;
}

export const carregarCampo = async (carregar, leve) => {
  const nomes = ['paisagem' + (leve ? '-p' : '') + '.webp', 'grama.webp', 'terra.webp', ...[1, 2, 3, 4, 5, 6].map(i => `cafe-${i}.webp`)];
  const [paisagem, grama, terra, ...pes] = await Promise.all(nomes.map(n => carregar.textura(n)));
  for (const t of [grama, terra]) if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  return { paisagem, grama, terra, pes: pes.filter(Boolean) };
};

// photographed shrubs on upright cards; lit from above so a whole row shares the same light
export function plantar(texturas, lista) {
  const g = new THREE.Group(), o = new THREE.Object3D(), cor = new THREE.Color();
  texturas.forEach((map, k) => {
    const meus = lista.filter((_, i) => (i * 7 + (i >> 2)) % texturas.length === k);
    if (!meus.length) return;
    const alt = 1.75 * map.image.height / 1219, larg = alt * map.image.width / map.image.height;
    const geo = new THREE.PlaneGeometry(larg, alt).translate(0, alt / 2 - 0.06, 0);
    geo.attributes.normal.array.set([0, 1, 2, 3].flatMap(() => [0.25, 0.85, 0.46]));
    map.anisotropy = 4;
    const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85 }), meus.length);
    meus.forEach(([x, y, z, escala, giro], i) => {
      o.position.set(x, y, z);
      o.rotation.y = giro;
      o.scale.setScalar(escala);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      const tom = 0.5 + ((i * 7) % 5) * 0.05;
      m.setColorAt(i, cor.setRGB(tom, tom, tom * 0.95));
    });
    m.castShadow = true;
    g.add(m);
  });
  return g;
}

export function instanciar(geo, mat, lista) {
  const m = new THREE.InstancedMesh(geo, mat, lista.length), o = new THREE.Object3D();
  lista.forEach(([x, y, z, escala, giro], i) => {
    o.position.set(x, y, z);
    o.rotation.y = giro;
    o.scale.setScalar(escala);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
  });
  return m;
}

// grass over the whole ground plus a dirt trail on top, whose edge fades out
export function terreno({ geo, altura, trilha, grama, terra }) {
  const p = geo.attributes.position, uv = geo.attributes.uv, n = p.count;
  const tom = new Float32Array(n * 3), faixa = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), z = p.getZ(i), d = trilha(x, z);
    p.setY(i, altura(x, z));
    uv.setXY(i, x * 0.8, z * 0.8);
    const v = 0.62 + 0.13 * Math.sin(x * 0.9 + Math.sin(z * 1.3) * 1.7) + 0.08 * Math.sin(z * 2.3 - x * 0.6);   // breaks the repetition
    tom.set([v, v, v * 0.8], i * 3);
    faixa.set([1, 1, 1, 1 - smoothstep(d + 0.12 * Math.sin(x * 5.1 + z * 3), 0.3, 0.85)], i * 4);
  }
  geo.computeVertexNormals();
  const cima = geo.clone();
  geo.setAttribute('color', new THREE.BufferAttribute(tom, 3));
  cima.setAttribute('color', new THREE.BufferAttribute(faixa, 4));
  // keep only the trail's triangles: shading an invisible layer over the whole lawn costs a third of the frame
  const idx = cima.index.array, vivos = [];
  for (let i = 0; i < idx.length; i += 3) if ([0, 1, 2].some(j => faixa[idx[i + j] * 4 + 3] > 0)) vivos.push(idx[i], idx[i + 1], idx[i + 2]);
  cima.setIndex(vivos);
  const g = new THREE.Group();
  g.add(
    new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: grama, vertexColors: true, roughness: 1 })),
    new THREE.Mesh(cima, new THREE.MeshStandardMaterial({ map: terra, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 1 })),
  );
  g.children.forEach(m => { m.receiveShadow = true; });
  return g;
}

// the landscape photo; `horizonte` = world height of its skyline
export function cenario(map, { largura, horizonte, z }) {
  const alt = largura * 9 / 16;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(largura, alt), new THREE.MeshBasicMaterial({ map, fog: false, toneMapped: false }));
  m.position.set(0, horizonte - alt * 0.14, z);
  return m;
}

export function degrade(paradas, radial) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const d = radial ? g.createRadialGradient(64, 64, 0, 64, 64, 64) : g.createLinearGradient(0, 0, 0, 128);
  paradas.forEach(([p, cor]) => d.addColorStop(p, cor));
  g.fillStyle = d;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function sombra(raio) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(raio * 2, raio * 2).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: degrade([[0, 'rgba(30,18,8,.55)'], [1, 'rgba(30,18,8,0)']], true), transparent: true, depthWrite: false }),
  );
  return m;
}

/* ---- scene ---- */

const altura = (x, z) => -0.05 * Math.max(0, -z - 3.5) ** 2 - 0.09 * Math.max(0, x - 3) ** 2 + 0.03 * Math.sin(x * 1.1 + z);
let tuca, contato, fundo;

export async function init({ grupo, tuca: t, carregar, leve }) {
  tuca = t;
  const campo = await carregarCampo(carregar, leve);
  fundo = cenario(campo.paisagem, { largura: 82, horizonte: 3.4, z: -32 });
  const geo = new THREE.PlaneGeometry(44, 22, 176, 88).rotateX(-Math.PI / 2).translate(-2, 0, -4);
  grupo.add(fundo, terreno({ geo, altura, trilha: (x, z) => Math.abs(z - 0.25 - 0.16 * Math.sin(x * 0.8)), ...campo }));

  const r = sorteio(5), pes = [];
  // rows run away from the camera, leaving the valley open behind Tuca
  for (const [x0, z0, dx, n] of [[-3.1, -1.5, 0.15, 7], [-4.9, -1.3, 0.08, 7], [-6.9, -1.2, 0, 7], [-9, -1.4, 0, 7], [3.6, -2.3, -0.03, 6], [5.5, -1.8, 0.07, 6], [7.4, -1.8, 0.07, 6]]) {
    for (let i = 0; i < n; i++) {
      const x = x0 + i * dx + (r() - 0.5) * 0.25, z = z0 - i * 0.85 + (r() - 0.5) * 0.2;
      pes.push([x, altura(x, z), z, 0.85 + r() * 0.25, (r() - 0.5) * 0.35]);
    }
  }
  // tree tops just below the brow, so the lawn meets the valley without a hard line
  for (const z of [-8, -9.4]) for (let x = -9; x < 9; x += 0.8) pes.push([x + r() * 0.3, altura(x, z), z, 0.8 + r() * 0.3, 0]);
  grupo.add(plantar(campo.pes, pes));

  // soft darkening where trunks and feet touch the ground
  const mancha = sombra(0.5);
  grupo.add(instanciar(mancha.geometry, mancha.material, pes.map(([x, y, z, e]) => [x, y + 0.02, z, e, 0])));
  contato = sombra(0.36);
  grupo.add(contato);
}

const ANDA = [0.42, 1], CAMINHO = 1.25;

export function update({ local, pointer }) {
  fundo.position.x = 2.5 - pointer.x * 0.5;
  const ida = Math.min(Math.max((local - ANDA[0]) / (ANDA[1] - ANDA[0]), 0), 1);
  const vira = smoothstep(local, 0.33, 0.42), x = lerp(-0.25, CAMINHO - 0.25, ida), z = 0.25 + 0.16 * Math.sin(x * 0.8);
  const y = altura(x, z);
  if (local > 0.35) { tuca.modo('andar'); tuca.andar(ida * CAMINHO); } else tuca.modo('acenar');
  tuca.grupo.position.set(x, y, z);
  tuca.grupo.rotation.set(0, lerp(0.05, 1.35, vira), 0);
  tuca.grupo.scale.setScalar(1);
  contato.position.set(x, y + 0.03, z);
}

export function camera(local) {
  const k = smoothstep(local, 0.1, 1);
  return { pos: [k * 0.6, 1.3 - k * 0.1, 5.3 - k * 0.5], alvo: [k * 0.65, 0.78, 0] };
}
