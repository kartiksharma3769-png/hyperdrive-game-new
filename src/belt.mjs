// Distant belt uses camera-relative directions at several depths, never HUD coordinates.
const field=Array.from({length:1060},(_,i)=>{
  const z=1-2*(i+.5)/1060, radial=Math.sqrt(1-z*z), phi=i*2.399963
  return {x:radial*Math.cos(phi),y:radial*Math.sin(phi),z,depth:5500+(i*3979%11800),
    size:1.4+((i*631%971)/971)**5*22,spin:i*2.71}
})
export function backdropRocks(g,low){
  if(g.duel||!g.orbital)return
  const f=g.flight, [ox,oy,oz]=f.origin, [a,b,c]=f.forward,
    [rx,ry,rz]=f.right,[ux,uy,uz]=f.up, scale=623.54*f.zoom
  const start=g.rocks.findIndex(r=>r.far)
  if(start>=0)g.rocks.length=start
  for(let i=0;i<field.length;i+=low?2:1){
    const p=field[i],k=1/p.depth
    const x=p.x-.24*Math.sin(ox*k*4),y=p.y-.24*Math.sin(oy*k*4),z=p.z-.24*Math.sin(oz*k*4)
    const d=x*a+y*b+z*c
    if(d<.38)continue
    const dx=scale*(rx*x+ry*y+rz*z)/d,dy=360-scale*(ux*x+uy*y+uz*z)/d
    if(Math.abs(dx)>688||dy< -46||dy>766)continue
    g.rocks.push({x:dx,y:dy,r:p.size*f.zoom/d,spin:p.spin+g.time*.017,variant:i%8,far:true,d:p.depth,z:d})
  }
}
