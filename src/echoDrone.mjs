// Small software-rendered comms hologram, also available without WebGL.
const faces=[]
function shell(cx,cy,cz,rx,ry,rz,n,m,color) {
  const vertex=(i,j)=>{
    const a=i*2*Math.PI/n, b=Math.PI*(j/m-.5)
    return [cx+rx*Math.cos(b)*Math.cos(a),cy+ry*Math.sin(b),cz+rz*Math.cos(b)*Math.sin(a)]
  }
  for(let i=0;i<n;i++)for(let j=0;j<m;j++)
    faces.push({points:[vertex(i,j),vertex(i+1,j),vertex(i+1,j+1),vertex(i,j+1)],color})
}
shell(0,0,0,50,42,44,14,9,[105,171,202])
shell(0,0,29,44,29,23,14,7,[12,33,54])
shell(0,0,48,16,16,8,14,5,[18,194,237])
shell(0,0,54,9,9,5,10,5,[181,255,255])
for(const side of [-1,1]){
  shell(side*51,-7,-5,12,40,29,8,6,[215,226,245])
  shell(side*52,0,15,7,15,11,7,4,[255,153,42])
  shell(side*33,31,-14,12,23,12,7,4,[55,99,134])
}
export function drone(canvas,t) {
  const c=canvas.getContext('2d')
  const yaw=-.24+.36*Math.sin(t*1.35),pitch=.18*Math.cos(t*1.8)
  const rotate=([x,y,z])=>{
    const u=x*Math.cos(yaw)+z*Math.sin(yaw),v=z*Math.cos(yaw)-x*Math.sin(yaw)
    return [u,y*Math.cos(pitch)-v*Math.sin(pitch),v*Math.cos(pitch)+y*Math.sin(pitch)]
  }
  const order=faces.map(f=>{
    const p=f.points.map(rotate)
    return {p,z:p.reduce((s,a)=>s+a[2],0),color:f.color}
  }).sort((a,b)=>a.z-b.z)
  c.clearRect(0,0,400,360)
  c.save()
  c.translate(200,175+12*Math.sin(2*t))
  for(const {p,color} of order){
    const [a,b,d]=p
    const u=b.map((v,i)=>v-a[i]),v=d.map((x,i)=>x-a[i])
    const x=u[1]*v[2]-u[2]*v[1],y=u[2]*v[0]-u[0]*v[2],z=u[0]*v[1]-u[1]*v[0]
    if(z>0)continue
    const light=.36+.84*Math.max(0,(x*.45+y*.75-z*.44)/(Math.hypot(x,y,z)||1))
    c.fillStyle=c.strokeStyle='rgb('+color.map(q=>Math.round(q*light)).join(',')+')'
    c.beginPath()
    for(const [x,y,z] of p){const k=660/(282-z);c.lineTo(x*k,y*k)}
    c.closePath();c.fill();c.stroke()
  }
  c.restore()
}
