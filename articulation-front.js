// Frontal lip and jaw motion uses the same pose and release stage as the side view.
function paintFrontArticulation(canvas, pose, model, flow, flowProgress) {
  const ctx = articulationCanvas(canvas, 300, 270);
  if (!ctx) return;
  const x = 150, mouthY = 171.5;
  const {jaw, lips} = pose;
  const drop = jaw * .32;
  if (model.complete && model.naturalWidth) {
    // Stretch below the lip seam and taper back to an anchored neck.
    const y = 7, left = 26, size = 248;
    const seam = (mouthY - y) / size;
    const jawEnd = .85;
    const {naturalWidth: width, naturalHeight: height} = model;
    ctx.drawImage(model, 0, 0, width, height * seam, left, y, size, size * seam);
    ctx.drawImage(model, 0, height * seam, width, height * (jawEnd - seam),
                  left, mouthY, size, size * (jawEnd - seam) + drop);
    ctx.drawImage(model, 0, height * jawEnd, width, height * (1 - jawEnd),
                  left, y + size * jawEnd + drop, size, size * (1 - jawEnd) - drop);
  } else {
    ctx.fillStyle = "#c4bbb5";
    ctx.fill(new Path2D("M116 199v50h68v-50 M72 122a78 105 0 1 0 156 0a78 105 0 1 0-156 0"));
    ctx.strokeStyle = "#9a908a";
    ctx.stroke(new Path2D("M110 129q10-6 20 0 M170 129q10-6 20 0 M145 150q5 4 10 0"));
  }

  // Cover the mannequin's static lip seam with a feathered clay-colored patch.
  ctx.save();
  ctx.translate(x, mouthY + drop * .55);
  ctx.scale(42, 19 + drop * .5);
  const skin = ctx.createRadialGradient(0, 0, .65, 0, 0, 1);
  skin.addColorStop(0, "#c0bab7");
  skin.addColorStop(.82, "#c0bab7b0");
  skin.addColorStop(1, "#c0bab700");
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const rounding = Math.max(0, lips - 4);
  const spread = Math.max(0, -lips);
  const width = 22 + spread * .72 - rounding * .70;
  const gap = jaw < .5 ? 0 : .68 * jaw + rounding * .20;
  const upper = Math.min(gap * .34, 5 + rounding * .1);
  const lower = gap - upper;
  const bow = 3.7 + rounding * .15;
  const left = x - width, right = x + width;
  const cornerY = mouthY + lower * .16;
  const opening = new Path2D(`M${left} ${cornerY}
    Q${x - width * .55} ${mouthY - upper} ${x} ${mouthY - upper}
    Q${x + width * .55} ${mouthY - upper} ${right} ${cornerY}
    Q${x + width * .54} ${mouthY + lower} ${x} ${mouthY + lower}
    Q${x - width * .54} ${mouthY + lower} ${left} ${cornerY}Z`);
  const outer = new Path2D(`M${left} ${cornerY}
    Q${x - width * .60} ${mouthY - upper - bow * 1.2} ${x} ${mouthY - upper - bow}
    Q${x + width * .60} ${mouthY - upper - bow * 1.2} ${right} ${cornerY}
    Q${x + width * .61} ${mouthY + lower + bow} ${x} ${mouthY + lower + bow}
    Q${x - width * .61} ${mouthY + lower + bow} ${left} ${cornerY}Z`);
  const clay = ctx.createLinearGradient(0, mouthY - upper - bow, 0, mouthY + lower + bow);
  clay.addColorStop(0, "#cfb9b1");
  clay.addColorStop(.43, "#a97e7c");
  clay.addColorStop(1, "#ceb4ac");
  ctx.fillStyle = clay;
  ctx.fill(outer);
  ctx.strokeStyle = "#665153";
  ctx.lineWidth = 1;
  if (gap < .8) {
    ctx.stroke(new Path2D(`M${left} ${mouthY} Q${x} ${mouthY - 1.5} ${right} ${mouthY}`));
  } else {
    ctx.fillStyle = "#302129";
    ctx.fill(opening);
    ctx.save();
    ctx.clip(opening);
    if (rounding < 4) {
      ctx.fillStyle = "#e8ded0";
      ctx.fillRect(left, mouthY - upper - 1, width * 2, Math.min(4, gap * .53));
    }
    if (gap > 8) {
      ctx.fillStyle = "#925460";
      ctx.beginPath();
      ctx.ellipse(x, mouthY + lower + 1, width * .63, 4.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  if (flow === "aspiration") {
    const strength = Math.sin(Math.PI * flowProgress);
    ctx.strokeStyle = "#abf5ff";
    ctx.lineWidth = 1.55;
    for (const distance of [0, 1, 2]) {
      ctx.globalAlpha = strength * (.9 - distance * .23);
      const radius = width + 5 + 9 * distance + 6 * flowProgress;
      for (const angle of [0, Math.PI]) {
        ctx.beginPath();
        ctx.ellipse(x, mouthY + lower * .36, radius, radius * .43, 0, angle - .55, angle + .55);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }
}
