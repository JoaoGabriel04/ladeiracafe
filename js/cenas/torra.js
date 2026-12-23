// inside the roaster: beans tumble around Tuca-bola, embers rise and dodge the mouse
export const clima = { fundo: '#2A1510', nevoa: ['#2A1510', 9, 24], brilho: 0.45, sol: { cor: '#ffb271', forca: 3.2, pos: [3, 2, 5] } };

const CENTRO = 0.7;
let T, tuca, leve, graos, brasas, calor, dados;
const cru = '#b8834a', torrado = '#5a2c16';

// unit coffee bean: flattened ellipsoid, S-shaped groove on the +z face
export function geoGrao(THREE) {
  const g = new THREE.SphereGeometry(1, 36, 20);
  const p = g.attributes.position, cor = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    let z = p.getZ(i), tom = 1;
    if (z > 0) {
      const d = x - 0.13 * Math.sin(y * 3);
      const sulco = Math.exp(-d * d / 0.012) * (1 - y ** 6);
      z = z * 0.65 - sulco * 0.38;
      tom = 1 - sulco * 0.75;
    }
    p.setXYZ(i, x * 0.74, y, z * 0.62);
    cor.set([tom, tom, tom], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cor, 3));
  g.computeVertexNormals();
  return g;
}

export async function init(ctx) {
  T = ctx.THREE; tuca = ctx.tuca; leve = ctx.leve;
  const { grupo } = ctx;

  const n = leve ? 45 : 90;
  graos = new T.InstancedMesh(geoGrao(T), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, emissive: '#8a2a05' }), n);
  graos.frustumCulled = false;
  dados = Array.from({ length: n }, (_, i) => ({
    a: i / n * Math.PI * 2 + Math.random() * 0.4,
    r: 0.82 + Math.random() * 0.38,
    z: (Math.random() - 0.5) * 0.9,
    s: 0.065 + Math.random() * 0.035,
    v: 0.25 + Math.random() * 0.25,
    giro: Math.random() * 6,
  }));

  // roaster drum: two metal rims
  const aro = new T.TorusGeometry(1.38, 0.025, 8, 96);
  const metal = new T.MeshStandardMaterial({ color: '#8a5a3c', metalness: 0.8, roughness: 0.35 });
  const tambor = new T.Group();
  for (const z of [-0.55, -1.1]) {
    const m = new T.Mesh(aro, metal);
    m.position.set(0, CENTRO, z);
    tambor.add(m);
  }
  tambor.scale.set(leve ? 0.68 : 1, leve ? 0.68 : 1, 1);
  tambor.position.y = leve ? CENTRO * 0.32 : 0;

  calor = new T.Mesh(new T.PlaneGeometry(7, 7), new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { uForca: { value: 0 }, uCor: { value: new T.Color('#F26A1B') } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `uniform float uForca; uniform vec3 uCor; varying vec2 vUv;
      void main(){ float d = length(vUv - .5) * 2.; gl_FragColor = vec4(uCor, pow(max(1. - d, 0.), 2.2) * uForca);
      #include <colorspace_fragment>
      }`,
  }));
  calor.position.set(0, CENTRO - 0.2, -1.6);

  const q = leve ? 350 : 700;
  const pos = new Float32Array(q * 3).map(() => Math.random());
  const geo = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(pos, 3));
  brasas = new T.Points(geo, new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { uSobe: { value: 0 }, uTemp: { value: 0 }, uAlt: { value: 800 }, uMouse: { value: new T.Vector2() }, uEsq: { value: leve ? 1 : 0.4 } },
    vertexShader: `uniform float uSobe, uTemp, uAlt, uEsq; uniform vec2 uMouse; varying float vA; varying float vQ;
      void main(){
        float h = fract(position.y + uSobe * (.5 + position.z));
        vec3 p = vec3((position.x - .5) * 7. + sin(h * 9. + position.z * 30.) * .18, h * 5. - 1.8, (position.z - .6) * 3.);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        vec2 aspecto = vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.);
        vec2 d = (gl_Position.xy / gl_Position.w - uMouse) * aspecto;
        float l = length(d);
        gl_Position.xy += d / max(l, .001) * smoothstep(.4, 0., l) * .18 / aspecto * gl_Position.w;
        gl_PointSize = (.025 + .05 * position.z * position.x) * (1. + uTemp * .6) * uAlt / -mv.z;
        vA = smoothstep(0., .15, h) * (1. - h) * (.6 + uTemp) * (gl_Position.x < 0. ? uEsq : 1.);
        vQ = position.x * (1. - h);
      }`,
    fragmentShader: `varying float vA; varying float vQ;
      void main(){ float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard;
        vec3 c = mix(vec3(.9,.13,.01), vec3(1.,.62,.16), vQ);
        gl_FragColor = vec4(c, (1. - d * d) * vA);
      #include <colorspace_fragment>
      }`,
  }));
  brasas.frustumCulled = false;
  const tam = new T.Vector2();
  brasas.onBeforeRender = r => { brasas.material.uniforms.uAlt.value = r.getDrawingBufferSize(tam).y; };

  grupo.add(calor, tambor, graos, brasas);
  posar(0, { x: 0, y: 0 }, 0);
}

function posar(local, pointer, tempo) {
  const m = new T.Object3D(), k = leve ? 0.68 : 1;
  dados.forEach((d, i) => {
    const a = d.a + tempo * d.v + local * 5;
    // beans tumble: a little faster and higher as the drum heats up
    const r = d.r * k * (1 + Math.sin(a * 3 + d.giro) * 0.05 * (1 + local));
    m.position.set(Math.cos(a) * r, CENTRO + Math.sin(a) * r * 0.92, d.z + Math.sin(a + d.giro) * 0.15);
    m.rotation.set(d.giro + tempo * d.v * 2 + local * 7, d.giro * 2 + tempo * d.v, a);
    m.scale.setScalar(d.s * (leve ? 0.85 : 1));
    m.updateMatrix();
    graos.setMatrixAt(i, m.matrix);
  });
  graos.instanceMatrix.needsUpdate = true;
  graos.material.color.set(cru).lerp(new T.Color(torrado), local);
  graos.material.emissiveIntensity = 0.08 + local * 0.35;
  calor.material.uniforms.uForca.value = 0.12 + local * 0.45 + Math.sin(tempo * 3) * 0.02;
  const u = brasas.material.uniforms;
  u.uSobe.value = tempo * 0.09 + local * 0.7;
  u.uTemp.value = local;
  u.uMouse.value.set(pointer.x, -pointer.y);
}

export function update({ local, pointer, tempo }) {
  posar(local, pointer, tempo);
  tuca.modo('bola');
  tuca.grupo.position.set(pointer.x * 0.06, CENTRO - 0.34 + Math.sin(tempo * 2.3) * 0.06, 0);
  tuca.grupo.rotation.set(0, 0.6, 0);
  tuca.grupo.scale.setScalar(1);
  tuca.rolar(local * 6 + tempo * 0.5);
}

export function camera(local) { return { pos: [0, 0.95, 5.3 - local * 0.7], alvo: [0, CENTRO, 0] }; }
