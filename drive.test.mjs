import assert from 'node:assert/strict'
import fs from 'node:fs'
import {driveMix} from './src/drive.mjs'
const starts=[],stops=[]
const param=()=>({setTargetAtTime(value){assert(Number.isFinite(value));this.value=value}})
const node=()=>({gain:param(),connect(n){return n},disconnect(){}})
const ctx={currentTime:0,createGain:node,createDynamicsCompressor:()=>({...node(),threshold:param(),ratio:param(),attack:param()}),
  createBufferSource:()=>({...node(),playbackRate:param(),start(){starts.push(this)},stop(){stops.push(this)}}),
  decodeAudioData:async b=>b}
const oldFetch=globalThis.fetch
globalThis.fetch=async name=>({arrayBuffer:async()=>fs.readFileSync('public/'+name)})
const mix=driveMix(ctx)
await new Promise(resolve=>setImmediate(resolve))
globalThis.fetch=oldFetch
mix.enable(true)
for(let i=0;i<90;i++){
  ctx.currentTime=i/60
  mix.fly(730,true,4)
}
assert.equal(starts.length,2)
assert(starts[0].loop)
mix.fire(1)
mix.fire(1)
assert.equal(starts.length,3)
for(const s of starts){
  assert.equal(s.buffer.toString('ascii',0,4),'RIFF')
  assert.equal(s.buffer.readUInt32LE(24),24000)
  assert(s.buffer.length>30000)
}
mix.enable(false)
assert.equal(stops.length,2)
assert.equal(mix.bus.gain.value,0)
assert.equal(mix.fire(0),false)
console.log('Audio loop, boost onset, rate limit and mute passed')
