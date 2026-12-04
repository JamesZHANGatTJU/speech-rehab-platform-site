export const neutralAnatomy = {
  jaw: .025, opening: .13, spread: .05, round: 0, lipBite: 0, velum: 0,
  tipZ: .65, bladeZ: .43, tip: -.48, blade: -.41, front: -.37, back: -.40, root: -.54,
  sides: 0, groove: .02
};
const targets = {
  bilabial: {opening: 0, jaw: 0, round: .13},
  bilabialNasal: {opening: 0, jaw: 0, round: .10, velum: 1},
  labiodental: {opening: .12, lipBite: 1, jaw: .015},
  alveolar: {tipZ: .69, tip: -.16, blade: -.31, opening: .17},
  alveolarNasal: {tipZ: .69, tip: -.16, blade: -.31, opening: .17, velum: 1},
  lateral: {tipZ: .69, tip: -.16, blade: -.31, opening: .27, sides: .15},
  dental: {tipZ: .76, bladeZ: .53, tip: -.205, blade: -.24, opening: .14, spread: .14, groove: .035},
  dentalFriction: {tipZ: .74, bladeZ: .53, tip: -.244, blade: -.255, opening: .22, spread: .25, groove: .056},
  retroflex: {tipZ: .46, bladeZ: .33, tip: -.089, blade: -.34, front: -.37, opening: .24, groove: .035},
  retroflexFriction: {tipZ: .44, bladeZ: .30, tip: -.132, blade: -.37, front: -.39, opening: .24, groove: .054},
  palatal: {tipZ: .68, tip: -.51, blade: -.11, front: -.055, back: -.29, spread: .30, opening: .20},
  palatalFriction: {tipZ: .68, tip: -.51, blade: -.15, front: -.10, back: -.29, spread: .30, opening: .22, groove: .044},
  velar: {tip: -.49, blade: -.36, front: -.245, back: -.035, root: -.40, opening: .22},
  velarFriction: {tip: -.49, blade: -.36, front: -.255, back: -.11, root: -.40, opening: .25},
  velarNasal: {tip: -.48, blade: -.37, front: -.253, back: -.096, root: -.41, opening: .25, velum: 1},
  a: {jaw: .23, opening: .97, tip: -.60, blade: -.57, front: -.53, back: -.48, root: -.57},
  o: {jaw: .113, opening: .45, round: .73, tip: -.54, blade: -.49, front: -.41, back: -.25},
  e: {jaw: .109, opening: .46, spread: .23, tip: -.54, blade: -.46, front: -.37, back: -.27},
  ê: {jaw: .103, opening: .43, spread: .43, tip: -.51, blade: -.37, front: -.24, back: -.34},
  i: {jaw: .036, opening: .25, spread: .75, tip: -.51, blade: -.23, front: -.105, back: -.34},
  u: {jaw: .047, opening: .32, round: 1, tip: -.55, blade: -.49, front: -.38, back: -.15},
  ü: {jaw: .043, opening: .32, round: 1, tip: -.53, blade: -.25, front: -.12, back: -.34},
  apical: {opening: .23, spread: .31, tipZ: .72, bladeZ: .49, tip: -.265, blade: -.268, front: -.32, groove: .035},
  rhotic: {opening: .30, tipZ: .43, bladeZ: .31, tip: -.165, blade: -.37, front: -.34}
};
const articulated = new Map(Object.entries(targets).map(([key, angles]) => [key, {...neutralAnatomy, ...angles}]));
const released = new Map();
for (const [key, target] of articulated) {
  released.set(key, {...target, opening: Math.max(.38, target.opening), jaw: Math.max(.077, target.jaw),
    tip: Math.min(-.24, target.tip - .095), blade: target.blade - .045, front: target.front - .055, back: target.back - .065});
}
const fricated = new Map([
  ["dental", articulated.get("dentalFriction")],
  ["retroflex", articulated.get("retroflexFriction")],
  ["palatal", articulated.get("palatalFriction")]
]);
const names = Object.keys(neutralAnatomy);
const phasePose = stage => {
  if (!stage) return neutralAnatomy;
  if (stage.flow === "aspiration" || stage.flow === "burst") return released.get(stage.target) || neutralAnatomy;
  if (stage.flow === "frication" && fricated.has(stage.target)) return fricated.get(stage.target);
  return articulated.get(stage.target) || neutralAnatomy;
};

export function interpolateAnatomy(previousStage, stage, progress) {
  const before = phasePose(previousStage), after = phasePose(stage);
  const pose = {};
  for (const key of names) pose[key] = before[key] + (after[key] - before[key]) * progress;
  return pose;
}
