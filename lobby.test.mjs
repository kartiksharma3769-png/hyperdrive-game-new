import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {profile,purchase,price,Orbit,settle} from './src/orbit.mjs';
import {graphicsBudget,effectsDefaults,advancedLabels} from './src/game/graphics.ts';
const props={effects:effectsDefaults,bloomEnabled:true,shadowsEnabled:true};
for(const tier of ['LOW','MOBILE_HIGH','HIGH','ULTRA']){
  for(const limited of [false,true]){
    const rich=['HIGH','ULTRA'].includes(tier);
    for(const key of Object.keys(advancedLabels)){
      const enabled=b=>key==='cascades'?b.cascades>1:Boolean(b[key]);
      assert.equal(enabled(graphicsBudget(tier,props,limited)),rich);
      const effects={...effectsDefaults,[key]:false};
      assert.equal(enabled(graphicsBudget(tier,{...props,effects},limited)),false);
    }
  }
}
for(let i=0;i<3;i++){
  const p=profile({credits:199});
  assert.equal(purchase(p,i),false);
  for(let n=0;n<4;n++){
    p.credits=price(n);
    assert(purchase(p,i));
    assert.equal(p.credits,0);
    assert.equal(profile(JSON.parse(JSON.stringify(p))).mods[i],n+1);
  }
  p.credits=1e5;
  assert.equal(purchase(p,i),false);
  assert.equal(p.credits,1e5);
}
const p=profile();
for(let tries=0;tries<2;tries++){
  const g=new Orbit(0,0,p);
  assert(!g.end && g.wave===0 && g.hp===g.max);
  for(let i=0;i<18000&&!g.end;i++)g.tick(1/60,{});
  assert.equal(g.end,'Guardian down');
  assert(!settle(g,p).win);
  assert.equal(settle(g,p),undefined);
  assert.equal(p.cleared,0);
}
const notices=readFileSync('public/third-party.txt','utf8');
for(const name of ['react','react-dom','scheduler','three'])
  assert(notices.includes(readFileSync('node_modules/'+name+'/LICENSE','utf8')));
console.log('Graphics switches, loadout limits, replay reset, licence coverage passed');
