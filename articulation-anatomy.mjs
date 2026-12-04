import {mix,skull} from "./articulation-model.mjs";

// These are atlas registration cut-outs. The atlas is drawn once into each
// backdrop. Everything drawn into the cut-outs at runtime is vector geometry.
const sideCut = "M0 700 H92 Q113 711 107 763 L146 765 Q185 753 195 717 Q235 684 324 681 Q366 681 402 650 Q478 635 552 654 Q578 687 579 802 Q585 914 570 974 Q560 1035 532 1062 Q495 1047 460 1077 Q435 1093 414 1065 Q391 1035 348 1028 Q311 1024 279 1039 Q250 1052 215 1030 L0 1041 Z";
const sideWall = "M96 756 Q179 780 195 717 Q235 684 324 681 Q366 681 402 650 Q478 635 552 654 Q578 687 579 802 Q583 873 538 930 Q492 977 410 992 Q297 1009 214 991 L122 950 Q121 845 107 798 Z";

function fill(ctx,path,ink) {
  ctx.fillStyle=ink;
  ctx.fill(typeof path==="string"?new Path2D(path):path);
}

function ramp(ctx,y0,y1,stops) {
  const ink=ctx.createLinearGradient(0,y0,0,y1);
  for (const [at,color] of stops) ink.addColorStop(at,color);
  return ink;
}

function curve(path, points, move) {
  if (move) path.moveTo(...points[0]);
  else path.lineTo(...points[0]);
  for (let i=0;i<points.length-1;i++) {
    const a=points[Math.max(0,i-1)], b=points[i], c=points[i+1], d=points[Math.min(i+2,points.length-1)];
    path.bezierCurveTo(b[0]+(c[0]-a[0])/6,b[1]+(c[1]-a[1])/6,
      c[0]-(d[0]-b[0])/6,c[1]-(d[1]-b[1])/6,...c);
  }
}

function band(top,bottom) {
  const path=new Path2D();
  curve(path,top,true);
  curve(path,[...bottom].reverse(),false);
  path.closePath();
  return path;
}

function stroke(ctx, points, color, width) {
  const path=new Path2D();
  curve(path,points,true);
  ctx.strokeStyle=color;
  ctx.lineWidth=width;
  ctx.stroke(path);
}

export function atlasBackdrop(image, side) {
  const canvas=document.createElement("canvas");
  canvas.width=950;
  canvas.height=1425;
  const ctx=canvas.getContext("2d");
  if (side) fill(ctx,sideWall,ramp(ctx,658,992,[[0,"#54231f"],[.6,"#713529"],[1,"#8a4736"]]));
  const visible=new Path2D();
  visible.rect(0,0,950,1425);
  if (side) visible.addPath(new Path2D(sideCut));
  ctx.clip(visible,"evenodd");
  ctx.drawImage(image,0,0,950,1425);
  if (!side) prepareFrontSkin(ctx);
  return canvas;
}

function drawVelum(ctx,{start,bend,tip}) {
  const [x,y]=tip;
  const medial=[bend[0]-12,bend[1]+32];
  const velum=band([start,bend,[x+7,y-4]],[[start[0]-4,start[1]+29],medial,[x-9,y+13]]);
  fill(ctx,velum,ramp(ctx,start[1],Math.max(y+27,start[1]+47),[[0,"#d99576"],[.49,"#b97457"],[1,"#864536"]]));
  const uvula=new Path2D();
  uvula.ellipse(x-3,y+10,8,14,.39,0,Math.PI*2);
  fill(ctx,uvula,"#c77d60");
  stroke(ctx,[[start[0]+3,start[1]+9],[bend[0]-2,bend[1]+10],[x,y+1]],"#f3bb955e",3);
}

function sideMandible(ctx,frame) {
  const [chinX,chinY]=frame.jaw([167,976]);
  const [floorX,floorY]=frame.jaw([297,949]);
  fill(ctx,`M${chinX} ${chinY} Q${floorX} ${floorY} 443 946 Q398 977 389 1021
    Q321 1048 271 1067 Q252 1043 224 1024 Q191 1012 ${chinX} ${chinY} Z`,
    ramp(ctx,944,1075,[[0,"#985443"],[.51,"#ad6d55"],[1,"#b7785a"]]));
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(...skull.hinge);
  ctx.translate(...skull.hinge);
  ctx.translate(frame.angle*34,0);
  ctx.rotate(-frame.angle);
  ctx.translate(-skull.hinge[0],-skull.hinge[1]);
  fill(ctx,"M111 813 Q158 808 192 859 Q223 904 293 912 Q399 932 472 857 Q481 858 474 879 Q438 959 365 978 Q277 987 245 1022 Q200 1033 127 1010 Q76 999 73 951 Q69 912 99 880 Z",
    ramp(ctx,807,1024,[[0,"#9d5944"],[.39,"#bb7556"],[.76,"#d29676"],[1,"#b97f65"]]));
  fill(ctx,"M117 840 Q145 847 169 842 Q185 911 252 919 Q330 939 408 916 Q433 906 458 876 Q451 929 407 952 Q353 967 275 962 Q210 965 182 983 Q134 997 121 957 Q108 918 117 840 Z",
    ramp(ctx,838,984,[[0,"#e4c396"],[.42,"#ad7858"],[.8,"#d0a477"],[1,"#f6d3a0"]]));
  stroke(ctx,[[128,850],[139,931],[159,964],[231,947],[332,949],[414,929]],"#f3d3a284",5);
  const teeth=[[130,821,34,52],[162,825,27,43],[186,832,20,33]];
  for(const [x,y,w,h] of teeth) {
    fill(ctx,`M${x-w/2} ${y} q${w*.49} -15 ${w} -2 q4 ${h*.28} -1 ${h*.67} q${-w*.55} ${h*.4} ${-w*.9} 0 Z`,
      ramp(ctx,y-10,y+h,[[0,"#fff4dd"],[.33,"#e9dabf"],[1,"#ae8b70"]]));
  }
  ctx.restore();
}

function tongueSide(ctx,frame) {
  const upper=frame.tongue.map(ring=>[ring.depth,ring.height]);
  const floor=frame.tongue.map((ring,i)=>[i===0?Math.min(ring.depth+42,upper[1][0]-8):ring.depth,ring.floor]);
  const [tipX,tipY]=upper[0];
  const {rootSlope,vallecula,hyoid}=frame.throat;
  const tipEdge=[tipX-5,tipY+12];
  const perimeter=[tipEdge,...upper,rootSlope,vallecula,[vallecula[0]-24,hyoid[1]+12],hyoid,...floor.slice(0,3).reverse()];
  const outline=new Path2D();
  outline.moveTo(...tipEdge);
  // Periodic control points keep both free tip and attached root curved.
  for(let i=0;i<perimeter.length;i++) {
    const a=perimeter.at(i-1),b=perimeter[i],c=perimeter[(i+1)%perimeter.length],d=perimeter[(i+2)%perimeter.length];
    outline.bezierCurveTo(b[0]+(c[0]-a[0])/6,b[1]+(c[1]-a[1])/6,
      c[0]-(d[0]-b[0])/6,c[1]-(d[1]-b[1])/6,...c);
  }
  outline.closePath();
  fill(ctx,outline,ramp(ctx,Math.min(...upper.map(p=>p[1])),floor[3][1],
    [[0,"#e1a286"],[.15,"#c47b66"],[.63,"#a64939"],[1,"#aa5a45"]]));
  ctx.save();
  ctx.clip(outline);
  for (let i=0;i<21;i++) {
    const u=i/20;
    stroke(ctx,[[mix(floor[0][0],hyoid[0],u),mix(floor[0][1],hyoid[1],u)],
      [mix(upper[1][0],upper[4][0],u),mix(upper[1][1],upper[4][1],u)+58],
      [mix(upper[0][0],upper[4][0],u),mix(upper[0][1],upper[4][1]-40,u)+13]],
    i%2?"#f2a5884d":"#8030274a",i%2?2.4:1.7);
  }
  ctx.restore();
  stroke(ctx,upper,"#f4b79b99",3.2);
}

function drawHypopharynx(ctx,frame) {
  const {hyoid,rootSlope,vallecula,epiglottis,epiglotticFoot,anteriorInlet,posteriorWall}=frame.throat;
  const [ex,ey]=epiglottis,[vx,vy]=vallecula,[fx,fy]=epiglotticFoot,[ax,ay]=anteriorInlet;
  const anterior=[rootSlope,[ex,ey],[ex-5,ey+42],[fx+17,fy],[ax+14,ay],[462,1067]];
  // Soft tissue under the tongue and around the inlet passes behind the hyoid
  // and overlaps the uncut laryngeal wall of the atlas at its lower edge.
  fill(ctx,"M279 1029 Q324 1004 378 978 Q422 966 461 970 Q524 979 555 1038 L542 1064 Q520 1063 502 1060 Q473 1066 454 1087 Q438 1100 410 1096 Q380 1085 349 1073 Q300 1061 279 1029 Z",
    ramp(ctx,979,1096,[[0,"#ac6954"],[.44,"#b7755f"],[1,"#a05846"]]));
  // The cavity narrows between the free edge of the epiglottis and the
  // posterior pharyngeal wall before entering the laryngeal vestibule.
  fill(ctx,band(anterior,posteriorWall),ramp(ctx,817,1080,[[0,"#75362c"],[.44,"#633025"],[.87,"#4b2620"],[1,"#7c4032"]]));
  stroke(ctx,posteriorWall,"#a9604bc2",7);
  const softTissue=`M${hyoid[0]-16} ${hyoid[1]-7} Q${vx-40} ${vy-12} ${vx} ${vy-8}
    Q${vx+7} ${vy+12} ${ex-14} ${ey+61} Q${ex+3} ${ey+58} ${ex-4} ${ey+83}
    Q${fx+16} ${fy+5} ${ax+13} ${ay+2} Q458 1064 433 1081
    Q408 1069 414 1037 Q405 1004 ${hyoid[0]-16} ${hyoid[1]-7} Z`;
  fill(ctx,softTissue,ramp(ctx,vy-12,1080,[[0,"#ac6350"],[.32,"#be7d65"],[.68,"#9a5040"],[1,"#b97660"]]));
  const epiglottisLeaf=`M${fx-9} ${fy+9} Q${vx-8} ${vy+13} ${ex-18} ${ey+47}
    Q${ex-8} ${ey+12} ${ex-4} ${ey+5} Q${ex+8} ${ey-9} ${ex+8} ${ey+7}
    Q${ex+8} ${ey+36} ${ex-7} ${ey+70} Q${fx+20} ${fy-8} ${fx+7} ${fy+12} Z`;
  fill(ctx,epiglottisLeaf,ramp(ctx,ey,fy+14,[[0,"#edcaaa"],[.33,"#c99479"],[1,"#b4755d"]]));
  stroke(ctx,[[ex+2,ey+5],[ex-6,ey+49],[fx+4,fy+2],[ax,ay],[443,1067]],"#f5c6a99c",3.5);
}

function sideLips(ctx,frame) {
  const [x,y]=frame.sideUpper;
  const [lowerX,lowerY]=frame.sideLower;
  const scale=frame.pose.round;
  fill(ctx,`M75 679 Q102 694 94 727 Q${x-30} ${y-25} ${x-27} ${y-16} Q${x-12} ${y-4} ${x} ${y} Q${x+22} ${y-7} 107 746 Q111 708 103 687 Z`,
    ramp(ctx,683,y+6,[[0,"#c6977a"],[.34,"#b58060"],[.79,"#ad6454"],[1,"#773d32"]]));
  const [jx,jy]=frame.jaw([80,944]);
  fill(ctx,`M${lowerX} ${lowerY} Q${lowerX-53-12*scale} ${lowerY-7} ${lowerX-41} ${lowerY+24} Q${jx-3} ${jy-23} ${jx} ${jy} Q${jx+36} ${jy-18} ${lowerX+26} ${lowerY+45} Q${lowerX+19} ${lowerY+11} ${lowerX} ${lowerY} Z`,
    ramp(ctx,lowerY,Math.max(jy,lowerY+55),[[0,"#8f463c"],[.18,"#cb8772"],[.55,"#bc8068"],[1,"#c89271"]]));
  stroke(ctx,[[lowerX-24,lowerY+10],[lowerX-13,lowerY+7],[lowerX-2,lowerY+7]],"#ffd2ad8c",3);
}

export function drawSideAnatomy(ctx,frame) {
  drawVelum(ctx,frame.velum);
  drawHypopharynx(ctx,frame);
  sideMandible(ctx,frame);
  tongueSide(ctx,frame);
  sideLips(ctx,frame);
}

const frontCenter=475;

// Fill the fixed plate's original lip area once. Sample its surrounding skin
// so the moving lip geometry meets the atlas without a visible matte edge.
function prepareFrontSkin(ctx) {
  const left=292,top=793,width=366,height=174;
  const patch=ctx.getImageData(left,top,width,height);
  const original=new Uint8ClampedArray(patch.data);
  const sampleRow=sampleY=>Array.from({length:width},(_,x)=>{
    const color=[0,0,0];
    for(let dx=-16;dx<=16;dx+=4) {
      const column=Math.max(0,Math.min(width-1,x+dx));
      const i=(sampleY*width+column)*4;
      for(let c=0;c<3;c++) color[c]+=original[i+c]/9;
    }
    return color;
  });
  const above=sampleRow(16),below=sampleRow(height-11);
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
    const fold=(x+left-frontCenter)/162;
    const vertical=(y+top-879)/69;
    const r=fold*fold+vertical*vertical;
    if(r>=1.18) continue;
    const blend=Math.min(1,(1.18-r)/.33);
    const weight=blend*blend*(3-2*blend);
    const yBlend=Math.min(1,Math.max(0,(y-24)/(height-44)));
    const i=(y*width+x)*4;
    const a=above[Math.round(x+(frontCenter-left-x)*yBlend*.15)];
    const b=below[Math.round(x+(frontCenter-left-x)*(1-yBlend)*.19)];
    const modulation=.62*Math.sin(13.318*x+18.774*y)+.42*Math.sin(x*3.69-y*27.82);
    for(let c=0;c<3;c++) {
      const base=mix(a[c],b[c],yBlend);
      patch.data[i+c]=mix(original[i+c],base+modulation,weight);
    }
  }
  ctx.putImageData(patch,left,top);
}

function lipGeometry(frame) {
  const {lipWidth:w,lipUpper:upper,lipLower:lower,pose}=frame;
  const cornerHeight=mix(upper,lower,.38)-pose.spread*5;
  const closed=lower-upper<1;
  const upperRim=[],upperEdge=[],lowerEdge=[],lowerRim=[];
  for(let i=0;i<=32;i++) {
    // Angular sampling gives a round aperture a true rounded corner rather
    // than forcing an oval through sparse, straight-edged control points.
    const t=-Math.cos(i*Math.PI/32), d=Math.abs(t);
    const taper=Math.sqrt(Math.max(0,1-t*t));
    const upperArch=taper**mix(1.48,.79,pose.round);
    const lowerArch=taper**mix(1.63,.83,pose.round);
    const bow=Math.exp(-((d-.29)**2)/.027)-.42*Math.exp(-(d*d)/.026);
    const x=frontCenter+w*t;
    const topY=mix(cornerHeight,upper,upperArch)-bow*upperArch*(3-2*pose.round);
    const bottomY=closed?topY:Math.max(topY,mix(cornerHeight,lower,lowerArch)+2*lowerArch*pose.round);
    const upperThickness=(22+17*pose.round-4*pose.spread)*(1+.37*bow)*taper;
    const lowerThickness=(29+15*pose.round-4*pose.lipBite)*(1-.17*d)*taper;
    const rimX=x+19*pose.round*t;
    upperRim.push([rimX,topY-upperThickness]);
    upperEdge.push([x,topY]);
    lowerEdge.push([x,bottomY]);
    lowerRim.push([rimX,bottomY+lowerThickness]);
  }
  return {upperRim,upperEdge,lowerEdge,lowerRim,closed};
}

function lipSurface(ctx,rim,edge,upper,round) {
  const outline=band(rim,edge);
  ctx.save();
  ctx.clip(outline);
  const mid=rim.length>>1;
  const outer=rim[mid][1], wet=edge[mid][1];
  const material=upper?[
    [0,"#bd8271"],[.18,"#c08174"],[.51,"#a85e53"],[.81,"#985247"],[1,"#743a39"]
  ]:[
    [0,"#b07565"],[.33,"#c18071"],[.59,"#cb8c7e"],[.83,"#b46b60"],[1,"#803d3b"]
  ];
  fill(ctx,outline,ramp(ctx,outer,wet,material));
  const x0=rim[0][0],x1=rim.at(-1)[0];
  const sideShade=ctx.createLinearGradient(x0,0,x1,0);
  sideShade.addColorStop(0,"#5c362c93");
  sideShade.addColorStop(.18,"#58272522");
  sideShade.addColorStop(.5,"#f7c6a937");
  sideShade.addColorStop(.81,"#58272530");
  sideShade.addColorStop(1,"#5c362c93");
  fill(ctx,outline,sideShade);
  // Gloss follows surface curvature. The lower lip turns toward the light.
  if(!upper) {
    const highlight=rim.slice(5,-5).map((p,j)=>{
      const k=j+5, t=(k-mid)/mid;
      return [p[0],mix(p[1],edge[k][1],.47+.14*t*t)];
    });
    stroke(ctx,highlight,"#ffe9d44c",3.5+round*1.4);
  }
  for(let i=3;i<rim.length-3;i++) {
    const a=rim[i],b=edge[i],t=(i-mid)/mid;
    const start=.14+.18*Math.sin(i*2.37)**2;
    stroke(ctx,[[a[0]+t*3,mix(a[1],b[1],start)],
      [a[0]-t*1.5,mix(a[1],b[1],.52)],[b[0]-t*3,mix(a[1],b[1],.77+.12*Math.cos(i*1.49))]],
      i%3?"#fdd5b931":"#6839323a",i%3?1.1:1.25);
  }
  ctx.restore();
  stroke(ctx,rim.slice(2,-2),upper?"#ffe0c049":"#d9a18a25",1.6);
}

function ovalShade(ctx,x,y,rx,ry,stops) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(rx,ry);
  const ink=ctx.createRadialGradient(-.16,-.16,0,0,0,1);
  for(const [at,color] of stops) ink.addColorStop(at,color);
  const oval=new Path2D();
  oval.ellipse(0,0,1,1,0,0,Math.PI*2);
  fill(ctx,oval,ink);
  ctx.restore();
}

function frontMuscleRelief(ctx,frame) {
  const {pose,lipWidth:w,lipLower,chinDrop}=frame;
  const cornerY=mix(frame.lipUpper,lipLower,.43);
  for(const side of [-1,1]) {
    const x=frontCenter+side*(w+12);
    ovalShade(ctx,x,cornerY+4,25+Math.max(pose.spread,pose.round)*9,31,[[0,"#794f434e"],[.55,"#925e471e"],[1,"#9c665300"]]);
    ovalShade(ctx,x+side*24,cornerY-18,31,57,[[0,"#e6bd9638"],[1,"#d9a07f00"]]);
  }
  ovalShade(ctx,frontCenter,lipLower+36,104-pose.round*26,27,
    [[0,"#86544455"],[.62,"#935c4526"],[1,"#8f564600"]]);
  ovalShade(ctx,frontCenter,1021+chinDrop*.62,129,75,
    [[0,"#e4b7914f"],[.68,"#d2a58220"],[1,"#cfa57b00"]]);
  if(chinDrop>5) ovalShade(ctx,frontCenter+2,1088+chinDrop*.24,188,31,
    [[0,"#77463230"],[.5,"#8f57461c"],[1,"#99655000"]]);
}

const upperTeeth=[
  {offset:16,width:31,height:46,depth:0,cusp:1},
  {offset:44,width:25,height:42,depth:5,cusp:1},
  {offset:67,width:22,height:44,depth:12,cusp:7},
  {offset:86,width:18,height:32,depth:23,cusp:4},
  {offset:101,width:15,height:24,depth:35,cusp:3}
];
const lowerTeeth=[
  {offset:12,width:22,height:32,depth:2,cusp:1},
  {offset:33,width:20,height:30,depth:6,cusp:1},
  {offset:52,width:18,height:32,depth:12,cusp:5},
  {offset:69,width:16,height:26,depth:21,cusp:3},
  {offset:83,width:13,height:22,depth:29,cusp:2}
];

function drawEnamel(ctx,teeth,upper,edgeY) {
  const direction=upper?1:-1;
  for(let i=teeth.length-1;i>=0;i--) for(const side of [-1,1]) {
    const {offset,width,height,depth,cusp}=teeth[i];
    ctx.save();
    ctx.translate(frontCenter+side*offset,edgeY-direction*depth*.25);
    ctx.rotate(side*direction*depth*.004);
    ctx.scale(side,direction);
    const w=width/2,h=height;
    const path=new Path2D();
    path.moveTo(-w*.78,-h);
    path.bezierCurveTo(-w*1.05,-h*.78,-w*1.03,-h*.27,-w*.91,-6);
    path.bezierCurveTo(-w*.78,-1,-w*.15,cusp+1,w*.04,cusp);
    path.bezierCurveTo(w*.33,cusp,w*.77,-2,w*.88,-7);
    path.bezierCurveTo(w*.97,-h*.33,w*.91,-h*.83,w*.67,-h);
    path.quadraticCurveTo(0,-h-3,-w*.78,-h);
    const enamel=upper?[[0,"#a98b6b"],[.32,"#fff1d1"],[.72,"#f0dcb9"],[1,"#d4b990"]]
      :[[0,"#876452"],[.35,"#d3b895"],[.72,"#e5caa8"],[1,"#ad8d72"]];
    fill(ctx,path,ramp(ctx,-h,cusp,enamel));
    ctx.save();
    ctx.clip(path);
    const shading=ctx.createLinearGradient(-w,0,w,0);
    shading.addColorStop(0,"#5f3e3355");shading.addColorStop(.27,"#fff7d226");
    shading.addColorStop(.61,"#fffad23c");shading.addColorStop(1,"#5f3e335f");
    fill(ctx,path,shading);
    if(depth) {
      ctx.globalAlpha=.59*depth/35;
      fill(ctx,path,"#5d3226");
    }
    ctx.restore();
    ctx.restore();
  }
}

function frontTongue(ctx,frame) {
  // Project the same cross-sections as the sagittal model, with perspective
  // depth and the aperture doing the occlusion. A single surface avoids gaps.
  const rings=frame.tongue.map(ring=>Array.from({length:17},(_,i)=>{
    const t=i/8-1;
    const [x,y,depth]=frame.tongueAt(ring,t);
    const perspective=1-(depth-155)*.00115;
    return [frontCenter+x*perspective,919+(y-800)*.47+(depth-155)*.085-6*(1-t*t)];
  }));
  const outline=new Path2D();
  const outer=rings.map(line=>line[0]);
  const right=rings.map(line=>line.at(-1)).reverse();
  curve(outline,outer,true);
  curve(outline,rings.at(-1).slice(1),false);
  curve(outline,right,false);
  const edge=rings[0].map(([x,y])=>[x,y+15]).reverse();
  curve(outline,edge,false);
  outline.closePath();
  const high=Math.min(...rings.map(line=>line[8][1]));
  fill(ctx,outline,ramp(ctx,high,Math.max(high+18,rings[0][8][1]+21),
    [[0,"#743032"],[.28,"#af5653"],[.55,"#ca7770"],[1,"#813738"]]));
  ctx.save();
  ctx.clip(outline);
  stroke(ctx,rings.map(line=>line[8]),"#7b363875",2);
  ctx.restore();
}

export function drawFrontAnatomy(ctx,frame) {
  frontMuscleRelief(ctx,frame);
  const {upperRim,upperEdge,lowerRim,lowerEdge,closed}=lipGeometry(frame);
  const {lipUpper,lipLower,lipWidth,pose,incisorDrop}=frame;
  if(!closed) {
    const opening=band(upperEdge,lowerEdge);
    ctx.save();
    ctx.clip(opening);
    fill(ctx,opening,ramp(ctx,lipUpper-13,lipLower+6,[[0,"#512828"],[.38,"#2c151a"],[.66,"#3c1b21"],[1,"#733734"]]));
    frontTongue(ctx,frame);
    drawEnamel(ctx,lowerTeeth,false,873+incisorDrop);
    drawEnamel(ctx,upperTeeth,true,884.5);
    // The protruded lip tube shades the recessed teeth on rounded vowels.
    if(pose.round>.05) {
      ctx.globalAlpha=.91*pose.round**1.45;
      fill(ctx,opening,ramp(ctx,lipUpper,lipLower,[[0,"#3d1d21"],[.52,"#291518"],[1,"#5e3030"]]));
    }
    ctx.restore();
  }
  lipSurface(ctx,upperRim,upperEdge,true,pose.round);
  lipSurface(ctx,lowerRim,lowerEdge,false,pose.round);
  // Both lip margins meet at the modiolus. Keep the closure line thin at
  // the corners and let enamel be visible only through the real aperture.
  stroke(ctx,upperEdge.slice(1,-1),closed?"#783b31cf":"#55292486",closed?2.6:1.4);
  if (pose.lipBite>.5) {
    ovalShade(ctx,frontCenter,lipLower+4,lipWidth*.57,7,[[0,"#ffccb871"],[1,"#edb28f00"]]);
  }
}
