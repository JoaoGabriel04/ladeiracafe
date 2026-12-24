import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import Lenis from 'lenis';
import { criarTuca } from './tuca.js';

const IDS = ['cafezal', 'ladeira', 'torra', 'moagem', 'xicara'];
const DESNIVEL = 60;   // world distance between scenes
const DURACAO = [6, 6, 4, 9.5, 6];   // seconds: the fastest each scene can play, however hard the wheel is spun
const PASSAGEM = 1.1;  // seconds the change of scene takes, never tied to the scroll
// files that exist in ativos/; anything else falls back to a placeholder
const PRONTOS = new Set(['paisagem.webp', 'paisagem-p.webp', 'grama.webp', 'terra.webp', 'cafe-1.webp', 'cafe-2.webp', 'cafe-3.webp', 'cafe-4.webp', 'cafe-5.webp', 'cafe-6.webp', 'tuca.glb', 'tuca-bola.glb', 'xicara.glb']);

const $ = s => document.querySelector(s);
const raiz = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const leve = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const mix = THREE.MathUtils.lerp;
const limitar = THREE.MathUtils.clamp;

// the classes js/presa come from the inline script in the page: here it would be too late and the content would flash

/* loading */
let pct = window.pct0 ?? 0, alvoPct = Math.max(0.05, pct);   // carries on from the inline counter
window.pct0 = null;
(function contar() {
  pct = Math.min(alvoPct, pct + Math.max((alvoPct - pct) * 0.08, 0.004));
  $('#pct').textContent = Math.floor(pct * 100) + '%';
  if (pct < 1) return requestAnimationFrame(contar);
  $('#entrada').classList.add('pronta');
  $('#entrada .acoes').hidden = false;
  $('#entrar').focus({ preventScroll: true });
})();

const gerente = new THREE.LoadingManager();
gerente.onProgress = (_, feitos, total) => { alvoPct = Math.max(alvoPct, 0.9 * feitos / total); };
const glbs = new GLTFLoader(gerente).setMeshoptDecoder(MeshoptDecoder);
const texturas = new THREE.TextureLoader(gerente);
const tentar = (nome, abrir) => PRONTOS.has(nome)
  ? abrir().catch(e => { console.error('ativo', nome, e); return null; })
  : Promise.resolve(null);
const carregar = {
  glb: nome => tentar(nome, () => glbs.loadAsync('ativos/' + nome)),
  textura: nome => tentar(nome, async () => {
    const t = await texturas.loadAsync('ativos/' + nome);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }),
};

/* sound: synthesised, no audio file */
let audio;
function ligarSom(ligado) {
  $('#som').setAttribute('aria-pressed', String(ligado));
  $('#som').textContent = ligado ? 'Som ligado' : 'Som desligado';
  if (!ligado) return audio?.suspend();
  if (audio) return audio.resume();
  audio = new AudioContext();
  const volume = audio.createGain();
  volume.gain.value = 0;
  volume.gain.linearRampToValueAtTime(0.03, audio.currentTime + 2);
  volume.connect(audio.destination);
  for (const f of [146.8, 220, 277.2, 330]) {
    const o = audio.createOscillator(), g = audio.createGain(), lfo = audio.createOscillator(), prof = audio.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.value = 0.25; lfo.frequency.value = 0.05 + f / 4000; prof.gain.value = 0.2;
    lfo.connect(prof).connect(g.gain);
    o.connect(g).connect(volume);
    o.start(); lfo.start();
  }
}
$('#som').onclick = () => ligarSom($('#som').getAttribute('aria-pressed') !== 'true');

/* browser bars: Safari copies the page background, Android reads theme-color. Both must match the edges of the scene */
let moldura;
function emoldurar(cor) {
  if (moldura === cor) return;
  moldura = cor;
  raiz.style.backgroundColor = document.body.style.backgroundColor = $('meta[name="theme-color"]').content = cor;
  raiz.style.setProperty('--borda', cor);
}

/* header state works with or without 3D */
let escuro = null;   // set by the 3D loop: the header follows the scene on screen, not the scroll
function cabecalho() {
  const meio = scrollY + 40;
  const escura = escuro ?? [...document.querySelectorAll('.cena.escura')].some(s => meio >= s.offsetTop && meio < s.offsetTop + s.offsetHeight);
  const fim = scrollY + 80 >= $('#depois').offsetTop;
  $('#topo').classList.toggle('claro', escura && !fim);
  $('#dica').classList.toggle('claro', escura && !fim);
  emoldurar(document.body.matches('.presa') ? '#1F3B2C' : escura && !fim ? '#1A0B05' : '#F6EBDD');
  $('#topo').classList.toggle('solido', fim);
  const acabou = scrollY + innerHeight >= $('#depois').offsetTop - 2;   // the descent is over: "skip" gives way to "back to top"
  $('#pular').classList.toggle('fora', acabou);
  $('#subir').classList.toggle('fora', !acabou);
}
addEventListener('scroll', cabecalho, { passive: true });
cabecalho();

let quadro = () => {};
function entrar(comSom) {
  ligarSom(comSom);
  $('#entrada').classList.add('fora');
  document.body.classList.remove('presa');
  cabecalho();
  quadro();
}
$('#entrar').onclick = () => entrar(true);
$('#entrar-mudo').onclick = () => entrar(false);

iniciar().catch(e => {
  console.error(e);
  raiz.classList.add('sem3d');
}).finally(() => { alvoPct = 1; });

async function iniciar() {
  const renderer = new THREE.WebGLRenderer({ canvas: $('#palco'), antialias: !leve });
  let nitidez = Math.min(devicePixelRatio, 1.5), lentos = 0;
  renderer.setPixelRatio(nitidez);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const mundo = new THREE.Scene();
  mundo.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  mundo.background = new THREE.Color();
  mundo.fog = new THREE.Fog(0xffffff, 8, 40);
  // the only lights: adding lights per scene would recompile every shader mid-scroll
  const sol = new THREE.DirectionalLight();
  sol.castShadow = true;
  sol.shadow.mapSize.setScalar(leve ? 1024 : 2048);
  Object.assign(sol.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 });
  sol.shadow.normalBias = 0.02;
  sol.shadow.radius = 3;
  mundo.add(sol, sol.target);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 120);

  const tuca = await criarTuca(carregar);
  const cenas = await Promise.all(IDS.map(async (id, i) => {
    const mod = await import(`./cenas/${id}.js`);
    const grupo = new THREE.Group();
    grupo.position.y = -i * DESNIVEL;
    mundo.add(grupo);
    await mod.init({ THREE, grupo, tuca, carregar, leve });
    return { id, grupo, mod, secao: document.getElementById(id), texto: document.querySelector(`#${id} .texto`) };
  }));

  function medir() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w > 760 ? 35 : 48;
    // the subject sits right of the text on wide screens, above it on phones
    if (w > 760) camera.setViewOffset(w, h, -w * 0.2, 0, w, h);
    else camera.setViewOffset(w, h, 0, h * 0.16, w, h);
  }
  addEventListener('resize', medir);
  medir();

  const ponteiro = { x: 0, y: 0 }, mira = { x: 0, y: 0 };
  if (!leve) addEventListener('pointermove', e => {
    mira.x = e.clientX / innerWidth * 2 - 1;
    mira.y = e.clientY / innerHeight * 2 - 1;
  }, { passive: true });

  let tempo = 0;

  /* pacing: in the descent a gesture only says go on or go back; the site plays each scene whole and carries the page along.
     modo: guiada (descent), indo (gliding to a link), livre (menu and store, ordinary scroll) */
  const escura = i => cenas[i].secao.matches('.escura');
  let indice = 0, cabeca = 0, vel = 0, passagem = null;
  let modo = 'guiada', sentido = 0, pendente = false, mudou = 0, chegou = 0, ultimo = 0, nossa = 0;
  const FIM = cenas.length - 1;
  const menu = () => $('#depois').offsetTop;

  function destino(y) {
    const i = Math.max(cenas.findLastIndex(c => y >= c.secao.offsetTop), 0), { secao } = cenas[i];
    const folga = i === cenas.length - 1 ? innerHeight : 0;
    return { i, local: limitar((y - secao.offsetTop) / (secao.offsetHeight - folga), 0, 1) };
  }

  function avancar(dt) {
    if (calm) { ({ i: indice } = destino(scrollY)); cabeca = 0.5; return; }
    if (modo !== 'guiada') return;
    if (passagem) {
      passagem.t += dt / PASSAGEM;
      if (passagem.t >= 0.5 && !passagem.feita) {
        passagem.feita = true;
        indice = passagem.para;
        cabeca = passagem.em;
        vel = 0;
        pendente = false;
        mudou = performance.now();
      }
      if (passagem.t >= 1) passagem = null;
    } else if (sentido) {
      // left alone, a scene eases a little near its end before the next one
      const solto = pendente || indice === FIM || sentido < 0 || cabeca < 0.8;
      const alvo = sentido * (sentido < 0 ? 1.6 : solto ? 1 : 0.6) / DURACAO[indice];
      vel = mix(vel, alvo, 1 - Math.exp(-5 * dt));
      cabeca = limitar(cabeca + vel * dt, 0, 1);
      if (sentido > 0 && cabeca === 1) {
        if (indice < FIM) passagem = { para: indice + 1, em: 0, t: 0 };
        else { sentido = vel = 0; chegou = performance.now(); }
      } else if (sentido < 0 && cabeca === 0) {
        if (indice) passagem = { para: indice - 1, em: 1, t: 0 };
        else sentido = vel = 0;
      }
    }
    const { secao } = cenas[indice];
    scrollTo(0, secao.offsetTop + cabeca * (secao.offsetHeight - (indice === FIM ? innerHeight : 0)));
    nossa = scrollY;
  }

  function gesto(dir) {
    const agora = performance.now(), novo = agora - ultimo > 250;
    ultimo = agora;
    if (modo !== 'guiada' || passagem) return;
    if (dir > 0 && indice === FIM && cabeca === 1) {
      // the wheel still spinning from before must not skip Tuca's wave
      if (agora - chegou > 2500 || (novo && agora - chegou > 700)) irPara('#cardapio');
    } else if (sentido !== dir) { sentido = dir; pendente = false; mudou = agora; }
    else if (agora - mudou > 900) pendente = true;
  }

  // places the page did not reach by a gesture: links, scrollbar, Home and End keys
  function saltar(i) {
    modo = 'guiada';
    lenis.stop();
    nossa = scrollY;
    sentido = 0;
    passagem = { para: i, em: 0, t: 0.46 };
  }
  function irPara(hash) {
    const el = $(hash), i = cenas.findIndex(c => c.secao === el);
    history.pushState(null, '', hash);
    if (i >= 0) return saltar(i);
    modo = 'indo';
    lenis.start();
    lenis.scrollTo(el, { duration: 1.3, lock: true, force: true, offset: -(parseFloat(getComputedStyle(raiz).scrollPaddingTop) || 0), onComplete: () => { modo = 'livre'; indice = FIM; cabeca = 1; sentido = 0; passagem = null; } });
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
  }
  function vigiar() {
    if (modo === 'guiada' && Math.abs(scrollY - nossa) > 3) {
      if (scrollY > menu() - innerHeight / 2) { modo = 'livre'; lenis.start(); }
      else { const { i } = destino(scrollY); if (i !== indice && !passagem) saltar(i); }
    } else if (modo === 'livre' && scrollY < menu() - innerHeight * 0.35) {
      // climbing out of the menu: settle on the finished cup
      modo = 'indo';
      indice = FIM; cabeca = 1; sentido = 0; passagem = null;
      lenis.scrollTo(menu() - innerHeight, { duration: 0.8, lock: true, force: true, onComplete: () => { modo = 'guiada'; nossa = scrollY; chegou = performance.now(); lenis.stop(); } });
    }
  }

  function ouvir() {
    addEventListener('wheel', e => {
      if (modo === 'livre' || e.ctrlKey) return;
      e.preventDefault();
      if (Math.abs(e.deltaY) > 3) gesto(Math.sign(e.deltaY));
    }, { passive: false });
    let toque = 0;
    addEventListener('touchstart', e => { toque = e.touches[0].clientY; }, { passive: true });
    addEventListener('touchmove', e => {
      const d = toque - e.touches[0].clientY;
      if (modo === 'livre' || e.touches.length > 1) return;   // pinch stays native
      if (e.cancelable) e.preventDefault();
      if (Math.abs(d) > 28) { toque = e.touches[0].clientY; gesto(Math.sign(d)); }
    }, { passive: false });
    addEventListener('keydown', e => {
      if (modo === 'livre' || e.target.closest('input, select, textarea') || (e.key === ' ' && e.target.closest('a, button'))) return;
      const dir = { ArrowDown: 1, PageDown: 1, ' ': e.shiftKey ? -1 : 1, ArrowUp: -1, PageUp: -1 }[e.key];
      if (dir) { e.preventDefault(); gesto(dir); }
    });
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href^="#"]');
      if (!a || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || a.hash.length < 2) return;
      e.preventDefault();
      irPara(a.hash);
    });
  }

  // the change of scene: a circle of the next colour opens from Tuca, then fades
  const cortina = $('#cortina'), tela = new THREE.Vector3();
  function pintarCortina() {
    cortina.style.visibility = passagem ? 'visible' : 'hidden';
    if (!passagem) return;
    const { t, para } = passagem;
    if (t < 0.5) {
      tuca.grupo.getWorldPosition(tela);
      tela.y += 0.35;
      tela.project(camera);
      const abre = THREE.MathUtils.smootherstep(t, 0, 0.48) * 130;
      cortina.style.background = cenas[para].mod.clima.fundo;
      cortina.style.clipPath = `circle(${abre}% at ${(tela.x + 1) * 50}% ${(1 - tela.y) * 50}%)`;
    }
    cortina.style.opacity = 1 - THREE.MathUtils.smoothstep(t, 0.56, 1);
  }

  const alvoSol = new THREE.Vector3();
  function desenhar(dt) {
    tempo += dt;
    const c = cenas[indice], { mod, grupo } = c, k = mod.clima, y0 = grupo.position.y;
    cenas.forEach(o => { o.grupo.visible = o === c; });
    if (tuca.grupo.parent !== grupo) grupo.add(tuca.grupo);
    mod.update({ local: cabeca, pointer: ponteiro, dt: calm ? 0 : dt, tempo: calm ? 0 : tempo, calm });
    tuca.atualizar(calm ? 0 : dt);

    const cam = mod.camera(cabeca);
    camera.position.set(cam.pos[0], cam.pos[1] + y0, cam.pos[2]);
    camera.lookAt(cam.alvo[0], cam.alvo[1] + y0, cam.alvo[2]);
    camera.updateMatrixWorld();

    mundo.background.set(k.fundo);
    mundo.fog.color.set(k.nevoa[0]);
    mundo.fog.near = k.nevoa[1];
    mundo.fog.far = k.nevoa[2];
    mundo.environmentIntensity = k.brilho;
    sol.color.set(k.sol.cor);
    sol.intensity = k.sol.forca;
    const lado = k.sol.alcance ?? 9;   // small scenes get a tighter, sharper shadow
    if (sol.shadow.camera.right !== lado) {
      Object.assign(sol.shadow.camera, { left: -lado, right: lado, top: lado, bottom: -lado });
      sol.shadow.camera.updateProjectionMatrix();
    }
    tuca.grupo.getWorldPosition(alvoSol);
    sol.target.position.copy(alvoSol);
    sol.position.set(...k.sol.pos).setLength(18).add(alvoSol);

    const ultima = indice === cenas.length - 1;
    cenas.forEach((o, i) => {
      const some = ultima ? 1 : 1 - THREE.MathUtils.smoothstep(cabeca, 0.9, 1);
      const surge = i ? THREE.MathUtils.smoothstep(cabeca, 0, 0.08) : 1;
      const op = i !== indice ? 0 : calm ? 1 : Math.min(some, surge);
      o.texto.style.opacity = op;
      o.texto.style.visibility = op < 0.02 ? 'hidden' : 'visible';
    });
    const chao = escura(passagem?.t > 0.14 ? passagem.para : indice);   // the header turns as the circle reaches it
    if (escuro !== chao) { escuro = chao; cabecalho(); }
    pintarCortina();
    renderer.render(mundo, camera);
  }

  // upload everything now so nothing stutters after "Entrar"
  cenas.forEach(c => { c.grupo.visible = true; });
  tuca.grupo.traverse(o => { o.frustumCulled = false; });
  cenas[0].grupo.add(tuca.grupo);
  await renderer.compileAsync(mundo, camera);
  mundo.traverse(o => { if (o.material?.map) renderer.initTexture(o.material.map); });
  // draw every scene once behind the loader: mirrors and shadows only get ready when first drawn
  for (let i = 0; i <= FIM; i++) for (const l of [0.1, 0.2, 0.36, 0.42, 0.7, 1]) {
    indice = i; cabeca = l;
    desenhar(0);
    await new Promise(r => setTimeout(r));
  }
  ({ i: indice, local: cabeca } = destino(scrollY));
  desenhar(0);

  const dica = $('#dica');
  let espera = 0;
  dica.onclick = () => calm ? scrollBy(0, innerHeight) : gesto(1);

  let antes = performance.now(), lenis = null;
  quadro = () => {
    antes = performance.now();
    if (!calm && !lenis) {
      lenis = new Lenis({ lerp: 0.08 });
      nossa = scrollY;
      if (scrollY > menu() - innerHeight / 2) modo = 'livre'; else lenis.stop();
      ouvir();
    }
    renderer.setAnimationLoop(laco);
  };
  function laco(agora) {
    const dt = Math.min((agora - antes) / 1000, 0.1);
    antes = agora;
    // slow computer: trade sharpness for smoothness (longer gaps are a hidden tab, not slowness)
    if (dt > 0.024 && dt < 0.09) lentos++; else if (dt < 0.02) lentos = Math.max(0, lentos - 1);
    if (lentos > 45 && nitidez > 0.8) { lentos = 0; nitidez = Math.max(0.75, nitidez - 0.25); renderer.setPixelRatio(nitidez); medir(); }
    if (lenis) { lenis.raf(agora); vigiar(); }
    raiz.classList.toggle('contando', !calm && modo !== 'livre');   // tells the browser before the touch, even on a busy phone
    const coberto = (calm || modo !== 'guiada') && scrollY >= menu();
    renderer.domElement.style.visibility = coberto ? 'hidden' : '';
    if (coberto) {
      dica.classList.add('fora');
      indice = FIM; cabeca = 1; sentido = 0; passagem = null;
      cortina.style.visibility = 'hidden';
      cenas.forEach(c => { c.texto.style.visibility = 'hidden'; });   // fixed text shows through the footer's slanted top
      return;
    }
    if (leve) { mira.x = Math.sin(agora / 3000) * 0.5; mira.y = Math.cos(agora / 4000) * 0.3; }
    ponteiro.x = mix(ponteiro.x, mira.x, 1 - Math.exp(-2.5 * dt));
    ponteiro.y = mix(ponteiro.y, mira.y, 1 - Math.exp(-2.5 * dt));
    avancar(dt);
    const parado = calm ? scrollY < innerHeight / 2 : modo === 'guiada' && !sentido && !passagem;
    espera = parado ? espera + dt : 0;
    dica.classList.toggle('fora', espera < 0.9);
    desenhar(dt);
  }

  // for checking: ver('torra', 0.5) freezes that exact moment, seguir() resumes, ritmo() tells where the animation is
  window.ver = (id, local, segundos = 1) => {
    renderer.setAnimationLoop(null);
    indice = IDS.indexOf(id); cabeca = local; passagem = null;
    for (let s = 0; s < segundos; s += 1 / 30) desenhar(1 / 30);
  };
  window.ritmo = () => ({ cena: IDS[indice], local: +cabeca.toFixed(3), passagem: passagem && +passagem.t.toFixed(2), modo, sentido, pendente, nitidez, pagina: destino(scrollY) });
  window.seguir = () => quadro();
}
