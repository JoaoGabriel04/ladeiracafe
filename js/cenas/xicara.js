// the cup: Tuca falls in, splashes and swims in circles
import { Reflector } from 'three/addons/objects/Reflector.js';

export const clima = { fundo: '#F6EBDD', nevoa: ['#F6EBDD', 20, 60], brilho: 0.5, sol: { cor: '#ffe3bd', forca: 3.3, pos: [-5, 5, 1.2], alcance: 2.6 } };

// measured on ativos/xicara.glb (units before the phone scale)
const ALTURA_CAFE = 1.05;                 // coffee surface height
const RAIO_CAFE = 0.83;                   // coffee surface radius
const CENTRO_CAFE = [-0.05, 0.02];        // x, z, if the GLB cup is off centre (handle)
const LARGURA_GLB = 2.75;                 // GLB is fitted to this width, base at y = 0
const ESCALA_TUCA = 0.75, AFUNDA = 0.46;  // Tuca size in the cup, fraction of him under the coffee
const QUEDA = 0.35;                       // local at which he hits the coffee

let T, tuca, leve, mesa, cafe, gotas, vapor, k, ondas;

const passo = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

// lathe with one colour per profile point
function torno(pontos) {
  const g = new T.LatheGeometry(pontos.map(([r, y]) => new T.Vector2(r, y)), leve ? 48 : 80);
  const n = pontos.length, cor = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < g.attributes.position.count; i++) new T.Color(pontos[i % n][2]).toArray(cor, i * 3);
  g.setAttribute('color', new T.BufferAttribute(cor, 3));
  return new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, side: T.DoubleSide }));
}

function provisoria() {
  const v = '#1F3B2C', c = '#FBF5EA', o = '#C98B4B';
  const x = new T.Group();
  const pires = torno([[0, 0, v], [0.75, 0, v], [1.2, 0.07, v], [1.38, 0.17, v], [1.36, 0.2, o], [1.3, 0.19, c], [0.8, 0.09, c], [0, 0.09, c]]);
  const copo = torno([[0, 0.09, v], [0.56, 0.09, v], [0.66, 0.16, v], [0.84, 0.4, v], [0.95, 0.75, v], [0.99, 1.05, v], [0.975, 1.08, o], [0.93, 1.08, o], [0.915, 1.05, c], [0.89, 0.85, c], [0.76, 0.4, c], [0, 0.25, c]]);
  const asa = new T.Mesh(new T.TorusGeometry(0.29, 0.075, 12, 32, Math.PI * 1.25), new T.MeshStandardMaterial({ color: v, roughness: 0.22 }));
  asa.rotation.z = -Math.PI * 0.625;
  asa.position.set(1.0, 0.68, 0);
  const suporte = new T.Group();
  suporte.add(asa);
  suporte.rotation.y = 0.35;
  x.add(pires, copo, suporte);
  return x;
}

// real liquid: lit by the sun, shaded by the cup and by Tuca, mirroring what is above it
function liquido() {
  ondas = {
    uTempo: { value: 0 }, uImpacto: { value: 0 }, uNada: { value: 0 }, uTuca: { value: new T.Vector2() }, uR: { value: RAIO_CAFE },
    uEspelho: { value: null }, uMatriz: { value: new T.Matrix4() }, uTemEspelho: { value: 0 },
  };
  const m = new T.MeshPhysicalMaterial({ roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, ondas);
    const altura = `
      uniform float uTempo, uImpacto, uNada, uR; uniform vec2 uTuca; varying vec2 vP;
      float altura(vec2 p){
        float r = length(p), d = distance(p, uTuca);
        float o = sin(p.x * 7. + uTempo * 1.7) * sin(p.y * 6. - uTempo * 1.3) * .35;
        o += sin(r * 24. - uImpacto * 30.) * sin(clamp(uImpacto, 0., 1.) * 3.14159) * 2.2;
        o += sin(d * 30. - uTempo * 5.) * exp(-d * 5.) * uNada * 1.1;
        return o * .012 * (1. - smoothstep(.85, 1., r / uR));
      }`;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${altura}\nuniform mat4 uMatriz; varying vec4 vEspelho;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = position; vP = position.xz; vEspelho = uMatriz * vec4(position, 1.); transformed.y += altura(vP);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${altura}
        uniform sampler2D uEspelho; uniform float uTemEspelho; uniform mat3 normalMatrix; varying vec4 vEspelho;
        float acaso(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float ruido(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
          return mix(mix(acaso(i), acaso(i + vec2(1, 0)), f.x), mix(acaso(i + vec2(0, 1)), acaso(i + vec2(1, 1)), f.x), f.y); }
        float nuvem(vec2 p){ return ruido(p) * .5 + ruido(p * 2.1 + 3.) * .28 + ruido(p * 4.3 + 7.) * .14 + ruido(p * 9.1) * .08; }`)
      .replace('#include <color_fragment>', `
        float r = length(vP) / uR, giro = r * 2.6 - uTempo * .12;
        vec2 q = mat2(cos(giro), -sin(giro), sin(giro), cos(giro)) * vP * 3.2;
        float veio = nuvem(q + nuvem(q * 1.6) * 1.7);
        float crema = clamp(smoothstep(.62, .97, r + (veio - .5) * .55) + smoothstep(.56, .74, veio) * .4, 0., 1.);
        crema *= .82 + .18 * ruido(vP * 95.);
        diffuseColor.rgb = mix(vec3(.018, .006, .002), vec3(.36, .165, .055), crema);
        diffuseColor.rgb *= 1. - .55 * smoothstep(.9, 1., r);
        diffuseColor.rgb *= 1. - .7 * uNada * smoothstep(.34, .16, distance(vP, uTuca));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .55, crema);')
      .replace('#include <normal_fragment_maps>', `
        float h0 = altura(vP);
        vec3 nOnda = normalize(vec3((h0 - altura(vP + vec2(.006, 0.))) / .006, 1., (h0 - altura(vP + vec2(0., .006))) / .006));
        normal = normalize(normalMatrix * nOnda);`)
      .replace('#include <clearcoat_normal_fragment_maps>', 'clearcoatNormal = normal;')
      .replace('#include <opaque_fragment>', `
        if (uTemEspelho > .5) {
          vec3 visto = texture2D(uEspelho, vEspelho.xy / vEspelho.w + nOnda.xz * .09).rgb;
          float raso = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.);
          outgoingLight = mix(outgoingLight, visto, (.24 + .6 * raso) * (1. - crema * .6));
        }
        #include <opaque_fragment>`);
  };
  return m;
}

// draws the scene mirrored by the coffee surface into a small picture the liquid reads
function refletir() {
  const espelho = new Reflector(new T.PlaneGeometry(2, 2), { textureWidth: 512, textureHeight: 512, clipBias: 0.002 });
  espelho.rotation.x = -Math.PI / 2;
  espelho.visible = false;
  cafe.add(espelho);
  ondas.uEspelho.value = espelho.getRenderTarget().texture;
  ondas.uTemEspelho.value = 1;
  const volta = new T.Matrix4();
  cafe.onBeforeRender = (renderer, scene, camera) => {
    cafe.visible = vapor.visible = false;
    scene.background.set('#2a1509');   // a cream room would turn the coffee grey
    espelho.onBeforeRender(renderer, scene, camera);
    scene.background.set(clima.fundo);
    cafe.visible = vapor.visible = true;
    espelho.visible = false;
    // the mirror's matrix expects its own local points; ours are the coffee's
    ondas.uMatriz.value.copy(espelho.material.uniforms.textureMatrix.value).multiply(volta.copy(espelho.matrix).invert());
  };
}

export async function init(ctx) {
  T = ctx.THREE; tuca = ctx.tuca; leve = ctx.leve;
  k = leve ? 0.7 : 1;
  mesa = new T.Group();
  mesa.scale.setScalar(k);

  const glb = await ctx.carregar.glb('xicara.glb');
  if (glb) {
    const caixa = new T.Box3().setFromObject(glb.scene);
    const t = caixa.getSize(new T.Vector3()), c = caixa.getCenter(new T.Vector3());
    const e = LARGURA_GLB / Math.max(t.x, t.z);
    glb.scene.scale.multiplyScalar(e);
    glb.scene.position.set(-c.x * e, -caixa.min.y * e, -c.z * e);
    const giro = new T.Group();
    giro.rotation.y = -1.22;   // handle to the right
    giro.add(glb.scene);
    glb.scene.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    mesa.add(giro);
  } else mesa.add(provisoria());

  const sombra = new T.Mesh(new T.PlaneGeometry(4.2, 4.2), new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uCor: { value: new T.Color('#5a3a24') } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `uniform vec3 uCor; varying vec2 vUv;
      void main(){ gl_FragColor = vec4(uCor, smoothstep(1., .45, length(vUv - .5) * 2.) * .32);
      #include <colorspace_fragment>
      }`,
  }));
  sombra.rotation.x = -Math.PI / 2;
  sombra.position.set(0.15, -0.01, 0.05);

  const disco = new T.RingGeometry(0.001, RAIO_CAFE, leve ? 48 : 72, leve ? 16 : 28);
  disco.rotateX(-Math.PI / 2);
  cafe = new T.Mesh(disco, liquido());
  cafe.receiveShadow = true;
  if (!leve) refletir();
  cafe.position.set(CENTRO_CAFE[0], ALTURA_CAFE, CENTRO_CAFE[1]);

  const nGotas = leve ? 30 : 60;
  gotas = new T.InstancedMesh(new T.SphereGeometry(0.035, 8, 6), new T.MeshStandardMaterial({ color: '#3b1a0a', roughness: 0.15 }), nGotas);
  gotas.frustumCulled = false;

  const nVapor = leve ? 30 : 60;
  const sementes = new Float32Array(nVapor * 3).map(() => Math.random());
  vapor = new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(sementes, 3)), new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTempo: { value: 0 }, uForca: { value: 0 }, uAlt: { value: 800 }, uK: { value: k }, uCor: { value: new T.Color('#e4d2c0') } },
    vertexShader: `uniform float uTempo, uAlt, uK; varying float vA;
      void main(){
        float h = fract(position.y + uTempo * (.07 + position.z * .05));
        vec3 p = vec3((position.x - .5) * .9 + sin(h * 6. + position.z * 9. + uTempo * .6) * .17 * h, ${ALTURA_CAFE} + .1 + h * 1.5, -.25 + (position.z - .5) * .5);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (.22 + h * .45) * uK * uAlt / -mv.z;
        vA = smoothstep(0., .2, h) * (1. - h);
      }`,
    fragmentShader: `uniform float uForca; uniform vec3 uCor; varying float vA;
      void main(){ float d = length(gl_PointCoord - .5) * 2.;
        gl_FragColor = vec4(uCor, smoothstep(1., 0., d) * vA * uForca * .3);
      #include <colorspace_fragment>
      }`,
  }));
  vapor.frustumCulled = false;
  const tam = new T.Vector2();
  vapor.onBeforeRender = r => { vapor.material.uniforms.uAlt.value = r.getDrawingBufferSize(tam).y; };

  const chao = new T.Mesh(new T.PlaneGeometry(12, 12).rotateX(-Math.PI / 2), new T.ShadowMaterial({ color: '#4a2c18', opacity: 0.3, depthWrite: false }));
  chao.position.y = -0.005;
  chao.receiveShadow = true;
  gotas.castShadow = true;

  mesa.add(chao, sombra, cafe, gotas, vapor);
  ctx.grupo.add(mesa);
  cena(0, 0);
}

// at the end he stops in the middle, turns to the visitor and waves
const fim = local => passo(0.74, 0.9, local);

// sets the whole scene for a moment and returns where Tuca is (cup units)
function cena(local, tempo) {
  const depois = passo(QUEDA, QUEDA + 0.17, local);
  const a = 1.9 + (local - QUEDA) * 4 + tempo * 0.7;
  const raio = 0.4 * passo(QUEDA, 0.6, local) * (1 - fim(local));
  const x = CENTRO_CAFE[0] + Math.cos(a) * raio, z = CENTRO_CAFE[1] + Math.sin(a) * raio;

  const u = ondas;
  u.uTempo.value = tempo;
  u.uImpacto.value = (local - QUEDA) / 0.3;
  u.uNada.value = depois;
  u.uTuca.value.set(x - CENTRO_CAFE[0], z - CENTRO_CAFE[1]);
  vapor.material.uniforms.uTempo.value = tempo + local * 3;
  vapor.material.uniforms.uForca.value = 0.5 + 0.5 * passo(0.3, 0.7, local);

  const s = (local - QUEDA) / 0.2, m = new T.Object3D();
  gotas.visible = s > 0 && s < 1;
  if (gotas.visible) {
    for (let i = 0; i < gotas.count; i++) {
      const ang = i * 2.4, f = (i * 0.618) % 1, alcance = (0.3 + f * 0.75) * s;
      m.position.set(CENTRO_CAFE[0] + Math.cos(ang) * alcance, ALTURA_CAFE + 4 * s * (1 - s) * (0.3 + ((i * 0.37) % 1) * 0.8), CENTRO_CAFE[1] + Math.sin(ang) * alcance);
      m.scale.setScalar((0.5 + f) * (1 - s * 0.5));
      m.updateMatrix();
      gotas.setMatrixAt(i, m.matrix);
    }
    gotas.instanceMatrix.needsUpdate = true;
  }
  return { x, z, a, depois };
}

export function update({ local, tempo }) {
  const { x, z, a, depois } = cena(local, tempo);
  const g = tuca.grupo;
  if (local < QUEDA) {
    const q = local / QUEDA;
    tuca.modo('bola');
    // ball centre goes from above the screen edge down into the coffee
    const y = ALTURA_CAFE + (1 - q * q) * 1.55 - 0.34 * ESCALA_TUCA;
    g.position.set(CENTRO_CAFE[0], y, CENTRO_CAFE[1]).multiplyScalar(k);
    g.rotation.set(0, 0.5, 0);
    tuca.rolar(local * 9);
  } else {
    const f = fim(local);
    tuca.modo(f > 0.6 ? 'acenar' : 'nadar');
    const y = ALTURA_CAFE - (AFUNDA - 0.2 * f) * ESCALA_TUCA - (1 - depois) * 0.3 + Math.sin(tempo * 3) * 0.015;
    g.position.set(x, y, z).multiplyScalar(k);
    // heading follows the circle
    g.rotation.set(-0.42 * f, Math.atan2(Math.sin(-a), Math.cos(-a)) * (1 - f), 0);
  }
  g.scale.setScalar(ESCALA_TUCA * k);
}

export function camera(local) {
  const alvo = leve ? 0.6 : 0.8;
  return { pos: [0, alvo + 4.2 - local * 0.6, 3.9 - local * 0.1], alvo: [0, alvo, 0] };
}
