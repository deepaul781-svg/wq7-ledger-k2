/* LockIn visual engine: WebGL scenes, drawn envelopes and wax seals, glowing particles, synth music.
   Used as the fallback look before a theme has AI paintings, and for particles and music on every theme. */
(function(){
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;

const ENV=[['Cream','#f3ead8'],['Ivory','#faf6ee'],['Blush','#f1d6d2'],['Sage','#d6e2d1'],['Sky','#d6e6f2'],['Lilac','#e2dcf0'],['Silver','#e1e5e8'],['Champagne','#ecdcc0'],['Emerald','#2f5446'],['Plum','#4a2440']];
const SEAL=[['Burgundy','#7a1f2b'],['Gold','#c9a24a'],['Silver','#aeb6bc'],['Sage','#7f9c84'],['Blush','#d39a9f'],['Ivory','#e7dcc4'],['Emerald','#2f6b55'],['Plum','#5b2a4a'],['Sky','#8fb3cf']];

function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const pick=(r,a)=>a[Math.floor(r()*a.length)];
const hex=v=>/^#[0-9a-f]{6}$/i.test(v||'')?v.toLowerCase():null;
const h2r=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
const r2h=c=>'#'+c.map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join('');
const mix=(a,b,t)=>{const x=h2r(a),y=h2r(b);return r2h(x.map((v,i)=>v+(y[i]-v)*t))};
const lum=h=>{const[r,g,b]=h2r(h);return(.299*r+.587*g+.114*b)/255};

/* ---------- generative art ---------- */
const C=(x,y,r)=>`M${(x-r).toFixed(1)} ${y.toFixed(1)}a${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(2*r).toFixed(1)} 0a${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(-2*r).toFixed(1)} 0`;
const f1=n=>n.toFixed(1);
function leaf(bx,by,ang,L,w){const tx=bx+Math.cos(ang)*L,ty=by+Math.sin(ang)*L,mx=(bx+tx)/2,my=(by+ty)/2,nx=-Math.sin(ang)*w,ny=Math.cos(ang)*w;return`M${f1(bx)} ${f1(by)}Q${f1(mx+nx)} ${f1(my+ny)} ${f1(tx)} ${f1(ty)}Q${f1(mx-nx)} ${f1(my-ny)} ${f1(bx)} ${f1(by)}M${f1(bx)} ${f1(by)}L${f1(mx+(tx-bx)*.3)} ${f1(my+(ty-by)*.3)}`}
function flower(x,y,r,n){let d=[];for(let k=0;k<n;k++){const a=k/n*6.283;d.push(leaf(x,y,a,r*2.1,r*.75))}d.push(C(x,y,r*.45));return d}
function genArt(t,seed){const r=rng(seed*7919+t*104729),P=[];
 if(t===1){P.push(C(100,100,5+r()*5));let r0=12;const L=4+Math.floor(r()*3);for(let l=0;l<L&&r0<84;l++){const N=pick(r,[8,10,12,16,20,24]),r1=Math.min(92,r0+12+r()*14),w=Math.PI/N*(.55+r()*.4),sh=Math.floor(r()*3),off=l%2?Math.PI/N:0;
  if(sh===2){for(let k=0;k<N;k++){const a=k*6.283/N+off;P.push(C(100+(r0+r1)/2*Math.cos(a),100+(r0+r1)/2*Math.sin(a),Math.max(1.4,(r1-r0)/3.2)))}}
  else{let d='';for(let k=0;k<N;k++){const a=k*6.283/N+off,x0=100+r0*Math.cos(a-w),y0=100+r0*Math.sin(a-w),x1=100+r0*Math.cos(a+w),y1=100+r0*Math.sin(a+w),tx=100+r1*Math.cos(a),ty=100+r1*Math.sin(a);
   d+=sh===0?`M${f1(x0)} ${f1(y0)}Q${f1(100+r1*.98*Math.cos(a-w*.7))} ${f1(100+r1*.98*Math.sin(a-w*.7))} ${f1(tx)} ${f1(ty)}Q${f1(100+r1*.98*Math.cos(a+w*.7))} ${f1(100+r1*.98*Math.sin(a+w*.7))} ${f1(x1)} ${f1(y1)}`:`M${f1(x0)} ${f1(y0)}L${f1(tx)} ${f1(ty)}L${f1(x1)} ${f1(y1)}`}P.push(d)}
  if(r()<.7)P.push(C(100,100,r1+2.5));r0=r1+3}}
 if(t===2){const R=58+r()*14,N=18+Math.floor(r()*12);P.push(C(100,100,R));for(let k=0;k<N;k++){const a=k/N*6.283+r()*.1,px=100+R*Math.cos(a),py=100+R*Math.sin(a),tg=a+Math.PI/2+(k%2?.5:-.5)*(.6+r()*.4);P.push(leaf(px,py,tg+(k%2?0:Math.PI),11+r()*8,3.5+r()*2));if(r()<.25)P.push(C(px+Math.cos(a)*6,py+Math.sin(a)*6,1.8))}
  for(let j=0;j<3;j++){const a=-Math.PI/2+(j-1)*.9+(r()-.5)*.3;P.push(...flower(100+R*Math.cos(a),100+R*Math.sin(a),4+r()*2.5,5+Math.floor(r()*3)))}}
 if(t===3){P.push(C(80,116,32),C(120,116,32),'M108 72l12-12 12 12-12 16z','M108 72h24M114 72l6 16M126 72l-6 16M114 60l-2 12M126 60l2 12');for(let k=0;k<6;k++){const x=30+r()*140,y=20+r()*50,s=3+r()*4;P.push(`M${f1(x-s)} ${f1(y)}H${f1(x+s)}M${f1(x)} ${f1(y-s)}V${f1(y+s)}`)}}
 if(t===4){const n=9+Math.floor(r()*6),pts=[];for(let k=0;k<n;k++){const a=r()*6.283,d=20+r()*65;pts.push([100+d*Math.cos(a),100+d*Math.sin(a)])}pts.sort((a,b)=>Math.atan2(a[1]-100,a[0]-100)-Math.atan2(b[1]-100,b[0]-100));
  P.push('M'+pts.map(p=>f1(p[0])+' '+f1(p[1])).join('L'));for(const[x,y]of pts){const s=2.5+r()*4;P.push(`M${f1(x)} ${f1(y-s)}Q${f1(x)} ${f1(y)} ${f1(x+s)} ${f1(y)}Q${f1(x)} ${f1(y)} ${f1(x)} ${f1(y+s)}Q${f1(x)} ${f1(y)} ${f1(x-s)} ${f1(y)}Q${f1(x)} ${f1(y)} ${f1(x)} ${f1(y-s)}`)}
  if(r()<.7)P.push('M150 28a26 26 0 1 0 20 44a21 21 0 1 1 -20 -44z')}
 if(t===5){P.push(C(100,100,14),C(100,100,20));const N=36+Math.floor(r()*24);let d='';for(let k=0;k<N;k++){const a=k/N*6.283,L=k%2?30+r()*20:50+r()*38;d+=`M${f1(100+24*Math.cos(a))} ${f1(100+24*Math.sin(a))}L${f1(100+(24+L)*Math.cos(a))} ${f1(100+(24+L)*Math.sin(a))}`}P.push(d);for(let k=0;k<24;k++){const a=k/24*6.283;P.push(C(100+94*Math.cos(a),100+94*Math.sin(a),1.4))}}
 if(t===6){P.push('M40 190V94A60 60 0 0 1 160 94V190','M48 190V96A52 52 0 0 1 152 96V190','M26 190H174');for(const[x,s]of[[44,1],[156,-1]]){P.push(...flower(x,176,6+r()*2,5),...flower(x+s*18,160,4+r()*2,5));for(let k=0;k<5;k++)P.push(leaf(x+s*(4+k*5),182-k*2,(s>0?-1:-2.14)+(r()-.5)*.6,10+r()*6,3))}
  for(let k=0;k<5;k++){const x=70+k*15,L=12+r()*24;P.push(`M${x} 44V${f1(44+L)}`,`M${x-3} ${f1(48+L)}l3-4 3 4-3 4z`)}}
 return P}

/* ---------- WebGL scenes ---------- */
const FS=`precision highp float;uniform vec2 uR;uniform float uT,uM,uL;uniform vec3 uA,uB,uC;uniform vec2 uP;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.02+vec2(3.1,1.7);a*=.5;}return v;}
void main(){vec2 uv=gl_FragCoord.xy/uR;float asp=uR.x/uR.y;vec2 p=(uv-.5)*vec2(asp,1.);p+=(uP-.5)*.06;float t=uT;vec3 col;
if(uM<.5){col=mix(uA,uB,uv.y*.9+.1*sin(t*.2));for(int i=0;i<26;i++){float fi=float(i);float sp=.015+.03*h(vec2(fi,3.));vec2 c=vec2((h(vec2(fi,1.))-.5)*asp*1.2+.05*sin(t*.3+fi),fract(h(vec2(fi,2.))+t*sp)*1.4-.7);float r=.025+.085*h(vec2(fi,4.));float d=length(p-c);float b=smoothstep(r,r*.55,d)*(.12+.3*h(vec2(fi,5.)))*(.65+.35*sin(t*1.2+fi*2.));b+=smoothstep(r,r*.94,d)*smoothstep(r*.82,r*.94,d)*.1;col+=uC*b;}}
else if(uM<1.5){col=mix(uA*.6,uA*1.4+.02,uv.y);for(int i=0;i<3;i++){float fi=float(i);float y=.05+fi*.1+.16*(fbm(vec2(p.x*1.2+t*.04+fi*7.,t*.06))-.5);float band=exp(-pow((p.y-y)*(4.5+fi*2.),2.));float rays=.5+.9*fbm(vec2(p.x*9.+fi*3.,t*.22));col+=mix(uB,uC,fi*.5)*band*rays*.6;}vec2 g=floor(gl_FragCoord.xy/2.);col+=step(.996,h(g))*(.5+.5*sin(t*2.+h(g+1.)*30.))*.8;}
else if(uM<2.5){col=mix(uA,uB,pow(uv.y,1.3));col+=uC*.2*pow(fbm(p*2.2+t*.015),3.)*3.;vec2 g=floor(gl_FragCoord.xy/2.);float s=step(.993,h(g));col+=vec3(s)*(.35+.65*sin(t*1.4+h(g+3.)*40.));vec2 g2=floor(gl_FragCoord.xy/5.);col+=uC*step(.9985,h(g2+7.))*(.6+.4*sin(t*.8+h(g2)*20.));}
else if(uM<3.5){float f=fbm(p*1.3+t*.04);float w=sin(p.x*3.+p.y*1.6+t*.32+f*4.)*.5+.5;float w2=sin(-p.x*2.+p.y*4.-t*.22+f*3.)*.5+.5;col=mix(uA,uB,w);col=mix(col,uC,w2*.32);col+=pow(w*w2,5.)*.32;col-=pow(1.-w,4.)*.07;}
else if(uM<4.5){vec2 q=vec2(fbm(p*1.1+t*.04),fbm(p*1.1+vec2(5.2,1.3)-t*.035));float f=fbm(p*1.3+q*2.2+t*.02);col=mix(uA,uB,smoothstep(.25,.75,f));col=mix(col,uC,smoothstep(.45,.85,q.y)*.75);}
else if(uM<5.5){float f=fbm(p*2.2+2.*fbm(p*3.+t*.012));float v=abs(sin(f*10.+p.x*3.));float vein=smoothstep(.05,0.,v);col=mix(uA,uB,f*.75);col=mix(col,uC,vein*(.65+.35*sin(t*1.4+p.y*8.)));}
else if(uM<6.5){float f=fbm(p*1.8+t*.02);float g2=fbm(p*3.5-t*.035+f*1.5);col=uA*.6+uB*pow(f,2.)*1.6+uC*pow(g2,3.)*2.2;vec2 gg=floor(gl_FragCoord.xy/2.);col+=step(.995,h(gg))*.7*(.5+.5*sin(t*2.+h(gg)*9.));}
else{vec2 d=p-vec2(0.,.62);float a=atan(d.y,d.x);float r=length(d);float rays=.5+.5*sin(a*12.+t*.22)*sin(a*5.-t*.16);col=mix(uB,uA,uv.y);col+=uC*rays*exp(-r*1.5)*.5+uC*exp(-r*3.5)*.45;for(int i=0;i<12;i++){float fi=float(i);vec2 c=vec2((h(vec2(fi,7.))-.5)*asp+.03*sin(t+fi),fract(h(vec2(fi,8.))-t*.012)*1.2-.6);col+=uC*smoothstep(.007,0.,length(p-c))*(.5+.5*sin(t*2.+fi));}}
col*=.88+.12*smoothstep(1.1,.2,length(p));col+=(h(gl_FragCoord.xy+fract(t))-.5)*.022;gl_FragColor=vec4(clamp(col,0.,1.),1.);}`;
function GL(canvas,preserve){const g=canvas.getContext('webgl',{preserveDrawingBuffer:!!preserve,antialias:false,alpha:false,powerPreference:'low-power'});if(!g)return null;
 const sh=(t,src)=>{const s=g.createShader(t);g.shaderSource(s,src);g.compileShader(s);if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw new Error(g.getShaderInfoLog(s));return s};
 const pr=g.createProgram();try{g.attachShader(pr,sh(g.VERTEX_SHADER,'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));g.attachShader(pr,sh(g.FRAGMENT_SHADER,FS));g.linkProgram(pr)}catch(e){console.warn(e);return null}
 g.useProgram(pr);const b=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,b);g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);const al=g.getAttribLocation(pr,'a');g.enableVertexAttribArray(al);g.vertexAttribPointer(al,2,g.FLOAT,false,0,0);
 const U={};['uR','uT','uM','uL','uA','uB','uC','uP'].forEach(k=>U[k]=g.getUniformLocation(pr,k));const v3=h=>h2r(h).map(x=>x/255);
 return{draw(scene,c,t,px=.5,py=.5){g.viewport(0,0,canvas.width,canvas.height);g.uniform2f(U.uR,canvas.width,canvas.height);g.uniform1f(U.uT,t);g.uniform1f(U.uM,scene);g.uniform1f(U.uL,c.dark?0:1);g.uniform3fv(U.uA,v3(c.a));g.uniform3fv(U.uB,v3(c.b));g.uniform3fv(U.uC,v3(c.c));g.uniform2f(U.uP,px,py);g.drawArrays(g.TRIANGLES,0,3)}}}

/* ---------- canvas paper, envelope, seal ---------- */
function grainURL(){const c=document.createElement('canvas');c.width=c.height=160;const x=c.getContext('2d'),d=x.createImageData(160,160);for(let i=0;i<d.data.length;i+=4){const v=Math.random()*255;d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=10}x.putImageData(d,0,0);return`url(${c.toDataURL()})`}
const GRAIN=grainURL();
function paper(x,w,h,base,seed){x.fillStyle=base;x.fillRect(0,0,w,h);const r=rng(seed);const d=x.getImageData(0,0,w,h),p=d.data;let s=seed|0;for(let i=0;i<p.length;i+=4){s=(s*1103515245+12345)&0x7fffffff;const v=((s>>16)&255)/255-.5;p[i]+=v*9;p[i+1]+=v*9;p[i+2]+=v*9}x.putImageData(d,0,0);
 x.lineWidth=.7;for(let k=0;k<160;k++){x.strokeStyle=r()<.5?'rgba(255,255,255,.10)':'rgba(0,0,0,.035)';x.beginPath();const sx=r()*w,sy=r()*h,a=r()*6.28,L=8+r()*26;x.moveTo(sx,sy);x.quadraticCurveTo(sx+Math.cos(a+.5)*L/2,sy+Math.sin(a+.5)*L/2,sx+Math.cos(a)*L,sy+Math.sin(a)*L);x.stroke()}}
function emboss(x,paths,cx,cy,size,base){const sc=size/200;const dark=lum(base)<.45;x.save();x.translate(cx-100*sc,cy-100*sc);x.scale(sc,sc);x.lineWidth=2.2/sc*1.2;x.lineCap='round';x.lineJoin='round';
 for(const[dx,dy,col]of[[1.4,1.4,dark?'rgba(0,0,0,.45)':'rgba(0,0,0,.16)'],[-1.2,-1.2,dark?'rgba(255,255,255,.16)':'rgba(255,255,255,.85)']]){x.save();x.translate(dx/sc,dy/sc);x.strokeStyle=col;for(const d of paths)x.stroke(new Path2D(d));x.restore()}
 x.strokeStyle=dark?mix(base,'#000000',.08):mix(base,'#ffffff',.25);for(const d of paths)x.stroke(new Path2D(d));x.restore()}
function liner(x,w,h,s,c){x.fillStyle=mix(c.a,c.b,.35);x.fillRect(0,0,w,h);const g1=c.g1,r=rng(s.seed+3);x.strokeStyle=g1;x.fillStyle=g1;x.globalAlpha=.55;
 if(s.lin===0){for(let y=20;y<h;y+=70)for(let X=(y/70%2)*35;X<w;X+=70){for(const d of flower(X,y,5,5))x.stroke(new Path2D(d))}}
 if(s.lin===1){x.lineWidth=10;for(let X=-h;X<w;X+=38){x.beginPath();x.moveTo(X,0);x.lineTo(X+h,h);x.stroke()}}
 if(s.lin===2){for(let k=0;k<420;k++){x.beginPath();x.arc(r()*w,r()*h,1+r()*3.5,0,6.3);x.fill()}}
 if(s.lin===3){x.lineWidth=1.5;for(let X=-h;X<w+h;X+=34){x.beginPath();x.moveTo(X,0);x.lineTo(X+h,h);x.moveTo(X,0);x.lineTo(X-h,h);x.stroke()}}
 x.globalAlpha=1}
function initials(n){const w=String(n||'').replace(/^(the|team)\s+/i,'').split(/\s*(?:&|and|\+)\s*/i).map(s=>s.trim()).filter(Boolean);if(w.length>1)return(w[0][0]+w[w.length-1][0]).toUpperCase();return((w[0]||'L').split(/\s+/)[0][0]||'L').toUpperCase()}
function drawEnvelope(el,s,c,names){const W=900,H=630,FH=Math.round(H*.56),base=ENV[s.env][1],dark=lum(base)<.4;
 const mk=(sel,w,h)=>{const cv=el.querySelector(sel);cv.width=w;cv.height=h;return cv.getContext('2d')};
 let x=mk('.eb',W,H);x.save();x.beginPath();x.roundRect(0,0,W,H,18);x.clip();liner(x,W,H,s,c);x.restore();
 x=mk('.ep',W,H);x.save();x.beginPath();x.moveTo(0,0);x.lineTo(W/2,H*.53);x.lineTo(W,0);x.lineTo(W,H-18);x.quadraticCurveTo(W,H,W-18,H);x.lineTo(18,H);x.quadraticCurveTo(0,H,0,H-18);x.closePath();x.clip();paper(x,W,H,base,s.seed);
 x.fillStyle='rgba(0,0,0,.05)';x.beginPath();x.moveTo(0,0);x.lineTo(W*.5,H*.58);x.lineTo(0,H);x.fill();x.beginPath();x.moveTo(W,0);x.lineTo(W*.5,H*.58);x.lineTo(W,H);x.fill();
 x.fillStyle='rgba(255,255,255,.07)';x.beginPath();x.moveTo(0,H);x.lineTo(W/2,H*.5);x.lineTo(W,H);x.fill();
 x.lineWidth=2;x.strokeStyle='rgba(0,0,0,.10)';x.beginPath();x.moveTo(0,H);x.lineTo(W/2,H*.5);x.lineTo(W,H);x.stroke();x.strokeStyle='rgba(255,255,255,.35)';x.beginPath();x.moveTo(0,H-2);x.lineTo(W/2,H*.5+2);x.lineTo(W,H-2);x.stroke();
 x.strokeStyle=c.g1;x.globalAlpha=.6;x.lineWidth=3;x.beginPath();x.moveTo(2,2);x.lineTo(W/2,H*.53);x.lineTo(W-2,2);x.stroke();x.globalAlpha=1;x.restore();
 const flapPath=(x,up)=>{x.beginPath();if(!up){x.moveTo(0,0);x.lineTo(W,0);x.lineTo(W/2+46,FH-34);x.quadraticCurveTo(W/2,FH+4,W/2-46,FH-34)}else{x.moveTo(0,FH);x.lineTo(W,FH);x.lineTo(W/2+46,34);x.quadraticCurveTo(W/2,-4,W/2-46,34)}x.closePath()};
 x=mk('.ff',W,FH);x.save();flapPath(x,false);x.clip();paper(x,W,FH,mix(base,'#ffffff',dark?.04:.12),s.seed+7);
 const ep=s.art===0?genArt(2,s.seed):s.art===7?genArt(1,s.seed):genArt(s.art,s.seed);emboss(x,ep,W/2,FH*.4,FH*.62,base);
 x.lineWidth=4;x.strokeStyle=c.g1;x.globalAlpha=.85;flapPath(x,false);x.stroke();x.globalAlpha=1;x.restore();
 x=mk('.fb',W,FH);x.save();flapPath(x,true);x.clip();liner(x,W,FH,s,c);x.lineWidth=6;x.strokeStyle=c.g1;flapPath(x,true);x.stroke();x.restore();
 drawSeal(el.querySelector('.sl'),s,names);const sr=el.querySelector('.sr');sr.width=sr.height=el.querySelector('.sl').width;sr.getContext('2d').drawImage(el.querySelector('.sl'),0,0)}
function drawSeal(cv,s,names){const S=320;cv.width=cv.height=S;const x=cv.getContext("2d"),col=s.color||SEAL[s.seal][1],R=S*.38,r=rng(s.seed+11),cx=S/2,cy=S/2;
 const ph=[r()*6,r()*6,r()*6];const pt=a=>{const k=1+.04*Math.sin(3*a+ph[0])+.03*Math.sin(7*a+ph[1])+.02*Math.sin(13*a+ph[2])+(Math.abs(((a+ph[0])%1.6)-.8)<.08?.06:0);return[cx+Math.cos(a)*R*k,cy+Math.sin(a)*R*k]};
 x.save();x.shadowColor='rgba(0,0,0,.4)';x.shadowBlur=22;x.shadowOffsetY=10;x.beginPath();for(let i=0;i<=96;i++){const[px,py]=pt(i/96*6.283);i?x.lineTo(px,py):x.moveTo(px,py)}x.closePath();
 const g=x.createRadialGradient(cx-R*.35,cy-R*.4,R*.1,cx,cy,R*1.1);g.addColorStop(0,mix(col,'#ffffff',.35));g.addColorStop(.55,col);g.addColorStop(1,mix(col,'#000000',.4));x.fillStyle=g;x.fill();x.restore();
 const ri=R*.7;x.beginPath();x.arc(cx,cy,ri,0,6.283);const g2=x.createRadialGradient(cx+ri*.2,cy+ri*.25,ri*.2,cx,cy,ri);g2.addColorStop(0,mix(col,'#ffffff',.12));g2.addColorStop(1,mix(col,'#000000',.18));x.fillStyle=g2;x.fill();
 x.lineWidth=5;x.strokeStyle='rgba(0,0,0,.28)';x.beginPath();x.arc(cx,cy,ri,Math.PI*.9,Math.PI*1.75);x.stroke();x.strokeStyle='rgba(255,255,255,.35)';x.beginPath();x.arc(cx,cy,ri,Math.PI*-.1,Math.PI*.75);x.stroke();
 if(s.sealS===1){for(let k=0;k<18;k++){const a=k/18*6.283,px=cx+Math.cos(a)*(ri+R*.15),py=cy+Math.sin(a)*(ri+R*.15);for(const[dx,dy,cc]of[[-1.5,-1.5,'rgba(255,255,255,.35)'],[1.5,1.5,'rgba(0,0,0,.3)'],[0,0,mix(col,'#000',.05)]]){x.fillStyle=cc;x.beginPath();x.ellipse(px+dx,py+dy,R*.07,R*.035,a,0,6.283);x.fill()}}}
 const ini=initials(names);const font=s.sealS===2?`${R*.62}px 'Great Vibes', cursive`:`700 ${ini.length>1?R*.46:R*.62}px Cinzel, Georgia, serif`;const txt=ini.length>1&&s.sealS!==2?ini[0]+'·'+ini[1]:ini.length>1?ini[0]+'&'+ini[1]:ini;
 x.font=font;x.textAlign='center';x.textBaseline='middle';const fs=s.sealS!==2&&ini.length>1?Math.min(1,ri*1.6/x.measureText(txt).width):Math.min(1,ri*1.7/x.measureText(txt).width);x.save();x.translate(cx,cy+R*.03);x.scale(fs,fs);
 x.fillStyle='rgba(255,255,255,.4)';x.fillText(txt,2,2);x.fillStyle='rgba(0,0,0,.45)';x.fillText(txt,-2,-2);x.fillStyle=mix(col,'#000000',.12);x.fillText(txt,0,0);x.restore();
 const sp=x.createRadialGradient(cx-R*.4,cy-R*.45,0,cx-R*.4,cy-R*.45,R*.55);sp.addColorStop(0,'rgba(255,255,255,.55)');sp.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=sp;x.beginPath();x.arc(cx,cy,R,0,6.283);x.fill()}

/* ---------- particles ---------- */
function FX(canvas){const x=canvas.getContext('2d');let ps=[],type=0,cols=[],W=0,H=0,dark=true,run=false,raf=0,last=0;const spr=new Map();
 const sprite=(c,glow)=>{const k=c+glow;if(spr.has(k))return spr.get(k);const s=document.createElement('canvas');s.width=s.height=64;const g=s.getContext('2d'),gr=g.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'#fff');gr.addColorStop(.18,c);gr.addColorStop(glow?.5:.35,c+'66');gr.addColorStop(1,c+'00');g.fillStyle=gr;g.fillRect(0,0,64,64);spr.set(k,s);return s};
 const R=(a,b)=>a+Math.random()*(b-a),col=()=>cols[Math.floor(Math.random()*cols.length)];
 const size=()=>{const r=canvas.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);W=r.width;H=r.height;canvas.width=Math.max(1,W*d);canvas.height=Math.max(1,H*d);x.setTransform(d,0,0,d,0,0)};
 function mk(t,px,py,burst){const c=col(),u=W/400;switch(t){
  case 1:return{k:'dust',x:px??R(0,W),y:py??R(0,H),vx:burst?R(-3,3):R(-.15,.15),vy:burst?R(-3,3):R(-.5,-.1),r:R(4,11)*u,c,life:0,max:R(120,320),tw:R(0,6)};
  case 2:return{k:'petal',x:px??R(0,W),y:py??-20,vx:burst?R(-3,3):R(-.4,.6),vy:burst?R(-3,1):R(.5,1.3),r:R(5,10)*u,rot:R(0,6),vr:R(-.03,.03),ph:R(0,6),c};
  case 3:return{k:'conf',x:px??R(0,W),y:py??-10,vx:burst?R(-6,6):R(-.6,.6),vy:burst?R(-9,-2):R(1,2.6),g:.12,r:R(5,9)*u,rot:R(0,6),vr:R(-.15,.15),ph:R(0,6),c};
  case 4:return{k:'rocket',x:px??R(W*.15,W*.85),y:H+5,vx:R(-.5,.5),vy:R(-8,-6)*Math.sqrt(H/700),c};
  case 5:return{k:'snow',x:px??R(0,W),y:py??-10,vx:R(-.3,.3),vy:R(.4,1.2),r:R(3,8)*u,c:'#ffffff',ph:R(0,6)};
  case 6:return{k:'fly',x:px??R(0,W),y:py??R(0,H),vx:R(-.4,.4),vy:R(-.4,.4),r:R(6,12)*u,c,ph:R(0,6),life:0,max:R(400,900)};
  case 7:return{k:'lantern',x:px??R(0,W),y:H+30,vx:R(-.15,.15),vy:R(-.7,-.35),r:R(10,18)*u,ph:R(0,6)};
  case 8:return{k:'bub',x:px??R(0,W),y:H+10,vx:0,vy:R(-1.4,-.5),r:R(2,6)*u,ph:R(0,6)};
  case 9:return{k:'heart',x:px??R(0,W),y:H+12,vx:R(-.3,.3),vy:R(-1.2,-.5),r:R(6,11)*u,c,ph:R(0,6)}}}
 const rate={1:.5,2:.1,3:.14,4:.012,5:.3,6:0,7:.022,8:.2,9:.06};
 function frame(now){if(!run){raf=0;return}raf=requestAnimationFrame(frame);if(now-last<30)return;last=now;x.clearRect(0,0,W,H);
  if(type&&ps.length<240){if(type===6){if(ps.filter(p=>p.k==='fly').length<26)ps.push(mk(6))}else if(Math.random()<rate[type])ps.push(mk(type))}
  x.globalCompositeOperation=dark?'lighter':'source-over';
  ps=ps.filter(p=>{p.x+=p.vx;p.y+=p.vy;if(p.g)p.vy+=p.g;if(p.ph!=null)p.ph+=.03;if(p.max){p.life++;if(p.life>p.max)return false}
   const fade=p.max?Math.sin(Math.PI*p.life/p.max):1;x.save();x.translate(p.x,p.y);
   if(p.k==='dust'||p.k==='spark'){x.globalAlpha=fade*(p.k==='spark'?1:.55+.45*Math.sin(p.tw+=.05));const s=sprite(p.c,1),z=p.r*3;x.drawImage(s,-z/2,-z/2,z,z);if(p.k==='spark'){p.vy+=.04;p.vx*=.98;p.vy*=.98}}
   else if(p.k==='petal'){p.rot+=p.vr;p.vx+=Math.sin(p.ph)*.02;x.rotate(p.rot);x.scale(Math.cos(p.ph*1.3),1);x.fillStyle=p.c;x.globalAlpha=.85;x.beginPath();x.ellipse(0,0,p.r,p.r*.55,0,0,6.3);x.fill();x.fillStyle='rgba(255,255,255,.35)';x.beginPath();x.ellipse(-p.r*.3,-p.r*.1,p.r*.4,p.r*.18,0,0,6.3);x.fill()}
   else if(p.k==='conf'){p.rot+=p.vr;p.vx*=.99;if(p.vy>2.5)p.vy=2.5;x.rotate(p.rot);x.scale(1,Math.cos(p.ph*4));x.fillStyle=p.c;x.fillRect(-p.r/2,-p.r/4,p.r,p.r/2)}
   else if(p.k==='rocket'){p.vy+=.09;const s=sprite(p.c,1);x.globalAlpha=.9;x.drawImage(s,-6,-6,12,12);if(p.vy>-1.2){burstAt(p.x,p.y,46,p.c);x.restore();return false}}
   else if(p.k==='snow'){p.vx+=Math.sin(p.ph)*.01;x.globalAlpha=.8;const s=sprite('#ffffff',0);x.drawImage(s,-p.r,-p.r,p.r*2,p.r*2)}
   else if(p.k==='fly'){p.vx+=R(-.06,.06);p.vy+=R(-.06,.06);p.vx*=.98;p.vy*=.98;x.globalAlpha=fade*(.4+.6*Math.abs(Math.sin(p.ph*2)));const s=sprite(p.c,1),z=p.r*2.4;x.drawImage(s,-z/2,-z/2,z,z)}
   else if(p.k==='lantern'){p.vx+=Math.sin(p.ph)*.004;const fl=.8+.2*Math.sin(p.ph*7);x.globalAlpha=.55*fl;const s=sprite('#ffb347',1),z=p.r*5;x.drawImage(s,-z/2,-z/2,z,z);x.globalAlpha=fl;const gr=x.createLinearGradient(0,-p.r,0,p.r);gr.addColorStop(0,'#ffe3a1');gr.addColorStop(1,'#ff8f3d');x.fillStyle=gr;x.beginPath();x.roundRect(-p.r*.55,-p.r*.75,p.r*1.1,p.r*1.5,p.r*.3);x.fill()}
   else if(p.k==='bub'){p.x+=Math.sin(p.ph*2)*.3;x.globalAlpha=.6;x.strokeStyle='#ffffff';x.lineWidth=1;x.beginPath();x.arc(0,0,p.r,0,6.3);x.stroke();x.fillStyle='rgba(255,255,255,.7)';x.beginPath();x.arc(-p.r*.35,-p.r*.35,p.r*.25,0,6.3);x.fill()}
   else if(p.k==='heart'){p.x+=Math.sin(p.ph)*.3;const r=p.r;x.globalAlpha=.8;x.fillStyle=p.c;x.beginPath();x.moveTo(0,r*.9);x.bezierCurveTo(-r*1.4,0,-r*.6,-r,0,-r*.3);x.bezierCurveTo(r*.6,-r,r*1.4,0,0,r*.9);x.fill()}
   x.restore();return p.y<H+80&&p.y>-80&&p.x>-80&&p.x<W+80});
  x.globalCompositeOperation='source-over'}
 function burstAt(px,py,n,c){for(let i=0;i<n;i++){const a=Math.random()*6.283,v=R(1,4.5);ps.push({k:'spark',x:px,y:py,vx:Math.cos(a)*v,vy:Math.sin(a)*v,r:R(3,6)*W/400,c:c||col(),life:0,max:R(50,90),tw:0})}}
 return{set(t,c){type=t;cols=[c.g1,c.g2,c.c,mix(c.g1,'#ffffff',.5)];dark=c.dark;size()},start(){if(RM)return;size();if(!run){run=true;raf=requestAnimationFrame(frame)}},stop(){run=false},clear(){ps=[]},
  burst(px,py,n=90){if(RM)return;size();const X=px??W/2,Y=py??H/2;burstAt(X,Y,n);if(type===3||type===2||type===9)for(let i=0;i<50;i++)ps.push(mk(type,X,Y,true))},size}}
/* ---------- music ---------- */
let AC=null,master=null;
function audio(){if(!AC){AC=new(window.AudioContext||window.webkitAudioContext)();master=AC.createGain();master.gain.value=1;master.connect(AC.destination)}if(AC.state==='suspended')AC.resume();return AC}
function playMusic(m){if(!m)return;try{audio();const t0=AC.currentTime+.05;
 const tone=(f,t,d,type='sine',v=.15,att=.015)=>{const o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+att);g.gain.exponentialRampToValueAtTime(.0008,t+d);o.connect(g).connect(master);o.start(t);o.stop(t+d+.05);return o};
 const seq=(ns,st,d,ty,v,off=0)=>ns.forEach((f,i)=>f&&tone(f,t0+off+i*st,d,ty,v));
 if(m===1){seq([659,784,988,1319,988,1319,1568,1319],.28,1.4,'sine',.12);seq([330,0,0,0,392,0,0,0],.28,2.2,'sine',.06)}
 if(m===2){for(let b=0;b<3;b++){seq([523,659,784,988,784,659],.22,1,'triangle',.11,b*1.4);seq([131],1,2.4,'sine',.1,b*1.4)}}
 if(m===3){for(let b=0;b<3;b++)seq([523,659,784,1047,784,1047,1319,1568],.12,.32,'square',.035,b*1.1);[0,.55,1.1,1.65,2.2,2.75].forEach(t=>{const o=tone(110,t0+t,.25,'sine',.3);o.frequency.exponentialRampToValueAtTime(45,t0+t+.2)})}
 if(m===4){seq([1047,1319,1568,2093,1568,2093,2637],.3,1.6,'sine',.1);seq([2887,3637,4323,5772,4323,5772,7266],.3,.7,'sine',.025)}
 if(m===5){for(let b=0;b<3;b++)[0,.25,.5,.625,.75,1,1.25,1.5,1.625,1.75].forEach((t,i)=>{const o=tone(i%3?150:95,t0+b*2+t,.32,'sine',.32);o.frequency.exponentialRampToValueAtTime(52,t0+b*2+t+.26);if(i%2)tone(440,t0+b*2+t+.06,.09,'triangle',.05)});seq([587,659,698,784,698,659,587],.5,.9,'sawtooth',.018,.5)}
 if(m===6){const ch=[[261.6,329.6,392,493.9],[220,261.6,329.6,392],[174.6,220,261.6,329.6],[196,246.9,293.7,392]];ch.forEach((c,i)=>c.forEach(f=>{tone(f,t0+i*2.2,3.2,'sawtooth',.018,.9);tone(f*1.003,t0+i*2.2,3.2,'triangle',.03,.9)}));seq([784,880,988,1047,988,880,784,659],1.1,1.6,'sine',.05,.4)}
}catch(e){}}

window.LKFX={GL,FX,drawEnvelope,drawSeal,paper,genArt,playMusic,audio,get master(){return master},mix,lum,rng,initials,ENV,SEAL,GRAIN};
})();
