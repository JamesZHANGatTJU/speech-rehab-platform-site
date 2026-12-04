import {interpolateAnatomy} from "./articulation-pose.mjs";

// Both projections use the same head rig. Coordinates are registered to the atlas in
// a 950 × 1425 coordinate system. Depth increases towards the back of the head.
export const mix = (a, b, t) => a + (b - a) * t;
export const skull = {
  hinge: [552, 650], incisor: [127, 753], ridge: [187, 714],
  postalveolar: [248, 688], palate: [324, 680], palateEnd: [402, 650],
  choana: [522, 606], glottis: [492, 1070]
};

const frontContacts = {
  alveolar: [187, 715], alveolarNasal: [187, 715], lateral: [187, 715],
  dental: [148, 746], dentalFriction: [148, 746], retroflex: [248, 690],
  retroflexFriction: [248, 690], rhotic: [234, 747], apical: [154, 770]
};

function jawPoint([depth, height], angle) {
  const [x, y] = skull.hinge;
  return [x + (depth-x)*Math.cos(angle) + (height-y)*Math.sin(angle) + angle*34,
    y - (depth-x)*Math.sin(angle) + (height-y)*Math.cos(angle)];
}

function targetTongue(pose, stage) {
  const tip = [155-(pose.tipZ-.65)*125, 803-(pose.tip+.48)*193];
  const blade = [227-(pose.bladeZ-.43)*115, 784-(pose.blade+.41)*174];
  const dorsum = [321, 777-(pose.front+.37)*225];
  const back = [431+pose.round*8, 797-(pose.back+.40)*169];
  const root = [504+(pose.root+.54)*84, 869-(pose.root+.54)*95];
  const released = stage?.flow === "aspiration" || stage?.flow === "burst";
  if (!released) {
    const anchor = frontContacts[stage?.target];
    if (anchor) {
      const gap = stage.flow === "frication" ? 10 : 0;
      tip[0] = anchor[0];
      tip[1] = anchor[1]+gap;
      if (stage.target.startsWith("retroflex")) {
        blade[0] = Math.max(blade[0], tip[0]+23);
        blade[1] = Math.max(blade[1], tip[1]+43);
      }
    }
    if (stage?.target?.startsWith("palatal")) dorsum[1] = skull.palate[1]+(stage.flow === "frication" ? 12 : 3);
    if (stage?.target?.startsWith("velar")) {
      back[0] = 456;
      back[1] = stage.target === "velarNasal" ? 707 : stage.flow === "frication" ? 722 : 697;
    }
  }
  return [tip, blade, dorsum, back, root];
}

export function buildArticulationFrame(previous, stage, progress) {
  const pose = interpolateAnatomy(previous,stage,progress);
  const angle = .012+.53*pose.jaw+.024*pose.opening;
  const jaw = point => jawPoint(point,angle);
  const before = targetTongue(interpolateAnatomy(null,previous,1),previous);
  const after = targetTongue(interpolateAnatomy(null,stage,1),stage);
  const floors = [847,893,914,926,935];
  const widths = [28,100,121,111,74];
  const tongue = before.map(([x,y],i) => {
    const depth = mix(x,after[i][0],progress);
    const height = mix(y,after[i][1],progress);
    const floor=mix(jaw([depth,floors[i]])[1],floors[i],i/5);
    return {depth,height,floor,width:widths[i]*(1-.95*pose.sides)};
  });
  // A ring describes a volume and its sagittal centerline. Lower the margins for a
  // lateral airway and keep the tip contact independent of the margins.
  const tongueAt = (ring, cross) => [ring.width*cross,
    ring.height+(ring.floor-ring.height)*(.26+.75*pose.sides)*cross*cross,ring.depth];
  // Register the two walls of the hypopharynx separately. The mobile anterior
  // wall spans tongue base, vallecula and epiglottis above the laryngeal inlet.
  const root=tongue.at(-1);
  const rootPull=(root.depth-504)*.65;
  const hyoid=[377+pose.jaw*31,977+pose.jaw*83];
  const throat={
    hyoid,
    rootSlope:[root.depth+4,902+pose.jaw*53],
    vallecula:[491+rootPull,942+pose.jaw*55],
    epiglottis:[534+rootPull+pose.jaw*23,858+pose.jaw*43],
    epiglotticFoot:[477+rootPull*.55,986+pose.jaw*38],
    anteriorInlet:[450+rootPull*.24,1037+pose.jaw*31],
    posteriorInlet:[553,1027],
    posteriorWall:[[579,813],[581,906],[570,978],[553,1027],[532,1068]]
  };
  const bite = pose.lipBite;
  const sideUpper = [100-25*pose.round,773-5*pose.round];
  const sideLower = [sideUpper[0]+27*bite,mix(sideUpper[1]+98*pose.opening,753,bite)];
  // In the frontal projection, the upper dental arch is skull-fixed. The
  // lower arch and chin both use the transform about the mandibular condyle.
  const incisorDrop = jaw([132,830])[1]-jawPoint([132,830],.012)[1];
  const chinDrop = jaw([153,975])[1]-jawPoint([153,975],.012)[1];
  const lipUpper = 874-4*pose.round-15*pose.opening-10*bite;
  const lipLower = mix(lipUpper+pose.opening*51+incisorDrop*.74,888,bite);
  const velum = {
    start: skull.palateEnd,
    bend: [mix(497,478,pose.velum), mix(655,685,pose.velum)],
    tip: [mix(565,523,pose.velum), mix(667,757,pose.velum)]
  };
  return {pose,angle,jaw,tongue,tongueAt,throat,sideUpper,sideLower,lipUpper,lipLower,velum,
    incisorDrop,chinDrop,lipWidth:143+36*pose.spread-85*pose.round-18*pose.opening};
}
