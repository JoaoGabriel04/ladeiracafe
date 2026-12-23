import * as THREE from 'three';

// Tuca faces +z, stands on y = 0 and is 1 unit tall; the ball rolls along his own +z.
export const RAIO = 0.34;
const PASSADA = 0.182;   // ground covered by one walk cycle, measured on the model's feet
const CLIPES = { acenar: /wave/i, andar: /walk/i, nadar: /swim/i };

function ajustar(obj, alvo, eixo) {
  obj.updateMatrixWorld(true);   // the skeleton must be placed before measuring
  const caixa = new THREE.Box3().setFromObject(obj);
  const t = caixa.getSize(new THREE.Vector3());
  const k = alvo / (eixo === 'y' ? t.y : Math.max(t.x, t.y, t.z));
  const c = caixa.getCenter(new THREE.Vector3());
  const fora = new THREE.Group();
  obj.position.set(-c.x, eixo === 'y' ? -caixa.min.y : -c.y, -c.z);
  fora.scale.setScalar(k);
  fora.add(obj);
  return fora;
}

function provisorio() {
  const cor = new THREE.MeshStandardMaterial({ color: 0xC98B4B, roughness: 0.7 });
  const escuro = new THREE.MeshStandardMaterial({ color: 0x2A1510 });
  const pe = new THREE.Group();
  const corpo = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.42, 8, 24), cor);
  corpo.position.y = 0.5;
  pe.add(corpo);
  for (const x of [-0.1, 0.1]) {
    const olho = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 12), escuro);
    olho.position.set(x, 0.72, 0.25);
    pe.add(olho);
  }
  const bola = new THREE.Group();
  bola.add(new THREE.Mesh(new THREE.SphereGeometry(RAIO, 32, 24), cor));
  for (const a of [-0.5, 0, 0.5]) {
    const sulco = new THREE.Mesh(new THREE.TorusGeometry(RAIO * Math.cos(a), 0.012, 8, 48), escuro);
    sulco.rotation.y = Math.PI / 2;
    sulco.position.x = RAIO * Math.sin(a);
    bola.add(sulco);
  }
  return { pe, bola };
}

export async function criarTuca(carregar) {
  const [gPe, gBola] = await Promise.all([carregar.glb('tuca.glb'), carregar.glb('tuca-bola.glb')]);
  const prov = provisorio();
  const pe = gPe ? ajustar(gPe.scene, 1, 'y') : prov.pe;
  const bola = gBola ? ajustar(gBola.scene, RAIO * 2) : prov.bola;
  bola.position.y = RAIO;

  const grupo = new THREE.Group();
  grupo.add(pe, bola);
  const mixer = gPe && new THREE.AnimationMixer(gPe.scene);
  const acoes = {};
  if (mixer) for (const [nome, re] of Object.entries(CLIPES)) {
    const clipe = gPe.animations.find(c => re.test(c.name));
    if (clipe) acoes[nome] = mixer.clipAction(clipe);
  }
  grupo.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  let atual, acao;
  const tuca = {
    grupo,
    modo(nome) {
      if (nome === atual) return;
      atual = nome;
      bola.visible = nome === 'bola';
      pe.visible = !bola.visible;
      const nova = acoes[nome];
      if (nova && nova !== acao) {
        nova.reset().fadeIn(0.25).play();
        acao?.fadeOut(0.25);
        acao = nova;
      }
    },
    // absolute distance, so scrolling back unrolls him
    rolar(distancia) { bola.rotation.x = distancia / RAIO; },
    // steps follow the ground covered, so the feet never slide; walking back plays it backwards
    andar(distancia) { if (acoes.andar) { acoes.andar.timeScale = 0; acoes.andar.time = (distancia / PASSADA) % 1 * acoes.andar.getClip().duration; } },
    atualizar(dt) { mixer?.update(dt); },
  };
  tuca.modo('acenar');
  return tuca;
}
