import {buildArticulationFrame,mix,skull} from "./articulation-model.mjs";
import {atlasBackdrop,drawSideAnatomy,drawFrontAnatomy} from "./articulation-anatomy.mjs";

const constrictions={
  alveolar:skull.ridge, alveolarNasal:skull.ridge, lateral:skull.ridge,
  dental:skull.incisor, retroflex:skull.postalveolar, palatal:skull.palate,
};

function contactPoint(stage,frame) {
  const target=stage.target;
  if(target==="labiodental") return skull.incisor;
  if(target?.startsWith("bilabial")) return frame.sideUpper;
  if(target?.startsWith("velar")) {
    const back=frame.tongue[3];
    return [back.depth,back.height];
  }
  return constrictions[target?.replace(/Friction$/u,"")];
}

function airRoute(frame,flow) {
  const {anteriorInlet,posteriorInlet,epiglottis,epiglotticFoot,posteriorWall}=frame.throat;
  const tail=[skull.glottis,[mix(anteriorInlet[0]+14,posteriorInlet[0],.53),1032],
    [mix(epiglotticFoot[0]+18,posteriorWall[2][0],.57),973],
    [mix(epiglottis[0]+9,posteriorWall[1][0],.58),epiglottis[1]+35]];
  if(flow==="nasal") return [...tail,[568,760],[554,663],skull.choana,[414,614],[269,618],[117,624],[34,629],[4,625]];
  const roof=[760,712,684,669];
  const oral=frame.tongue.slice(0,4).map((ring,i)=>[ring.depth,mix(roof[i],ring.height+(flow==="lateral"?19:0),.51)]).reverse();
  return [...tail,[547,798],...oral,[(frame.sideUpper[0]+frame.sideLower[0])*.5,
    (frame.sideUpper[1]+frame.sideLower[1])*.5],[22,frame.sideLower[1]-9],[1,frame.sideLower[1]-5]];
}

function airParticles(ctx,frame,flow,progress) {
  const route=airRoute(frame,flow);
  const color=flow==="lateral"?"116,254,167":flow==="frication"?"255,221,141":"115,242,253";
  const count=flow==="aspiration"?23:15;
  for(let i=0;i<count;i++) {
    const t=(i/count+progress*1.41)%1, travel=t*(route.length-1);
    const part=Math.min(Math.floor(travel),route.length-2);
    const a=route[part], b=route[part+1], local=travel-part;
    const plume=Math.pow(t,5)*Math.sin(i*2.39)*(flow==="aspiration"?29:7);
    ctx.beginPath();
    ctx.arc(mix(a[0],b[0],local),mix(a[1],b[1],local)+plume,4.4+t*2,0,Math.PI*2);
    ctx.fillStyle="rgba("+color+","+(.95-t*.47)+")";
    ctx.fill();
  }
}

function muscleTrace(ctx,frame,stage) {
  const activeJaw=frame.pose.jaw>.095;
  const closed=stage.target?.startsWith("bilabial") && frame.pose.opening<.09;
  if(!activeJaw && !closed) return null;
  if(closed) {
    const [x,y]=frame.sideLower;
    ctx.strokeStyle="#ffdfbbc9";
    ctx.lineWidth=3;
    for(let i=0;i<3;i++) {
      ctx.beginPath();ctx.arc(x+5+i*5,y,17+i*3,1.7,4.4);ctx.stroke();
    }
    return;
  }
  const start=frame.jaw([162,972]), end=[375,993];
  ctx.strokeStyle="#ffdeb5cf";
  ctx.lineWidth=2.7;
  for(let i=0;i<4;i++) {
    ctx.beginPath();
    ctx.moveTo(start[0]+i*3,start[1]+i*4);
    ctx.quadraticCurveTo(277,1010+i*5,end[0],end[1]+i*3);
    ctx.stroke();
  }
}

function frontOverlays(ctx,frame,stage,fraction,options) {
  if(options.air && stage.flow==="lateral" && frame.pose.sides>.04) {
    for(const sign of [-1,1]) for(let i=0;i<4;i++) {
      const t=(i/4+fraction*1.7)%1;
      ctx.beginPath();
      ctx.arc(475+sign*frame.lipWidth*(.67+.56*t),mix(frame.lipUpper,frame.lipLower,.55)+14*t,4,0,Math.PI*2);
      ctx.fillStyle="rgba(123,255,174,"+(.85-.61*t)+")";
      ctx.fill();
    }
  }
  if(options.air && stage.flow==="nasal" && frame.pose.velum>.38) {
    for(const x of [440,510]) for(let i=0;i<5;i++) {
      const t=(i/5+fraction*1.25)%1;
      ctx.beginPath();ctx.ellipse(x+(x-475)*t*.23,765+53*t,4+2*t,3+2*t,0,0,Math.PI*2);
      ctx.fillStyle="rgba(119,244,254,"+(.91-.77*t)+")";ctx.fill();
    }
  }
  if(options.air && stage.flow==="aspiration" && frame.pose.opening>.17) {
    for(let i=0;i<14;i++) {
      const t=(i/14+fraction*1.7)%1;
      const angle=i*2.399;
      const y=mix(frame.lipUpper,frame.lipLower,.51);
      ctx.beginPath();ctx.arc(475+Math.cos(angle)*t*102,y+Math.sin(angle)*t*47,3+7*t,0,Math.PI*2);
      ctx.fillStyle="rgba(156,250,255,"+(.9-.78*t)+")";ctx.fill();
    }
  }
  if(options.touch && stage.target==="labiodental" && frame.pose.lipBite>.65) {
    ctx.beginPath();ctx.ellipse(475,frame.lipLower,28,7,0,0,Math.PI*2);
    ctx.lineWidth=3;ctx.strokeStyle="#ffe8a2";ctx.stroke();
  }
}
function viewport(canvas) {
  const w=canvas.clientWidth, h=canvas.clientHeight;
  if (!w || !h) return null;
  const ratio=Math.min(window.devicePixelRatio||1,2,Math.sqrt(1100000/(w*h)));
  const px=Math.round(w*ratio),py=Math.round(h*ratio);
  if (canvas.width!==px || canvas.height!==py) {
    canvas.width=px;
    canvas.height=py;
  }
  const context=canvas.getContext("2d");
  const width=950,height=1425;
  const scale=Math.min(w/(width*.942),h/height);
  const x=(w-width*scale)/2,y=(h-height*scale)/2;
  context.setTransform(ratio,0,0,ratio,0,0);
  context.clearRect(0,0,w,h);
  return {context,x,y,scale,w,h};
}

function glottisInset(ctx,w,h,voiced,phase) {
  const radius=Math.min(32,w*.09,h*.145);
  const x=w-radius-12,y=h-radius-24;
  ctx.save();
  const gradient=ctx.createRadialGradient(x,y,0,x,y,radius);
  gradient.addColorStop(0,"#412126");
  gradient.addColorStop(.72,"#83504a");
  gradient.addColorStop(1,"#bf8572");
  ctx.fillStyle=gradient;
  ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fill();
  ctx.lineWidth=1.3;ctx.strokeStyle="#e4ab93";ctx.stroke();
  const opening=(voiced?.085+.045*Math.sin(phase*38)**2:.37)*radius;
  for (const sign of [-1,1]) {
    ctx.strokeStyle="#f1dfcb";
    ctx.lineWidth=Math.max(2,radius*.12);
    ctx.beginPath();
    ctx.moveTo(x,y-radius*.58);
    ctx.quadraticCurveTo(x+sign*opening,y-radius*.10,x+sign*opening*1.5,y+radius*.45);
    ctx.stroke();
  }
  ctx.fillStyle="#fff0db";
  ctx.textAlign="center";
  ctx.font="11px sans-serif";
  ctx.fillText("声门示意",x,y+radius+13);
  ctx.restore();
}

function makeProjection(title, key) {
  const figure=document.createElement("figure");
  const pane=document.createElement("div");
  const canvas=document.createElement("canvas");
  const caption=document.createElement("figcaption");
  figure.className="art-projection art-"+key+"-projection";
  pane.className="art-projection-pane";
  canvas.setAttribute("role","img");
  canvas.setAttribute("aria-label",title);
  caption.textContent=title;
  pane.append(canvas);
  figure.append(pane,caption);
  return {figure,pane,canvas};
}

async function loadPlate(path) {
  const image=new Image();
  image.src=new URL(path,import.meta.url);
  await image.decode();
  return image;
}

export async function createArticulationProjections() {
  const [profile,portrait]=await Promise.all([loadPlate("./articulation-atlas-side.webp"),loadPlate("./articulation-atlas-front.webp")]);
  const sideBackground=atlasBackdrop(profile,true), frontBackground=atlasBackdrop(portrait,false);
  const element=document.createElement("div");
  element.className="art-dual-view";
  const side=makeProjection("侧面矢状剖视 · 舌位、软腭与喉部","side");
  const front=makeProjection("正面口型 · 唇齿与下颌","front");
  element.append(side.figure,front.figure);
  let state={frame:buildArticulationFrame(null,null,0),stage:null,elapsed:0,fraction:0};
  let options={air:true,touch:true,voice:false,muscle:true};
  let frameId=0;

  function render() {
    frameId=0;
    const {frame,stage,elapsed,fraction}=state;
    if(!side.figure.hidden) {
      const size=viewport(side.canvas);
      if(size) {
        const {context:ctx,x,y,scale,w,h}=size;
        ctx.save();
        ctx.translate(x,y);
        ctx.scale(scale,scale);
        ctx.drawImage(sideBackground,0,0);
        drawSideAnatomy(ctx,frame);
        const touch=options.touch && stage && elapsed>.65 && stage.flow!=="aspiration"
          && stage.flow!=="burst" && contactPoint(stage,frame);
        if(touch) {
          ctx.beginPath();ctx.arc(...touch,14,0,Math.PI*2);
          ctx.strokeStyle="#ffe3ad";ctx.lineWidth=3;ctx.stroke();
        }
        if(options.air && stage?.flow && elapsed>.22 && (stage.flow!=="nasal" || frame.pose.velum>.38)) {
          airParticles(ctx,frame,stage.flow,fraction);
        }
        if(options.muscle && stage && elapsed>.35) muscleTrace(ctx,frame,stage);
        ctx.restore();
        if(options.voice) glottisInset(ctx,w,h,stage?.voiced,fraction);
      }
    }
    if(!front.figure.hidden) {
      const size=viewport(front.canvas);
      if(size) {
        const {context:ctx,x,y,scale}=size;
        ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
        ctx.drawImage(frontBackground,0,0);
        drawFrontAnatomy(ctx,frame);
        if(stage) frontOverlays(ctx,frame,stage,fraction,options);
        ctx.restore();
      }
    }
  }

  function resize() {
    if(!frameId) frameId=requestAnimationFrame(render);
  }

  const observer=new ResizeObserver(resize);
  observer.observe(element);
  return {
    element,
    resize,
    setView(view) {
      element.dataset.projections=view;
      side.figure.hidden=view==="front";
      front.figure.hidden=view==="side";
      resize();
    },
    setOverlays(next) {
      options={...next};
      resize();
    },
    frame(previous,stage,elapsed,fraction) {
      state={frame:buildArticulationFrame(previous,stage,elapsed),stage,elapsed,fraction};
      resize();
    },
    dispose() {
      cancelAnimationFrame(frameId);
      observer.disconnect();
      element.remove();
    }
  };
}
