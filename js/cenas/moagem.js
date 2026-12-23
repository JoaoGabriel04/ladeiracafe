// beans break into powder, the powder becomes a tunnel and the camera dives into it
import { geoGrao } from './torra.js';

export const clima = { fundo: '#21100A', nevoa: ['#21100A', 30, 90], brilho: 0.6, sol: { cor: '#ffdcae', forca: 2.6, pos: [2, 3, 5] } };

const Y = 0.7, ENTRA = 5, MERGULHO = 14, N_GRAOS = 24, ANEIS = 18, PASSO = 2.3;
let T, tuca, leve, po, graos, aneis, luz, centros;
const u = {};

const passo = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
// the far end of the tunnel leans with the mouse; same formula on CPU and GPU
const DESVIO = `vec2 desvio(float z){ float f = max(uCam - z - 4., 0.); return uMouse * f * f * .0045 + vec2(sin(z * .16) - sin(uCam * .16 - .6), 0.) * min(f, 8.) * .03; }`;

export async function init(ctx) {
  T = ctx.THREE; tuca = ctx.tuca; leve = ctx.leve;
  const { grupo } = ctx;
  const raio = leve ? 1.15 : 1.75;
  Object.assign(u, { uCam: { value: ENTRA }, uMouse: { value: new T.Vector2() }, uMoi: { value: 0 }, uGiro: { value: 0 }, uAlt: { value: 800 } });

  centros = Array.from({ length: N_GRAOS }, (_, i) => {
    const a = i / N_GRAOS * Math.PI * 2, r = (leve ? 0.65 : 1) * (0.8 + (i % 3) * 0.25);
    return new T.Vector3(Math.cos(a) * r, Y + Math.sin(a) * r, 0.8 - (i % 5) * 0.55);
  });

  const n = leve ? 5000 : 10000;
  const origem = new Float32Array(n * 3), parede = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const c = centros[i % N_GRAOS], s = () => (Math.random() - 0.5) * 0.16;
    origem.set([c.x + s(), c.y + s(), c.z + s()], i * 3);
    // 3 of 4 specks pile into rings, the rest hang between them
    const anel = Math.floor(Math.random() * ANEIS);
    const solto = i % 4 === 0;
    const z = 3 - (solto ? Math.random() * ANEIS : anel + (Math.random() - 0.5) * 0.22) * PASSO;
    const r = raio * (1 + (solto ? Math.random() * 0.7 : (Math.random() ** 2) * 0.35));
    parede.set([Math.random() * Math.PI * 2, r, z, Math.random()], i * 4);
  }
  const geo = new T.BufferGeometry()
    .setAttribute('position', new T.BufferAttribute(origem, 3))
    .setAttribute('parede', new T.BufferAttribute(parede, 4));
  po = new T.Points(geo, new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: u,
    vertexShader: `attribute vec4 parede; uniform float uCam, uMoi, uGiro, uAlt; uniform vec2 uMouse; varying vec3 vCor; varying float vA;
      ${DESVIO}
      void main(){
        float m = smoothstep(parede.w * .45, parede.w * .45 + .55, uMoi);
        float a = parede.x + parede.z * .11 + uGiro;
        vec3 alvo = vec3(cos(a) * parede.y, ${Y} + sin(a) * parede.y, parede.z);
        alvo.xy += desvio(alvo.z);
        vec3 p = mix(position, alvo, m);
        p.xy += normalize(position.xy - vec2(0., ${Y}) + .001) * sin(m * 3.14159) * parede.w * .8;
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = min((.025 + .05 * parede.w) * uAlt / -mv.z, uAlt * .02);
        float longe = smoothstep(3., 26., -mv.z);
        vCor = mix(mix(vec3(.11,.035,.012), vec3(.33,.13,.04), parede.w), vec3(.9,.62,.34), longe);
        vA = smoothstep(.3, 1.2, -mv.z) * smoothstep(0., .3, m);   // powder shows only once it leaves the bean
      }`,
    fragmentShader: `varying vec3 vCor; varying float vA;
      void main(){ float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard;
        gl_FragColor = vec4(vCor, (1. - d * d * .6) * vA);
      #include <colorspace_fragment>
      }`,
  }));
  const tam = new T.Vector2();
  po.onBeforeRender = r => { u.uAlt.value = r.getDrawingBufferSize(tam).y; };

  graos = new T.InstancedMesh(geoGrao(T), new T.MeshStandardMaterial({ color: '#5a2c16', vertexColors: true, roughness: 0.45, emissive: '#8a2a05', emissiveIntensity: 0.25 }), N_GRAOS);

  // solid rings at fixed distances make the depth readable
  aneis = new T.InstancedMesh(new T.TorusGeometry(raio * 1.12, 0.035, 6, 90, Math.PI * 1.7), new T.MeshBasicMaterial({ transparent: true }), ANEIS);
  const escuro = new T.Color('#7a3f1d'), claro = new T.Color('#f0c48c');
  for (let i = 0; i < ANEIS; i++) aneis.setColorAt(i, escuro.clone().lerp(claro, i / ANEIS));

  luz = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uForca: { value: 0 }, uCor: { value: new T.Color('#F6EBDD') }, uMeio: { value: new T.Color('#d9934f') } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `uniform float uForca; uniform vec3 uCor, uMeio; varying vec2 vUv;
      void main(){ float d = length(vUv - .5) * 2.; float a = pow(max(1. - d, 0.), 1.4);
        gl_FragColor = vec4(mix(uMeio, uCor, smoothstep(.1, .7, a)), min(a * (1. + uForca), 1.));
      #include <colorspace_fragment>
      }`,
  }));

  for (const o of [po, graos, aneis, luz]) o.frustumCulled = false;
  grupo.add(luz, aneis, po, graos);
  posar(0, { x: 0, y: 0 }, 0);
}

function posar(local, pointer, tempo) {
  const z = ENTRA - local * MERGULHO;
  const moi = passo(0.03, 0.42, local);
  u.uCam.value = z;
  u.uMoi.value = moi;
  u.uMouse.value.set(pointer.x, -pointer.y);
  u.uGiro.value = tempo * 0.09 + local * 1.4;
  const desvio = (zz, o) => {
    const f = Math.max(z - zz - 4, 0);
    o.x = u.uMouse.value.x * f * f * 0.0045 + (Math.sin(zz * 0.16) - Math.sin(z * 0.16 - 0.6)) * Math.min(f, 8) * 0.03;
    o.y = Y + u.uMouse.value.y * f * f * 0.0045;
    o.z = zz;
  };

  const m = new T.Object3D();
  const inteiro = 1 - passo(0.02, 0.22, local);
  centros.forEach((c, i) => {
    m.position.copy(c);
    m.rotation.set(i + tempo * 0.4 + local * 9, i * 2 + tempo * 0.3, i);
    m.scale.setScalar(0.12 * inteiro);
    m.updateMatrix();
    graos.setMatrixAt(i, m.matrix);
  });
  graos.instanceMatrix.needsUpdate = true;
  graos.visible = inteiro > 0.01;

  m.scale.setScalar(1);
  for (let i = 0; i < ANEIS; i++) {
    desvio(3 - i * PASSO, m.position);
    m.rotation.set(0, 0, i * 1.9 + u.uGiro.value * (i % 2 ? 1.6 : -1));
    m.updateMatrix();
    aneis.setMatrixAt(i, m.matrix);
  }
  aneis.instanceMatrix.needsUpdate = true;
  aneis.material.opacity = passo(0.08, 0.38, local);

  desvio(z - 26, luz.position);
  const cresce = passo(0.1, 0.98, local);
  luz.scale.setScalar(5 + cresce * cresce * 34);
  luz.material.uniforms.uForca.value = cresce * 1.6;
}

export function update({ local, pointer, tempo }) {
  posar(local, pointer, tempo);
  const z = ENTRA - local * MERGULHO;
  tuca.modo('bola');
  tuca.grupo.position.set(pointer.x * 0.18 + Math.sin(tempo * 1.3) * 0.05, Y - 0.34 - pointer.y * 0.1 + Math.sin(tempo * 1.9) * 0.07, z - 4.6 - local * 0.8);
  tuca.grupo.rotation.set(0, 0.4, 0);
  tuca.grupo.scale.setScalar(1);
  tuca.rolar(local * 16 + tempo);
}

export function camera(local) {
  const z = ENTRA - local * MERGULHO;
  return { pos: [0, Y, z], alvo: [0, Y, z - 5] };
}
