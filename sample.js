'use strict';

// Built-in 12-frame hand-drawn bouncing ball sample animation (squash & stretch,
// motion arcs, dust puffs, and subtle swaying ground sketch on 2 layers).
// Generated procedurally on demand so zero external images or bulky assets are needed.
function createSampleProject(uidFn) {
  const width = 640;
  const height = 480;
  const bgLayerId = uidFn('layer');
  const ballLayerId = uidFn('layer');

  const groundY = 392;
  const ballR = 40;

  // Classic 12-frame vertical bounce arc with slight horizontal drift feel (in-place energy)
  // [yCenter, scaleX, scaleY, motionLineDir, impactDust, shadowWidth]
  const keyPoses = [
    { x: 162, y: 122, sx: 1.04, sy: 0.96, arc: 'down', dust: 0, sh: 0.42 },
    { x: 196, y: 166, sx: 0.94, sy: 1.08, arc: 'down', dust: 0, sh: 0.50 },
    { x: 236, y: 244, sx: 0.84, sy: 1.22, arc: 'down', dust: 0, sh: 0.65 },
    { x: 274, y: 330, sx: 0.78, sy: 1.30, arc: 'fast-down', dust: 0, sh: 0.88 },
    { x: 318, y: 368, sx: 1.36, sy: 0.64, arc: 'impact', dust: 1.0, sh: 1.30 },
    { x: 360, y: 318, sx: 0.80, sy: 1.26, arc: 'up', dust: 0.6, sh: 0.82 },
    { x: 398, y: 232, sx: 0.88, sy: 1.15, arc: 'up', dust: 0.2, sh: 0.60 },
    { x: 432, y: 166, sx: 0.98, sy: 1.03, arc: 'up', dust: 0, sh: 0.46 },
    { x: 462, y: 140, sx: 1.05, sy: 0.95, arc: 'top', dust: 0, sh: 0.40 },
    { x: 422, y: 158, sx: 0.98, sy: 1.03, arc: 'back', dust: 0, sh: 0.45 },
    { x: 320, y: 142, sx: 1.04, sy: 0.96, arc: 'back', dust: 0, sh: 0.43 },
    { x: 212, y: 118, sx: 1.02, sy: 0.98, arc: 'back', dust: 0, sh: 0.40 }
  ];

  // Hand-drawn wobbly stroke helper
  function wobbleLine(ctx, x1, y1, x2, y2, seed, amp = 1.6) {
    const steps = 14;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = x1 + (x2 - x1) * t;
      const y = y1 + (y2 - y1) * t + Math.sin(t * Math.PI * 5 + seed) * amp;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  function renderBgFrame(idx) {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d');
    const boil = (idx % 3) * 0.9; // classic 3-drawing line boil!

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Horizon hills (very light graphite sketch)
    ctx.strokeStyle = 'rgba(70, 74, 78, 0.28)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(30, 326 + boil * 0.4);
    ctx.quadraticCurveTo(160, 272 - boil * 0.5, 310, 322);
    ctx.quadraticCurveTo(465, 355 + boil * 0.4, 612, 296 - boil * 0.4);
    ctx.stroke();

    // Little swaying grass tufts on left and right
    ctx.strokeStyle = 'rgba(47, 93, 80, 0.58)';
    ctx.lineWidth = 2.4;
    const sway = Math.sin((idx / 12) * Math.PI * 2) * 5;
    for (const gx of [96, 548]) {
      ctx.beginPath();
      ctx.moveTo(gx, groundY - 2);
      ctx.quadraticCurveTo(gx - 8 + sway * 0.5, groundY - 22, gx - 14 + sway, groundY - 34);
      ctx.moveTo(gx + 2, groundY - 2);
      ctx.quadraticCurveTo(gx + 4 + sway * 0.4, groundY - 28, gx + 10 + sway * 0.8, groundY - 40);
      ctx.moveTo(gx + 5, groundY - 2);
      ctx.quadraticCurveTo(gx + 15 + sway * 0.3, groundY - 16, gx + 20 + sway * 0.6, groundY - 24);
      ctx.stroke();
    }

    // Crisp hand-drawn ground line
    ctx.strokeStyle = '#3a3d40';
    ctx.lineWidth = 3.2;
    wobbleLine(ctx, 48, groundY, 592, groundY, boil, 1.3);

    // Subtle ground hatch ticks
    ctx.strokeStyle = 'rgba(58, 61, 64, 0.32)';
    ctx.lineWidth = 1.8;
    for (let x = 76; x <= 564; x += 48) {
      wobbleLine(ctx, x, groundY + 12, x - 12, groundY + 22, boil + x * 0.01, 0.7);
    }

    return c.toDataURL('image/png');
  }

  function renderBallFrame(idx) {
    const pose = keyPoses[idx];
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d');
    const boil = (idx % 3) * 0.7;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Contact shadow on ground
    const shRx = ballR * pose.sh;
    const shRy = 8 + (pose.impact ? 4 : 0);
    ctx.fillStyle = `rgba(35, 38, 41, ${Math.min(0.28, 0.08 + pose.sh * 0.14)})`;
    ctx.beginPath();
    ctx.ellipse(pose.x, groundY + 2, shRx, shRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dust puffs on impact frame
    if (pose.dust > 0) {
      const alpha = pose.dust * 0.85;
      const spread = (1 - pose.dust) * 44;
      ctx.strokeStyle = `rgba(110, 102, 92, ${alpha})`;
      ctx.lineWidth = 2.6;
      for (const dir of [-1, 1]) {
        const bx = pose.x + dir * (62 + spread);
        const by = groundY - 8 - spread * 0.35;
        ctx.beginPath();
        ctx.arc(bx, by, 10 + (1 - pose.dust) * 9, dir < 0 ? Math.PI * 0.3 : -Math.PI * 0.2, dir < 0 ? Math.PI * 1.45 : Math.PI * 0.9);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(bx + dir * 18, by + 4, 6 + (1 - pose.dust) * 4, 0, Math.PI * 1.6);
        ctx.stroke();
      }
    }

    // Motion lines (classic hand-drawn speed streaks)
    if (pose.arc === 'down' || pose.arc === 'fast-down') {
      const streak = pose.arc === 'fast-down' ? 68 : 42;
      ctx.strokeStyle = 'rgba(45, 106, 159, 0.55)';
      ctx.lineWidth = 2.6;
      for (const off of [-20, 0, 22]) {
        ctx.beginPath();
        ctx.moveTo(pose.x + off - 12, pose.y - ballR * pose.sy - streak);
        ctx.quadraticCurveTo(pose.x + off - 6, pose.y - ballR * pose.sy - streak * 0.45, pose.x + off, pose.y - ballR * pose.sy - 10);
        ctx.stroke();
      }
    } else if (pose.arc === 'up') {
      ctx.strokeStyle = 'rgba(200, 75, 49, 0.52)';
      ctx.lineWidth = 2.5;
      for (const off of [-18, 16]) {
        ctx.beginPath();
        ctx.moveTo(pose.x + off, pose.y + ballR * pose.sy + 10);
        ctx.quadraticCurveTo(pose.x + off - 8, pose.y + ballR * pose.sy + 32, pose.x + off - 18, pose.y + ballR * pose.sy + 48);
        ctx.stroke();
      }
    } else if (pose.arc === 'impact') {
      ctx.strokeStyle = 'rgba(200, 75, 49, 0.85)';
      ctx.lineWidth = 3;
      for (const a of [-2.4, -1.9, -1.25, -0.75]) {
        ctx.beginPath();
        ctx.moveTo(pose.x + Math.cos(a) * 66, pose.y + Math.sin(a) * 38);
        ctx.lineTo(pose.x + Math.cos(a) * 86, pose.y + Math.sin(a) * 52);
        ctx.stroke();
      }
    }

    // Ball body with squash & stretch transform
    ctx.save();
    ctx.translate(pose.x, pose.y);
    let tilt = 0;
    if (pose.arc === 'down' || pose.arc === 'fast-down') tilt = -0.22;
    else if (pose.arc === 'up') tilt = 0.24;
    else if (pose.arc === 'back') tilt = 0.08;
    ctx.rotate(tilt);
    ctx.scale(pose.sx, pose.sy);

    // Warm vermilion painted fill
    ctx.fillStyle = '#cf5a3d';
    ctx.beginPath();
    ctx.arc(0, 0, ballR, 0, Math.PI * 2);
    ctx.fill();

    // Subtle shaded crescent on lower right
    ctx.fillStyle = 'rgba(130, 38, 22, 0.28)';
    ctx.beginPath();
    ctx.arc(5, 6, ballR * 0.86, 0.1, Math.PI * 1.15);
    ctx.quadraticCurveTo(4, 18, ballR * 0.85, 8);
    ctx.fill();

    // Cream highlight spot
    ctx.fillStyle = 'rgba(255, 250, 240, 0.72)';
    ctx.beginPath();
    ctx.ellipse(-13, -15, 11, 6, -0.6, 0, Math.PI * 2);
    ctx.fill();

    // Crisp hand-drawn graphite ink outline (slightly double-stroked like real pencil)
    ctx.strokeStyle = '#232629';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.arc(0, 0, ballR + boil * 0.35, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(35, 38, 41, 0.35)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(1.2, -0.8, ballR + 1.5, 0.3, Math.PI * 1.85);
    ctx.stroke();

    ctx.restore();
    return c.toDataURL('image/png');
  }

  const frames = keyPoses.map((_, idx) => ({
    id: uidFn('frame'),
    cells: {
      [bgLayerId]: renderBgFrame(idx),
      [ballLayerId]: renderBallFrame(idx)
    }
  }));

  return {
    version: 1,
    width,
    height,
    fps: 8,
    paperColor: '#fbf7ec',
    loop: true,
    grid: false,
    onion: {
      enabled: true,
      prevCount: 2,
      nextCount: 2,
      opacity: 0.32
    },
    layers: [
      { id: bgLayerId, name: 'Background', visible: true, locked: false, opacity: 1 },
      { id: ballLayerId, name: 'Ball', visible: true, locked: false, opacity: 1 }
    ],
    activeLayerId: ballLayerId,
    activeFrameIndex: 2, // Frame 3 of 12 immediately shows red prev & blue next onion skin!
    frames
  };
}
