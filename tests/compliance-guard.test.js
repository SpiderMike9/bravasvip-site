const test=require('node:test'),assert=require('node:assert'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
test('drink-price flyers are not in the public tree or referenced',()=>{
  ['wednesday-night-social-2026-12-02.webp','thirsty-thursday-2026-12-03.webp'].forEach(f=>assert.ok(!fs.existsSync(path.join(root,'assets/flyers',f)),f+' must stay removed'));
  const j=fs.readFileSync(path.join(root,'assets/flyers/flyers.json'),'utf8');
  assert.ok(!/wednesday-night-social-2026-12-02\.webp|thirsty-thursday-2026-12-03\.webp/.test(j));
  assert.ok(!/\$\s?\d+\s*(?:\w+\s+){0,3}(shots?|drinks?|beers?|cocktails?)|(shots?|drinks?|beers?)\s+(?:of\s+\w+\s+)?\$\s?\d+/i.test(j),'flyers.json must not advertise drink prices');
});
