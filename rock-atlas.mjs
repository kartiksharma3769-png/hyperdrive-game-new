// Offline relief bake. Run node rock-atlas.mjs to refresh the Canvas fallback.
import { spawnSync } from 'node:child_process'
const n=256, out=Buffer.alloc(n*n*4*8)
let seed=711
const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
const grid=Float32Array.from({length:65536},()=>random()*2-1)
const mix=(a,b,t)=>a+(b-a)*t
function noise(x,y){
  let i=Math.floor(x),j=Math.floor(y),k=i+j*256
  x-=i;y-=j
  return mix(mix(grid[k&65535],grid[(k+1)&65535],x*x*(3-2*x)),
    mix(grid[(k+256)&65535],grid[(k+257)&65535],x*x*(3-2*x)),y*y*(3-2*y))
}
for(let s=0;s<8;s++){
  const h=new Float32Array(n*n),craters=Array.from({length:19},()=>[random()*1.4-.7,random()*1.4-.7,.045+random()**2*.24])
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=(i-128)/112,y=(j-128)/(85+s%4*7),u=x+37*s,v=y+21*s
    let d=.79-x*x-y*y+.24*noise(u*3,v*3)+.09*noise(u*8,v*8)+.03*noise(u*31,v*31)
    if(d<=0)continue
    let z=Math.sqrt(d)
    for(let [a,b,r] of craters){
      const q=((a-x)**2+(b-y)**2)/r**2
      if(q<1.45)z+=r*(.13*Math.exp(-15*(q-.91)**2)-.46*Math.max(0,1-q))
    }
    for(let k=4;k<140;k*=2)z+=.47/k**.87*noise(k*u,k*v)
    h[j*n+i]=Math.max(.001,z)
  }
  for(let j=1;j<n-1;j++)for(let i=1;i<n-1;i++){
    const k=i+j*n,z=h[k];if(!z)continue
    const a=(h[k-1]-h[k+1])*46,b=(h[k-n]-h[k+n])*46
    let light=Math.max(0,(-.79*a-.54*b+.18)/Math.hypot(a,b,1))
    for(let d=2;d<=i&&d<=j;d+=d<9?2:5){
      if(h[k-d-Math.round(d*.7)*n]>z+d*.003+.012){light*=.14;break}
    }
    const c=(.72+random()*.36)*(light*174+11*z+5)
    const idx=4*((s%4)*n+i+(j+(s>>2)*n)*4*n)
    out[idx]=Math.min(255,c*.86);out[idx+1]=Math.min(255,c+5);out[idx+2]=Math.min(255,c*1.12+14);out[idx+3]=255
  }
}
const r=spawnSync('ffmpeg',['-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgba','-s','1024x512','-i','-','-quality','89','public/basalt.webp'],{input:out})
if(r.status!==0)throw Error(String(r.stderr))
