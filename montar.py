"""Paste partes/*.html into index.html, between the markers."""
import pathlib, re
p = pathlib.Path(__file__).parent
i = p / 'index.html'
s = i.read_text(encoding='utf-8')
ler = lambda n: (p / 'partes' / f'{n}.html').read_text(encoding='utf-8').strip()
loja, rodape = ler('loja').split('<footer', 1)
for n, parte in {'cardapio': ler('cardapio'), 'loja': loja.strip(), 'rodape': '<footer' + rodape}.items():
    s, k = re.subn(rf'(<!-- parte:{n} -->).*?(<!-- fim:{n} -->)', lambda m: f'{m[1]}\n{parte}\n{m[2]}', s, flags=re.S)
    assert k == 1, n
i.write_text(s, encoding='utf-8', newline='\n')
