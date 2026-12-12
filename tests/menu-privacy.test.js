const test=require('node:test'),assert=require('node:assert'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
const walk=d=>fs.readdirSync(d).flatMap(f=>{if(['.git','node_modules','dist'].includes(f))return[];const p=path.join(d,f);return fs.statSync(p).isDirectory()?walk(p):[p];});
test('public menu page shows no drink prices or bundle pricing',()=>{
  const h=fs.readFileSync(path.join(root,'menu/index.html'),'utf8');
  assert.ok(!/class="cost"|class="ark-price"|ark-options/.test(h),'no price markup');
  const main=h.slice(h.indexOf('<main'),h.indexOf('</main>'));
  assert.ok(!/\$\s?\d|\b\d{1,2}\s*\/\s*\d{1,2}\b/.test(main.replace(/<[^>]+>/g,' ')),'no price-like text');
});
test('no printable/downloadable menu or price list file is in the public tree',()=>{
  walk(root).map(f=>path.relative(root,f)).filter(f=>!f.startsWith('tests/')&&!f.startsWith('docs/')&&!f.startsWith('scripts/')).forEach(f=>{
    assert.ok(!/menu.*\.(pdf|json|csv|xlsx|docx|png|jpe?g|webp)$/i.test(f)&&!/price-?list|beverage-?list/i.test(f),'price-list-like file: '+f);
  });
});
