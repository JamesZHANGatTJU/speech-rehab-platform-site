// Frontal lip and jaw motion uses the same pose and release stage as the side view.
function paintFrontArticulation(canvas, pose, model, flow, flowProgress = 0) {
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
  clay.addColorStop(0, "#d4beb6");
  clay.addColorStop(.43, "#ab807e");
  clay.addColorStop(1, "#cfb5ad");
  ctx.fillStyle = clay;
  ctx.fill(outer);
  ctx.strokeStyle = "#665153";
  ctx.lineWidth = 1;

  // Subtle upper/lower lip highlight and corner shade for depth on the matte mannequin.
  ctx.save();
  ctx.strokeStyle = "rgb(248 232 224 / .38)";
  ctx.lineWidth = 1.1;
  ctx.stroke(new Path2D(`M${x - width * .36} ${mouthY - upper - bow * .78} Q${x} ${mouthY - upper - bow * .52} ${x + width * .36} ${mouthY - upper - bow * .78}`));
  ctx.stroke(new Path2D(`M${x - width * .32} ${mouthY + lower + bow * .68} Q${x} ${mouthY + lower + bow * .82} ${x + width * .32} ${mouthY + lower + bow * .68}`));
  ctx.restore();

  if (gap < .8) {
    ctx.stroke(new Path2D(`M${left} ${mouthY} Q${x} ${mouthY - 1.5} ${right} ${mouthY}`));
  } else {
    ctx.fillStyle = "#2d1e27";
    ctx.fill(opening);
    ctx.save();
    ctx.clip(opening);
    if (rounding < 4) {
      const teeth = ctx.createLinearGradient(0, mouthY - upper - 1, 0, mouthY - upper + 4);
      teeth.addColorStop(0, "#ece3d5");
      teeth.addColorStop(1, "#cfc3b4");
      ctx.fillStyle = teeth;
      ctx.fillRect(left, mouthY - upper - 1, width * 2, Math.min(4.2, gap * .53));
    }
    if (gap > 8) {
      const tongueGrad = ctx.createRadialGradient(x, mouthY + lower + 1, 2, x, mouthY + lower + 1, width * .65);
      tongueGrad.addColorStop(0, "#a7626f");
      tongueGrad.addColorStop(1, "#793d4a");
      ctx.fillStyle = tongueGrad;
      ctx.beginPath();
      ctx.ellipse(x, mouthY + lower + 1, width * .63, 4.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = "rgb(74 49 54 / .55)";
    ctx.lineWidth = .9;
    ctx.stroke(opening);
  }

  if (flow === "aspiration") {
    const strength = Math.sin(Math.PI * flowProgress);
    if (strength > .02) {
      ctx.save();
      const glow = ctx.createRadialGradient(x, mouthY + lower * .35, 3, x, mouthY + lower * .35, width + 32);
      glow.addColorStop(0, `rgba(140, 240, 255, ${(strength * .24).toFixed(3)})`);
      glow.addColorStop(1, "rgba(140, 240, 255, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, mouthY + lower * .35, width + 32, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#b4f7ff";
      ctx.lineWidth = 1.7;
      for (const distance of [0, 1, 2]) {
        ctx.globalAlpha = strength * (.94 - distance * .23);
        const radius = width + 5 + 9 * distance + 7 * flowProgress;
        for (const angle of [0, Math.PI]) {
          ctx.beginPath();
          ctx.ellipse(x, mouthY + lower * .36, radius, radius * .44, 0, angle - .58, angle + .58);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  } else if (flow === "frication") {
    const strength = Math.sin(Math.PI * flowProgress);
    if (strength > .02) {
      ctx.save();
      ctx.strokeStyle = "#f2e1c4";
      ctx.lineWidth = 1.15;
      ctx.globalAlpha = strength * .65;
      const radius = width + 3 + 4 * flowProgress;
      for (const angle of [0, Math.PI]) {
        ctx.beginPath();
        ctx.ellipse(x, mouthY + lower * .35, radius, radius * .36, 0, angle - .36, angle + .36);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}
