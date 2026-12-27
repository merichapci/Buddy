// Canvas rendering for Buddy City: cute robot civilisation, real-sky light.
import { BUILDINGS } from "./world.js?v=28";
const lerp=(a,b,t)=>a+(b-a)*t;
function mix(c1,c2,t){return `rgb(${c1.map((v,i)=>Math.round(lerp(v,c2[i],t))).join(",")})`;}
export function skyColors(hour){
 // returns [top,bottom,ground,daylight]
 if(hour>=7&&hour<17) return [[86,170,240],[190,230,255],[116,190,130],1];
 if(hour>=17&&hour<20) return [[70,90,170],[255,170,110],[96,150,110],0.55];
 if(hour>=5&&hour<7) return [[90,110,190],[255,205,160],[100,160,115],0.6];
 return [[8,18,48],[28,44,92],[44,86,80],0.12];
}
export function project(w,h,x,y){
 const horizon=h*0.16;
 return [ (x/100)*w, horizon+(y/72)*(h-horizon) ];
}
function roundRect(ctx,x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r);}
export function drawRobot(ctx,x,y,s,color,opts={}){
 const bob=Math.sin((opts.t||0)*4+(opts.phase||0))*s*0.04;
 y+=bob;
 ctx.save();ctx.translate(x,y);
 // shadow
 ctx.fillStyle="rgba(0,0,0,.22)";ctx.beginPath();ctx.ellipse(0,s*0.62,s*0.42,s*0.13,0,0,7);ctx.fill();
 // body
 ctx.fillStyle=color;roundRect(ctx,-s*0.34,-s*0.05,s*0.68,s*0.62,s*0.22);ctx.fill();
 ctx.fillStyle="rgba(255,255,255,.85)";roundRect(ctx,-s*0.18,s*0.08,s*0.36,s*0.34,s*0.14);ctx.fill();
 ctx.fillStyle=opts.core||"#ff5f8f";ctx.beginPath();ctx.arc(0,s*0.25,s*0.1,0,7);ctx.fill();
 // arms
 ctx.strokeStyle=color;ctx.lineWidth=s*0.14;ctx.lineCap="round";
 const wave=opts.wave?Math.sin((opts.t||0)*8)*s*0.18:0;
 ctx.beginPath();ctx.moveTo(-s*0.34,s*0.12);ctx.lineTo(-s*0.55,s*0.34);ctx.stroke();
 ctx.beginPath();ctx.moveTo(s*0.34,s*0.12);ctx.lineTo(s*0.55,s*0.3-wave);ctx.stroke();
 // head
 ctx.fillStyle="#ffffff";roundRect(ctx,-s*0.46,-s*0.92,s*0.92,s*0.82,s*0.34);ctx.fill();
 ctx.fillStyle="#0b1e3a";roundRect(ctx,-s*0.36,-s*0.8,s*0.72,s*0.58,s*0.26);ctx.fill();
 // antenna
 ctx.strokeStyle="#dcefff";ctx.lineWidth=s*0.07;ctx.beginPath();ctx.moveTo(0,-s*0.92);ctx.lineTo(0,-s*1.14);ctx.stroke();
 ctx.fillStyle=opts.antenna||"#ffd94d";ctx.beginPath();ctx.arc(0,-s*1.2,s*0.11,0,7);ctx.fill();
 // eyes
 const blink=opts.sleep?0.12:1;
 ctx.fillStyle="#42caff";
 ctx.beginPath();ctx.ellipse(-s*0.17,-s*0.52,s*0.075,s*0.13*blink,0,0,7);ctx.fill();
 ctx.beginPath();ctx.ellipse(s*0.17,-s*0.52,s*0.075,s*0.13*blink,0,0,7);ctx.fill();
 // mouth
 ctx.strokeStyle="#42caff";ctx.lineWidth=s*0.055;ctx.beginPath();
 if(opts.sleep){ctx.moveTo(-s*0.08,-s*0.32);ctx.lineTo(s*0.08,-s*0.32);}
 else ctx.arc(0,-s*0.4,s*0.14,0.25,Math.PI-0.25);
 ctx.stroke();
 // cheeks
 ctx.fillStyle="rgba(255,150,180,.75)";
 ctx.beginPath();ctx.arc(-s*0.3,-s*0.34,s*0.07,0,7);ctx.fill();
 ctx.beginPath();ctx.arc(s*0.3,-s*0.34,s*0.07,0,7);ctx.fill();
 ctx.restore();
}
function drawBuilding(ctx,w,h,b,level,t){
 const [x,y]=project(w,h,b.x,b.y);
 const bw=b.w/100*w*1.35, bh=b.h/72*(h*0.46);
 const depth=bh*0.32;
 ctx.save();
 ctx.fillStyle="rgba(0,0,0,.18)";ctx.beginPath();ctx.ellipse(x,y+bh*0.55,bw*0.62,bh*0.16,0,0,7);ctx.fill();
 // side
 ctx.fillStyle=b.color;ctx.globalAlpha=0.75;
 ctx.beginPath();ctx.moveTo(x+bw/2,y-bh/2);ctx.lineTo(x+bw/2+depth*0.5,y-bh/2-depth*0.4);
 ctx.lineTo(x+bw/2+depth*0.5,y+bh/2-depth*0.4);ctx.lineTo(x+bw/2,y+bh/2);ctx.closePath();ctx.fill();
 ctx.globalAlpha=1;
 // front
 roundRect(ctx,x-bw/2,y-bh/2,bw,bh,10);ctx.fillStyle=b.color;ctx.fill();
 // roof
 ctx.fillStyle=b.roof;ctx.beginPath();
 ctx.moveTo(x-bw/2-4,y-bh/2);ctx.lineTo(x,y-bh/2-bh*0.34);ctx.lineTo(x+bw/2+depth*0.5+4,y-bh/2-depth*0.4);
 ctx.lineTo(x+bw/2+4,y-bh/2);ctx.closePath();ctx.fill();
 // door + windows
 ctx.fillStyle="#17304d";roundRect(ctx,x-bw*0.11,y+bh*0.08,bw*0.22,bh*0.42,6);ctx.fill();
 const lit=0.65+0.35*Math.sin(t*2+b.x);
 ctx.fillStyle=`rgba(255,232,150,${lit})`;
 for(const [dx,dy] of [[-0.32,-0.24],[0.2,-0.24],[-0.32,0.12],[0.2,0.12]]){
   roundRect(ctx,x+dx*bw,y+dy*bh,bw*0.16,bh*0.18,3);ctx.fill();
 }
 ctx.font=`${Math.max(15,bw*0.24)}px system-ui`;ctx.textAlign="center";
 ctx.fillText(b.icon,x,y-bh/2-bh*0.36);
 if(level>1){ctx.fillStyle="#fff";ctx.font="bold 11px system-ui";
   ctx.fillText("★".repeat(Math.min(5,level)),x,y+bh/2+13);}
 ctx.restore();
}
export function draw(ctx,w,h,world,t,weather){
 const now=new Date(),hour=now.getHours()+now.getMinutes()/60;
 const [top,bottom,ground,daylight]=skyColors(hour);
 world.daylight=daylight;
 const g=ctx.createLinearGradient(0,0,0,h);
 g.addColorStop(0,mix(top,bottom,0));g.addColorStop(0.35,mix(bottom,ground,0.25));g.addColorStop(1,mix(ground,[30,90,70],0.35));
 ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 const horizon=h*0.16;
 // sun / moon
 const isDay=hour>=6&&hour<19;
 const ang=((hour-6)/13)*Math.PI;
 const sx=w*(0.12+0.76*((hour%24)/24)), sy=horizon-40-Math.sin(Math.max(0,Math.min(Math.PI,ang)))*46;
 ctx.fillStyle=isDay?"#ffd94d":"#f4f7ff";ctx.beginPath();ctx.arc(sx,Math.max(42,sy),isDay?24:17,0,7);ctx.fill();
 if(!isDay){ctx.fillStyle=mix(top,bottom,0.2);ctx.beginPath();ctx.arc(sx+8,Math.max(42,sy)-5,14,0,7);ctx.fill();
   ctx.fillStyle="rgba(255,255,255,.9)";
   for(let i=0;i<70;i++){const px=(i*97)%w,py=(i*57)%(horizon+30);ctx.fillRect(px,py,2,2);}}
 // distant hills + trees
 ctx.fillStyle=mix(ground,[20,70,60],0.45);
 ctx.beginPath();ctx.moveTo(0,horizon+26);
 for(let x=0;x<=w;x+=40)ctx.lineTo(x,horizon+10+Math.sin(x*0.02)*14);
 ctx.lineTo(w,horizon+40);ctx.lineTo(0,horizon+40);ctx.fill();
 for(let i=0;i<16;i++){const x=(i/15)*w+((i*37)%23),y=horizon+26+((i*29)%18),s=14+((i*13)%12);
   ctx.fillStyle="#5b3a24";ctx.fillRect(x-2,y,4,s*0.5);
   ctx.fillStyle=i%3?"#2e8b62":"#37a86f";ctx.beginPath();ctx.arc(x,y-s*0.3,s*0.55,0,7);ctx.fill();}
 // plaza paths
 ctx.strokeStyle="rgba(255,244,200,.5)";ctx.lineWidth=Math.max(8,w*0.018);ctx.lineCap="round";
 for(const b of BUILDINGS){const [x,y]=project(w,h,b.x,b.y);const [cx,cy]=project(w,h,50,42);
   ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(x,y+b.h);ctx.stroke();}
 ctx.fillStyle="rgba(255,244,200,.55)";ctx.beginPath();
 const [pcx,pcy]=project(w,h,50,42);ctx.ellipse(pcx,pcy,w*0.13,h*0.045,0,0,7);ctx.fill();
 // resource nodes
 for(const n of world.nodes){const [x,y]=project(w,h,n.x,n.y);
   ctx.font="18px system-ui";ctx.textAlign="center";
   ctx.fillText(n.kind==="crystal"?"💎":n.kind==="scrap"?"🔩":"💾",x,y+Math.sin(t*3+n.x)*2);}
 // buildings sorted by y
 for(const b of [...BUILDINGS].sort((a,c)=>a.y-c.y))
   drawBuilding(ctx,w,h,b,world.buildings[b.id]?.level||1,t);
 // citizens
 for(const c of world.citizens){const [x,y]=project(w,h,c.x,c.y);
   drawRobot(ctx,x,y,Math.max(22,w*0.055),c.color,{t,phase:c.x,sleep:c.state==="rest"});}
 // Buddy, central and bigger
 const [bx,by]=project(w,h,world.buddy.x,world.buddy.y);
 const bs=Math.max(38,w*0.095);
 drawRobot(ctx,bx,by,bs,"#2e7fe0",{t,wave:world.buddy.state==="socialise",sleep:world.buddy.state==="rest",core:"#ff5f8f"});
 ctx.fillStyle="rgba(6,32,28,.85)";const label="BUDDY";
 ctx.font="bold 11px system-ui";const tw=ctx.measureText(label).width+14;
 roundRect(ctx,bx-tw/2,by+bs*0.72,tw,17,8);ctx.fill();
 ctx.fillStyle="#7dffc4";ctx.textAlign="center";ctx.fillText(label,bx,by+bs*0.72+12.5);
 // weather
 if(weather&&(weather.kind==="rain"||weather.kind==="storm"||weather.kind==="snow")){
   ctx.strokeStyle=weather.kind==="snow"?"rgba(255,255,255,.9)":"rgba(170,210,255,.75)";
   ctx.lineWidth=weather.kind==="snow"?3:1.6;ctx.beginPath();
   for(let i=0;i<90;i++){const x=(i*83+t*(weather.kind==="snow"?24:260))%w,y=(i*61+t*(weather.kind==="snow"?46:420))%h;
     if(weather.kind==="snow"){ctx.moveTo(x,y);ctx.lineTo(x+2,y+2);}else{ctx.moveTo(x,y);ctx.lineTo(x-4,y+13);}}
   ctx.stroke();
 }
 if(daylight<0.4){ctx.fillStyle=`rgba(6,12,40,${0.34-daylight*0.5})`;ctx.fillRect(0,0,w,h);}
 return {buddyScreen:[bx,by-bs*1.35]};
}
