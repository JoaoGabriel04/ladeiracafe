const secao = document.querySelector('#cardapio');
if (secao) {
  const faixa = secao.querySelector('.cd-abas');
  const abas = [...faixa.querySelectorAll('[role=tab]')];
  const paineis = abas.map(a => document.getElementById(a.getAttribute('aria-controls')));
  const estreito = matchMedia('(max-width:760px)');
  const orientar = () => faixa.setAttribute('aria-orientation', estreito.matches ? 'horizontal' : 'vertical');
  estreito.addEventListener('change', orientar);
  orientar();

  function ativar(i) {
    abas.forEach((a, n) => {
      a.setAttribute('aria-selected', n === i);
      a.tabIndex = n === i ? 0 : -1;
      paineis[n].hidden = n !== i;
    });
    // scrolls only the strip: scrollIntoView would also move the page
    const a = abas[i];
    faixa.scrollTo({ left: a.offsetLeft - (faixa.clientWidth - a.offsetWidth) / 2 });
  }

  paineis.forEach((p, i) => {
    p.setAttribute('role', 'tabpanel');
    p.setAttribute('aria-labelledby', abas[i].id);
    p.tabIndex = 0;
  });
  abas.forEach((a, i) => a.addEventListener('click', () => ativar(i)));
  faixa.addEventListener('keydown', e => {
    const i = abas.indexOf(e.target), n = abas.length;
    const [antes, depois] = estreito.matches ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
    const j = { [antes]: (i - 1 + n) % n, [depois]: (i + 1) % n, Home: 0, End: n - 1 }[e.key];
    if (i < 0 || j === undefined) return;
    e.preventDefault();
    abas[j].focus();
    ativar(j);
  });
  // own flag, not html.js: if main.js fails, the menu still works or stays a full list
  secao.classList.add('cd-pronto');
  ativar(0);
}
