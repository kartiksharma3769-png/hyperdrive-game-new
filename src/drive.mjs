// One loop per context. Short voices share immutable decoded buffers.
export function driveMix(ctx) {
  const bus=ctx.createGain(), bed=ctx.createGain(), limiter=ctx.createDynamicsCompressor()
  bus.gain.value=bed.gain.value=0
  limiter.threshold.value=-9
  limiter.ratio.value=5
  limiter.attack.value=.003
  bed.connect(bus).connect(limiter).connect(ctx.destination)
  const clips={}, active=new Set()
  let loop, playing=false, boosting=false, last=-10, lastBurn=-10
  function ramp(param,value,t=.035) {
    param.setTargetAtTime(value,ctx.currentTime,t)
  }
  function play(name,level,rate) {
    if(!clips[name] || !playing || active.size>=10) return
    const s=ctx.createBufferSource(), trim=ctx.createGain()
    s.buffer=clips[name]; s.playbackRate.value=rate
    trim.gain.value=level
    s.connect(trim).connect(bus)
    active.add(s)
    s.onended=()=>{active.delete(s);s.disconnect();trim.disconnect()}
    s.start()
  }
  for(const key of ['drive','burn','bolt']){
    fetch(key+'.wav').then(r=>r.arrayBuffer()).then(b=>ctx.decodeAudioData(b)).then(buffer=>{
      clips[key]=buffer
      if(key==='drive'){
        loop=ctx.createBufferSource();loop.buffer=buffer;loop.loop=true
        loop.connect(bed);loop.start()
      }
    }).catch(()=>{}) // Existing synthesized cues still work offline.
  }
  return {
    bus,
    enable(on){
      playing=on
      ramp(bus.gain,on?1:0,.008)
      if(!on){
        boosting=false
        ramp(bed.gain,0,.01)
        for(const s of active)s.stop(ctx.currentTime+.035)
      }
    },
    fire(gun){
      if(!playing || !clips.bolt)return false
      if(ctx.currentTime-last>.06){
        last=ctx.currentTime
        play('bolt',[.29,.46,.21][gun],[1,.74,1.29][gun]*(1+.028*Math.sin(last*51)))
      }
      return true
    },
    fly(speed,boost,id){
      if(boost && !boosting && ctx.currentTime-lastBurn>.68){
        lastBurn=ctx.currentTime
        play('burn',.55,1+id*.014)
      }
      boosting=boost
      let load=Math.min(1,Math.max(0,speed/800))
      ramp(bed.gain,.065+load*.13+(boost?.055:0),.085)
      if(loop)ramp(loop.playbackRate,.63+id*.027+load*.6+(boost?.18:0),.13)
    }
  }
}
