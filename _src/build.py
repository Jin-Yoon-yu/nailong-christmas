from pathlib import Path
import base64

root = Path(__file__).resolve().parent
template = (root / 'template.html').read_text(encoding='utf-8')
styles = (root / 'styles.css').read_text(encoding='utf-8')
script = (root / 'app.js').read_text(encoding='utf-8')
sprite = base64.b64encode((root / 'nailong-sprite.png').read_bytes()).decode('ascii')
styles = styles.replace('__NAILONG_SPRITE__', sprite)
html = template.replace('/*__CSS__*/', styles).replace('/*__JS__*/', script)
out = root.parent / 'index.html'
out.write_text(html, encoding='utf-8')
print(f'built {out} ({len(html):,} bytes)')
