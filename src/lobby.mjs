// Local ship coordinates: +X aft, +Y dorsal, +Z starboard.
// Convex hull sections, swept panels and radial engine stacks share one camera.
const tau=Math.PI*2
function build(id,accent){
  const faces=[],jets=[]
  const white=['#d3e4f2','#526980','#f3c480','#e1fff9','#ac9ced','#fd3c54','#dce9ff'][id]
  const steel='#526983',black='#17273e',ink='#0b1627'
  const face=(pts,color,lit=false)=>faces.push({pts,color,lit})
  function loft(sections,color,n=8){
    const rings=sections.map(([x,y,z,w,h])=>Array.from({length:n},(_,i)=>{
      const a=tau*(i+.5)/n
      return [x,y+Math.cos(a)*h,z+Math.sin(a)*w]
    }))
    for(let j=1;j<rings.length;j++)for(let i=0;i<n;i++){
      const a=rings[j-1],b=rings[j],k=(i+1)%n
      face([a[i],b[i],b[k],a[k]],typeof color==='string'?color:color[j-1])
    }
    face(rings[0],black);face(rings.at(-1),black)
  }
  function plate(pts,color,thick=3){
    const base=pts.map(([x,y,z])=>[x,y-thick,z])
    face(base,black)
    pts.forEach((p,i)=>{const k=(i+1)%pts.length;face([p,base[i],base[k],pts[k]],steel)})
    face(pts,color)
  }
  function jet(x,y,z,r){
    const bands=[[-3,.45],[-1.6,1.08],[-.85,1.03],[-.74,1.09],[-.25,.9],[0,1]]
    loft(bands.map(([d,w])=>[x+d*r,y,z,r*w,r*w]),[steel,white,accent,ink,steel],10)
    jets.push([x,y,z,r])
  }
  if(id===5){
    loft(Array.from({length:17},(_,i)=>{
      const a=Math.PI*i/16
      return [-92*Math.cos(a),0,0,92*Math.sin(a),92*Math.sin(a)]
    }),Array.from({length:16},(_,i)=>[3,12].includes(i)?steel:i===8?accent:white),20)
    for(let s of [-1,1])for(let i=0;i<32;i++){
      const at=(k,r)=>[105*Math.cos(tau*k/32),r*Math.sin(tau*k/32),s*54]
      face([at(i,96),at(i+1,96),at(i+1,88),at(i,88)],i%4?steel:accent)
    }
    jet(126,0,0,30)
  }else{
    const span=[161,131,162,176,153,0,176][id], tail=[108,156,80,119,44,0,150][id]
    for(const s of [-1,1]){
      const point=(x,y,z)=>[x,y,s*z]
      const panel=(pts,c,d)=>plate(pts.map(p=>point(...p)),c,d)
      const tip=point(tail,5,span)
      const root=point(-116,2,16), rear=point(105,0,24)
      plate([root,tip,point(tail+14,4,span*.88),rear],black,7)
      face([root,tip,point(34,15,55)],white)
      face([point(34,15,55),tip,rear],steel)
      // Recessed wing ribs and identification chevrons on the top surface.
      for(let i=0;i<3;i++){
        const u=.38+i*.063
        const mix=(a,b,h)=>a.map((v,k)=>v+(b[k]-v)*h)
        const line=(d,w)=>mix(mix(point(34,15,55),tip,d),mix(rear,tip,d),w)
        face([line(u,.24),line(u+.031,.24),line(u+.031,.86),line(u,.86)],i===0?accent:ink,true)
      }
      panel([[-86,5,28],[tail-4,7,span-6],[tail-2,8,span-18],[-17,11,53]],ink,1)
      panel([[0,12,62],[tail-3,8,span-16],[tail,9,span-20]],accent,1)
      panel([[tail-26,7,span-18],[tail+29,21,span],[tail+7,6,span-16]],white)
      panel([[-66,13,13],[54,17,68],[86,12,32]],white)
      panel([[-12,16,24],[55,19,52],[56,19,43]],black)
      if(id===3||id===6||id===4){
        const end=id===4?-103:tail-78
        panel([[-82,1,30],[end,23,span-2],[end+30,16,span-18],[8,8,64]],white,6)
        panel([[-80,4,36],[end,24,span-3],[end+6,23,span-8]],accent,2)
      }
      const z=id===2?79:54
      loft([[-87,4,z,1,1],[-31,6,z,13,10],[53,8,z,23,21],[110,6,z,20,17]], [white,black,steel])
      panel([[-75,8,z], [45,31,z],[82,26,z+11],[6,17,z+12]],white)
      panel([[22,25,z],[107,61,z+21],[88,20,z+6]],steel,4)
      panel([[30,28,z],[107,62,z+21],[86,54,z+17]],white,1)
      panel([[58,34,z+7],[99,54,z+18],[81,38,z+13]],accent,1)
      jet(125,6,s*z,id===2?25:18)
      if(id===2)jet(111,0,s*119,12)
      for(let i=0;i<5;i++)panel([[2+6*i,21,z+12],[6+6*i,23,z+12],[10+6*i,18,z+20],[6+6*i,17,z+20]],ink,1)
    }
    loft([[-212,0,0,1,1],[-122,7,0,19,14],[-28,9,0,34,21],[42,9,0,37,28],[97,2,0,26,23]],[white,steel,white,black])
    loft([[-133,16,0,2,1],[-76,29,0,17,15],[-42,30,0,18,17],[-15,24,0,21,8]],['#295575','#122f4f',ink],10)
    for(let s of [-1,1]){
      face([[-203,2,0],[-72,20,s*29],[20,14,s*39],[-89,5,s*22]],white)
      face([[-184,3,s*5],[-74,9,s*29],[-37,14,s*32]],accent,true)
      face([[-123,20,s*4],[-75,41,s*8],[-53,44,s*8],[-86,34,s*13]],'#94dcff')
      face([[-28,30,s*21],[28,43,s*14],[75,29,s*21],[15,22,s*32]],white)
    }
    jet(113,2,0,21)
  }
  return {faces,jets}
}
function shade(hex,k,rim){
  const n=parseInt(hex.slice(1),16)
  return 'rgb('+[16,8,0].map((s,i)=>Math.min(255,Math.round(((n>>s)&255)*k+rim*[68,36,12][i]))).join(',')+')'
}
export function bridge(canvas){
  const c=canvas.getContext('2d')
  const dust=Array.from({length:96},(_,i)=>[i*737%1280,i*i*31%720,.3+(i%7)*.17])
  let model,index=-1,last=-100,epoch=0,drag=null,angle=0,dirty=true,clock=0
  const pad=document.getElementById('inspectShip')
  pad.onpointerdown=e=>{
    pad.setPointerCapture(e.pointerId)
    drag=[e.pointerId,e.clientX,e.clientY,angle]
  }
  pad.onpointermove=e=>{
    if(drag?.[0]!==e.pointerId)return
    const rotated=canvas.getBoundingClientRect().width<canvas.getBoundingClientRect().height
    angle=drag[3]+(rotated?e.clientY-drag[2]:e.clientX-drag[1])*0.012
    dirty=true
  }
  pad.onlostpointercapture=()=>drag=null
  function glow(x,y,r,col){
    const grad=c.createRadialGradient(x,y,0,x,y,r)
    grad.addColorStop(0,'white');grad.addColorStop(.18,col);grad.addColorStop(1,col+'00')
    c.fillStyle=grad;c.fillRect(x-r,y-r,r*2,r*2)
  }
  return (now,id,col,motion)=>{
    if(index!==id){
      index=id;model=build(id,col);epoch=now;dirty=true;angle=0
    }
    if(!dirty && (!motion || now-last<32))return
    clock+=motion?Math.min(.06,(now-last)/1000):0
    dirty=false;last=now
    const t=motion?clock:0
    c.clearRect(0,0,1280,720)
    c.save()
    c.globalCompositeOperation='lighter'
    c.globalAlpha=.26+.1*Math.cos(t*1.4)
    const sun=c.createRadialGradient(890,183,106,890,183,224)
    sun.addColorStop(0,'#ff8a1800');sun.addColorStop(.14,'#ff9a31');sun.addColorStop(1,'#ee460000')
    c.fillStyle=sun;c.fillRect(656,0,470,440)
    c.restore()
    for(let [x,y,r] of dust){
      c.globalAlpha=.4+.28*Math.sin(y+t*2)
      c.fillStyle='#bdeaff';c.fillRect((x+t*r*22)%1280,y+6*Math.sin(t*.4+x),r*1.6,r)
    }
    c.globalAlpha=1
    // Small patrols cross the horizon at different depths.
    for(let i=0;i<3;i++){
      const x=((t*80+268+i*34)%1640)-170,y=532-x*.34+i*16
      if(x<525 || x>1260)continue
      c.globalAlpha=Math.min(1,(x-525)/110,(1260-x)/85)
      c.fillStyle='#a6d8f6';c.beginPath();c.moveTo(x,y);c.lineTo(x+67,y-23);c.lineTo(x+3,y+2);c.fill()
      glow(x,y,6,col)
    }
    c.globalAlpha=1
    const entry=motion?Math.max(0,1-(now-epoch)/620)**3:0
    const yaw=angle+.64+.18*Math.sin(t*.48)+entry*.38,pitch=.51+.09*Math.cos(t*.81)
    const sx=Math.sin(yaw),cx=Math.cos(yaw),sy=Math.sin(pitch),cy=Math.cos(pitch)
    const centerX=926+8*Math.sin(t*.58),centerY=342+10*Math.sin(t*1.35)
    function project([x,y,z]){
      const u=x*cx-z*sx,v=x*sx+z*cx,w=v*cy+y*sy
      const scale=1.5*930/(930-w)
      return [centerX+u*scale,centerY+(v*sy-y*cy)*scale,w]
    }
    const draw=model.faces.map(f=>{
      const pts=f.pts.map(project)
      return {pts,z:pts.reduce((a,p)=>a+p[2],0)/pts.length,color:f.color,lit:f.lit}
    })
    for(const jet of model.jets){
      const [x,y,z,r]=jet
      const p=project(jet),q=project([x+132+8*Math.sin(t*21+y),y,z])
      draw.push({z:p[2]+(sx>0?6:-16),p,q,r})
    }
    // Frame every attitude, including the solar glider's full wingspan.
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
    for(const f of draw)if(f.pts)for(const p of f.pts){
      left=Math.min(left,p[0]);right=Math.max(right,p[0])
      top=Math.min(top,p[1]);bottom=Math.max(bottom,p[1])
    }
    const fit=Math.min(1,610/(right-left),326/(bottom-top))
    c.save()
    c.translate(centerX,centerY)
    c.scale(fit,fit)
    c.translate(-(left+right)*.5,-(top+bottom)*.5)
    draw.sort((a,b)=>a.z-b.z)
    for(const f of draw){
      if(f.p){
        const [x,y]=f.p,[u,v]=f.q
        c.save();c.translate(x,y);c.rotate(Math.atan2(v-y,u-x))
        const d=Math.hypot(u-x,v-y)
        c.globalCompositeOperation='lighter'
        const g=c.createLinearGradient(0,0,d,0);g.addColorStop(0,'#ffffff');g.addColorStop(.24,col);g.addColorStop(1,col+'00')
        c.fillStyle=g;c.beginPath();c.moveTo(0,-f.r*.68);c.lineTo(d,0);c.lineTo(0,f.r*.68);c.fill()
        glow(0,0,f.r*2.3,col);c.scale(2.8,.15);glow(0,0,f.r*2,col);c.restore()
        continue
      }
      const [a,b,d]=f.pts
      const u=b.map((n,i)=>n-a[i]),v=d.map((n,i)=>n-a[i])
      let x=u[1]*v[2]-u[2]*v[1],y=u[2]*v[0]-u[0]*v[2],z=u[0]*v[1]-u[1]*v[0]
      const norm=(z<0?-1:1)*(Math.hypot(x,y,z)||1)
      x/=norm;y/=norm;z/=norm
      const key=Math.max(0,-.33*x-.8*y+.43*z)
      const rim=Math.max(0,-y*.83-z*.42-x*.32)
      c.fillStyle=f.lit?f.color:shade(f.color,.31+key*.88+Math.pow(key,14),rim)
      c.beginPath();for(const p of f.pts)c.lineTo(p[0],p[1]);c.closePath();c.fill()
      c.strokeStyle='rgba(12,26,47,.48)';c.lineWidth=.65;c.stroke()
    }
    c.restore()
  }
}
