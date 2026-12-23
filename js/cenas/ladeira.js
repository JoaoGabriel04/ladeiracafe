import * as THREE from 'three';
import { sorteio, carregarCampo, plantar, instanciar, terreno, cenario, degrade, sombra } from './cafezal.js';

export const clima = { fundo: '#DDE0B8', nevoa: ['#E3DDB8', 16, 46], brilho: 0.6, sol: { cor: '#ffe2b0', forca: 4.8, pos: [4, 6, -2.2] } };

const { smoothstep, clamp } = THREE.MathUtils;
const K = 0.34;          // slope: height lost per unit along x
const CURSO = 30;        // how far along x the descent goes
const curva = x => 0.75 * Math.sin(x * 0.36);

// terrain height; the trail sits in the middle, banks rise behind and drop in front
function altura(x, z) {
  const d = z - curva(x);
  let y = -K * x;
  if (d < -1.8) y += (-1.8 - d) * 0.1 + Math.sin(x * 0.5 + z * 0.7) * 0.18 * smoothstep(-d, 1.8, 4);
  if (d > 1) y -= (d - 1) * 0.75;
  return y;
}

let tuca, chaoSombra, folhas, poeira, fundo;
const voo = [];
const o = new THREE.Object3D();

export async function init({ grupo, tuca: t, carregar, leve }) {
  tuca = t;
  const campo = await carregarCampo(carregar, leve);
  const r = sorteio(9), c = new THREE.Color();

  const geo = new THREE.PlaneGeometry(76, 28, leve ? 150 : 300, leve ? 56 : 90).rotateX(-Math.PI / 2).translate(18, 0, -8);
  fundo = cenario(campo.paisagem, { largura: 74, horizonte: 0, z: -34 });
  grupo.add(fundo, terreno({ geo, altura, trilha: (x, z) => Math.abs(z - curva(x)), ...campo }));

  // every plant stands behind the trail: nothing crosses the text or gets cut by the slope in front
  const pes = [], passo = leve ? 1.7 : 1.05;
  for (const d of [-1.9, -3.7, -5.8, -8.2, -11]) {
    for (let x = -14; x < CURSO + 18; x += passo) {
      const xx = x + r() * 0.5, z = curva(xx) + d + (r() - 0.5) * 0.4;
      pes.push([xx, altura(xx, z), z, 0.72 + r() * 0.3, (r() - 0.5) * 0.35]);
    }
  }
  grupo.add(plantar(campo.pes, pes));

  // stones along the trail: what really sells the speed
  const pedras = [];
  for (let x = -10; x < CURSO + 14; x += leve ? 1.4 : 0.7) {
    const z = curva(x) + (r() < 0.5 ? -0.8 : 0.8) + (r() - 0.5) * 0.2;
    pedras.push([x, altura(x, z), z, 0.3 + r() * 0.6, r() * 6]);
  }
  const seixos = instanciar(new THREE.DodecahedronGeometry(0.08, 1).scale(1.2, 0.7, 1), new THREE.MeshStandardMaterial({ color: '#8d7a66', roughness: 1 }), pedras);
  seixos.castShadow = true;
  grupo.add(seixos);

  folhas = new THREE.InstancedMesh(
    new THREE.CircleGeometry(0.09, 6).scale(1, 0.5, 1),
    new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7 }),
    leve ? 70 : 140);
  for (let i = 0; i < folhas.count; i++) {
    const x = -5 + r() * (CURSO + 12), z = curva(x) + 0.2 - r() * 3;
    voo.push([x, altura(x, z) + 0.25 + r() * 1.9, z, r() * 6]);
    folhas.setColorAt(i, c.set(['#3F7046', '#6E9150', '#C9A13B', '#F26A1B'][i % 7 % 4]));
  }
  folhas.frustumCulled = false;

  poeira = new THREE.InstancedMesh(new THREE.PlaneGeometry(6, 6),
    new THREE.MeshBasicMaterial({ map: degrade([[0, 'rgba(214,170,128,.42)'], [0.45, 'rgba(214,170,128,.2)'], [1, 'rgba(214,170,128,0)']], true), transparent: true, depthWrite: false }),
    leve ? 9 : 18);
  poeira.frustumCulled = false;

  folhas.castShadow = true;
  chaoSombra = sombra(0.4);
  chaoSombra.rotation.order = 'ZYX';
  chaoSombra.rotation.z = -Math.atan(K);
  grupo.add(folhas, poeira, chaoSombra);
}

export function update({ local, tempo }) {
  const x = local * CURSO, z = curva(x), y = -K * x;
  const rodado = x * 1.08;
  const salto = Math.pow(Math.abs(Math.sin(x * 1.35)), 3) * 0.16;

  tuca.modo('bola');
  tuca.grupo.position.set(x, y + salto + 0.02, z);
  tuca.grupo.rotation.set(0, Math.atan2(1, 0.75 * 0.36 * Math.cos(x * 0.36)), 0);
  tuca.grupo.scale.setScalar(1);
  tuca.rolar(rodado);

  chaoSombra.position.set(x, y + 0.02, z);
  chaoSombra.scale.setScalar(1 - salto * 1.8);

  // the landscape travels with the camera, a little slower, so it reads as far away
  fundo.position.x = x + 3 - local * 6;
  fundo.position.y = y - 5.5 + local * 1.5;

  voo.forEach(([px, py, pz, f], i) => {
    // leaves are kicked up as the ball goes past
    const perto = Math.exp(-((px - x + 0.6) ** 2) / 2);
    o.position.set(px + Math.sin(tempo * 0.9 + f) * 0.3 - perto * 0.4, py + Math.sin(tempo * 1.7 + f * 2) * 0.18 + perto * 0.35, pz);
    o.rotation.set(tempo * 2 + f + x, f * 3 + tempo, f + perto * 3);
    o.scale.setScalar(1);
    o.updateMatrix();
    folhas.setMatrixAt(i, o.matrix);
  });
  folhas.instanceMatrix.needsUpdate = true;

  const poe = clamp(local * 25, 0, 1);
  for (let i = 0; i < poeira.count; i++) {
    const fase = (x * 0.9 + i / poeira.count) % 1;
    const bx = x - 0.25 - fase * 1.5;
    o.position.set(bx, -K * bx + 0.08 + fase * 0.4 * (0.5 + (i % 3) * 0.3), curva(bx) + ((i % 5) - 2) * 0.09);
    o.rotation.set(0, 0, 0);
    o.scale.setScalar(Math.sin(Math.PI * Math.min(fase * 1.2, 1)) * 0.09 * poe);
    o.updateMatrix();
    poeira.setMatrixAt(i, o.matrix);
  }
  poeira.instanceMatrix.needsUpdate = true;
}

export function camera(local) {
  const x = local * CURSO, y = -K * x, z = curva(x) * 0.5;
  return { pos: [x + 1.5, y + 1.6, z + 6.2], alvo: [x, y + 0.45, z] };
}
