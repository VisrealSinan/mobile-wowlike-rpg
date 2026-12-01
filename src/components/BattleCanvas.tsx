import React, { useEffect, useRef } from 'react';
import { CLASSES } from '../game/classes';
import { GameEngine } from '../game/engine';
import { RARITY_COLORS } from '../game/loot';
import { ClassId, EnemyVisualKind, ZoneDef } from '../game/types';
import { getZoneById } from '../game/zones';

interface BattleCanvasProps {
  engineRef: React.MutableRefObject<GameEngine | null>;
  onTapEnemy?: () => void;
}

interface AmbientParticle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
}

function makeParticles(count: number): AmbientParticle[] {
  return Array.from({ length: count }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: 1.2 + Math.random() * 2.4,
    vx: (Math.random() - 0.5) * 0.03,
    vy: -0.015 - Math.random() * 0.035,
    phase: Math.random() * Math.PI * 2,
  }));
}

function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: ZoneDef['theme'],
  t: number,
  particles: AmbientParticle[]
) {
  // Sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  if (theme === 'forest') {
    sky.addColorStop(0, '#102533');
    sky.addColorStop(0.55, '#1d4445');
    sky.addColorStop(1, '#1a2f1d');
  } else if (theme === 'plains') {
    sky.addColorStop(0, '#2c1e2e');
    sky.addColorStop(0.5, '#7a452b');
    sky.addColorStop(1, '#3b2b18');
  } else if (theme === 'haunted') {
    sky.addColorStop(0, '#090b18');
    sky.addColorStop(0.55, '#181c36');
    sky.addColorStop(1, '#131623');
  } else if (theme === 'jungle') {
    sky.addColorStop(0, '#0c2724');
    sky.addColorStop(0.55, '#134e41');
    sky.addColorStop(1, '#132a19');
  } else {
    // volcano
    sky.addColorStop(0, '#1a0707');
    sky.addColorStop(0.5, '#4c110b');
    sky.addColorStop(1, '#260b07');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Celestial / Atmosphere focal point
  if (theme === 'forest') {
    const sunGrad = ctx.createRadialGradient(w * 0.5, h * 0.16, 4, w * 0.5, h * 0.16, w * 0.45);
    sunGrad.addColorStop(0, 'rgba(255, 232, 163, 0.38)');
    sunGrad.addColorStop(1, 'rgba(255, 232, 163, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, w, h);
  } else if (theme === 'haunted') {
    ctx.fillStyle = 'rgba(226, 232, 255, 0.88)';
    ctx.beginPath();
    ctx.arc(w * 0.78, h * 0.22, 22, 0, Math.PI * 2);
    ctx.fill();
    const moonGlow = ctx.createRadialGradient(w * 0.78, h * 0.22, 18, w * 0.78, h * 0.22, 85);
    moonGlow.addColorStop(0, 'rgba(180, 198, 255, 0.25)');
    moonGlow.addColorStop(1, 'rgba(180, 198, 255, 0)');
    ctx.fillStyle = moonGlow;
    ctx.fillRect(0, 0, w, h);
  } else if (theme === 'volcano') {
    const lavaGlow = ctx.createRadialGradient(w * 0.5, h * 0.9, 10, w * 0.5, h * 0.85, w * 0.65);
    lavaGlow.addColorStop(0, 'rgba(255, 90, 20, 0.45)');
    lavaGlow.addColorStop(1, 'rgba(255, 90, 20, 0)');
    ctx.fillStyle = lavaGlow;
    ctx.fillRect(0, 0, w, h);
  }

  // Distant silhouettes (hills/mountains/spires)
  ctx.fillStyle =
    theme === 'forest'
      ? '#132b24'
      : theme === 'plains'
        ? '#452b1c'
        : theme === 'haunted'
          ? '#0f1325'
          : theme === 'jungle'
            ? '#0c3024'
            : '#2d0c08';

  ctx.beginPath();
  ctx.moveTo(0, h * 0.72);
  for (let i = 0; i <= 8; i++) {
    const px = (w / 8) * i;
    const peak =
      theme === 'volcano'
        ? h * (0.44 + (i % 2 === 0 ? 0.14 : -0.05))
        : h * (0.56 + Math.sin(i * 1.3 + 0.5) * 0.08);
    ctx.lineTo(px, peak);
  }
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Midground details
  if (theme === 'forest' || theme === 'jungle') {
    ctx.fillStyle = theme === 'forest' ? '#0d2018' : '#082219';
    for (let i = 0; i < 9; i++) {
      const tx = (w / 8.5) * i + 10;
      const th = 32 + (i % 3) * 16;
      const baseY = h * 0.72;
      ctx.beginPath();
      ctx.moveTo(tx, baseY - th);
      ctx.lineTo(tx - 15, baseY);
      ctx.lineTo(tx + 15, baseY);
      ctx.closePath();
      ctx.fill();
    }
  } else if (theme === 'plains') {
    // Windmill silhouette
    const wx = w * 0.5;
    const wy = h * 0.64;
    ctx.fillStyle = '#2d1c12';
    ctx.fillRect(wx - 7, wy - 28, 14, 34);
    ctx.save();
    ctx.translate(wx, wy - 22);
    ctx.rotate(t * 0.55);
    ctx.strokeStyle = '#3d2618';
    ctx.lineWidth = 3;
    for (let k = 0; k < 4; k++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -24);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Ground plane
  const groundY = h * 0.74;
  const groundGrad = ctx.createLinearGradient(0, groundY, 0, h);
  if (theme === 'forest') {
    groundGrad.addColorStop(0, '#223d23');
    groundGrad.addColorStop(1, '#122114');
  } else if (theme === 'plains') {
    groundGrad.addColorStop(0, '#5e4322');
    groundGrad.addColorStop(1, '#2b1e10');
  } else if (theme === 'haunted') {
    groundGrad.addColorStop(0, '#1e2236');
    groundGrad.addColorStop(1, '#0e101c');
  } else if (theme === 'jungle') {
    groundGrad.addColorStop(0, '#1d4024');
    groundGrad.addColorStop(1, '#0d2012');
  } else {
    groundGrad.addColorStop(0, '#3a140d');
    groundGrad.addColorStop(1, '#1a0705');
  }
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, groundY, w, h - groundY);

  // Lava river cracks in Molten Core
  if (theme === 'volcano') {
    ctx.strokeStyle = `rgba(255, 115, 20, ${0.45 + Math.sin(t * 3) * 0.2})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, groundY + 18);
    ctx.bezierCurveTo(w * 0.3, groundY + 6, w * 0.65, groundY + 32, w, groundY + 14);
    ctx.stroke();
  }

  // Ambient particles
  const pColor =
    theme === 'forest'
      ? 'rgba(250, 232, 130, 0.65)'
      : theme === 'plains'
        ? 'rgba(253, 210, 145, 0.45)'
        : theme === 'haunted'
          ? 'rgba(165, 180, 252, 0.4)'
          : theme === 'jungle'
            ? 'rgba(110, 231, 183, 0.55)'
            : 'rgba(255, 120, 30, 0.8)';

  ctx.fillStyle = pColor;
  for (const p of particles) {
    const px = ((p.x + t * p.vx + 10) % 1) * w;
    const py = ((p.y + t * p.vy + 10) % 1) * h;
    const pulse = 0.6 + 0.4 * Math.sin(t * 2.5 + p.phase);
    ctx.globalAlpha = pulse * 0.75;
    ctx.beginPath();
    ctx.arc(px, py, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawHero(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  classId: ClassId,
  weaponColor: string,
  anim: { kind: string; timer: number },
  hasShield: boolean,
  shieldColor: string,
  t: number
) {
  ctx.save();
  const bob = anim.kind === 'dead' ? 14 : Math.sin(t * 4.2) * 2.6;
  const lunge = anim.kind === 'attack' ? 18 * Math.sin((anim.timer / 0.3) * Math.PI) : 0;
  const recoil = anim.kind === 'hit' ? -8 : 0;
  ctx.translate(x + lunge + recoil, y + bob);

  if (anim.kind === 'dead') {
    ctx.globalAlpha = 0.45;
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 28, 22, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  const cls = CLASSES[classId];

  // Cape / Cloak
  ctx.fillStyle =
    classId === 'warrior'
      ? '#7f1d1d'
      : classId === 'mage'
        ? '#1d4ed8'
        : classId === 'rogue'
          ? '#1f2937'
          : '#4c1d95';
  ctx.beginPath();
  ctx.moveTo(-10, -14);
  ctx.lineTo(-24 - Math.sin(t * 5) * 3, 22);
  ctx.lineTo(4, 20);
  ctx.closePath();
  ctx.fill();

  // Torso / Armor
  ctx.fillStyle =
    classId === 'warrior'
      ? '#64748b'
      : classId === 'mage'
        ? '#2563eb'
        : classId === 'rogue'
          ? '#334155'
          : '#e2e8f0';
  ctx.beginPath();
  ctx.roundRect(-13, -14, 26, 32, 6);
  ctx.fill();
  ctx.strokeStyle = cls.color;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Pauldrons (classic WoW big shoulders!)
  ctx.fillStyle = classId === 'warrior' ? '#94a3b8' : cls.color;
  ctx.beginPath();
  ctx.arc(-14, -10, 7.5, 0, Math.PI * 2);
  ctx.arc(14, -10, 7.5, 0, Math.PI * 2);
  ctx.fill();

  // Head / Helm
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(0, -24, 10, 0, Math.PI * 2);
  ctx.fill();

  if (classId === 'warrior') {
    // Plate helm + plume
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(0, -26, 11, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-3, -40, 6, 8);
  } else if (classId === 'mage') {
    // Wizard hat
    ctx.fillStyle = '#1e40af';
    ctx.beginPath();
    ctx.moveTo(-15, -28);
    ctx.lineTo(0, -47);
    ctx.lineTo(15, -28);
    ctx.closePath();
    ctx.fill();
  } else if (classId === 'rogue') {
    // Shadow hood + bandana
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(0, -26, 11.5, Math.PI * 0.9, Math.PI * 0.1);
    ctx.fill();
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(-6, -25, 12, 3);
  } else {
    // Priest golden halo
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, -37, 11, 3.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Weapon with rarity glow!
  ctx.save();
  ctx.translate(16, -2);
  const swingAngle = anim.kind === 'attack' ? 0.85 : Math.sin(t * 3) * 0.08;
  ctx.rotate(swingAngle);
  ctx.shadowColor = weaponColor;
  ctx.shadowBlur = 10;

  if (classId === 'warrior') {
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, -32, 6, 34);
    ctx.fillStyle = '#d4a84b';
    ctx.fillRect(-5, -2, 16, 4);
  } else if (classId === 'rogue') {
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(16, -18);
    ctx.lineTo(4, 3);
    ctx.closePath();
    ctx.fill();
  } else {
    // Mage or Priest staff
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, 16);
    ctx.lineTo(4, -26);
    ctx.stroke();
    ctx.fillStyle = weaponColor;
    ctx.beginPath();
    ctx.arc(4, -28, 6.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Casting glow hands
  if (anim.kind === 'cast') {
    ctx.strokeStyle = cls.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -4, 24 + Math.sin(t * 14) * 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Shield bubble
  if (hasShield) {
    ctx.save();
    ctx.strokeStyle = shieldColor;
    ctx.fillStyle = `${shieldColor}22`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, -4, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function drawEnemy(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  visual: EnemyVisualKind,
  isBoss: boolean,
  hitFlash: number,
  slowed: boolean,
  stunned: boolean,
  casting: boolean,
  anim: { kind: string; timer: number },
  t: number
) {
  ctx.save();
  const scale = isBoss ? 1.32 : 1.0;
  const bob = Math.sin(t * 3.6 + 1) * 3;
  const lunge = anim.kind === 'attack' ? -18 * Math.sin((anim.timer / 0.3) * Math.PI) : 0;
  const recoil = anim.kind === 'hit' ? 7 : 0;
  ctx.translate(x + lunge + recoil, y + bob);
  ctx.scale(scale, scale);

  // Ground shadow
  ctx.fillStyle = isBoss ? 'rgba(220, 38, 38, 0.35)' : 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 28, isBoss ? 28 : 22, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Boss pulsing ring
  if (isBoss) {
    ctx.strokeStyle = `rgba(239, 68, 68, ${0.45 + Math.sin(t * 5) * 0.25})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 28, 32, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Enemy body by archetype
  const bodyColors: Partial<Record<EnemyVisualKind, string>> = {
    kobold: '#a16207',
    wolf: '#64748b',
    bandit: '#7f1d1d',
    gnoll_boss: '#854d0e',
    golem: '#78716c',
    elemental: '#d97706',
    pirate_boss: '#991b1b',
    skeleton: '#e2e8f0',
    worgen: '#334155',
    spider: '#1e1b4b',
    abomination_boss: '#4d7c0f',
    panther: '#1e293b',
    troll: '#0f766e',
    shredder: '#b45309',
    tiger_boss: '#f1f5f9',
    hound: '#b91c1c',
    firelord: '#ea580c',
    ragnaros_boss: '#dc2626',
  };

  const mainColor = hitFlash > 0 ? '#ffffff' : (bodyColors[visual] ?? '#991b1b');

  if (visual === 'ragnaros_boss' || visual === 'firelord' || visual === 'elemental') {
    // Swirling elemental vortex + armored flaming torso
    const grad = ctx.createLinearGradient(0, -34, 0, 26);
    grad.addColorStop(0, hitFlash > 0 ? '#fff' : '#fde047');
    grad.addColorStop(0.5, mainColor);
    grad.addColorStop(1, '#7c2d12');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-22, -16);
    ctx.quadraticCurveTo(0, -40, 22, -16);
    ctx.lineTo(10, 26);
    ctx.lineTo(-10, 26);
    ctx.closePath();
    ctx.fill();

    // Crown/horns
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(-14, -26);
    ctx.lineTo(-20, -40);
    ctx.lineTo(-5, -30);
    ctx.lineTo(5, -30);
    ctx.lineTo(20, -40);
    ctx.lineTo(14, -26);
    ctx.closePath();
    ctx.fill();

    // Glowing eyes
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-8, -22, 5, 4);
    ctx.fillRect(3, -22, 5, 4);

    // Sulfuras Hammer for Ragnaros
    if (visual === 'ragnaros_boss') {
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-20, 12);
      ctx.lineTo(-28, -28);
      ctx.stroke();
      ctx.fillStyle = '#ff6b00';
      ctx.fillRect(-38, -38, 20, 14);
    }
  } else if (visual === 'wolf' || visual === 'panther' || visual === 'tiger_boss' || visual === 'hound') {
    // Quadruped beast
    ctx.fillStyle = mainColor;
    ctx.beginPath();
    ctx.roundRect(-22, -6, 44, 20, 10);
    ctx.fill();
    // Head
    ctx.beginPath();
    ctx.arc(-20, -10, 11, 0, Math.PI * 2);
    ctx.fill();
    // Ears
    ctx.beginPath();
    ctx.moveTo(-26, -18);
    ctx.lineTo(-22, -28);
    ctx.lineTo(-16, -18);
    ctx.fill();
    // Legs
    ctx.fillRect(-16, 12, 6, 14);
    ctx.fillRect(10, 12, 6, 14);
    // Stripes for Bangalash
    if (visual === 'tiger_boss') {
      ctx.fillStyle = '#334155';
      ctx.fillRect(-8, -4, 4, 14);
      ctx.fillRect(2, -4, 4, 14);
      ctx.fillRect(12, -4, 4, 14);
    }
    // Glowing eyes
    ctx.fillStyle = visual === 'hound' ? '#fde047' : '#ef4444';
    ctx.fillRect(-26, -12, 4, 3);
  } else if (visual === 'spider') {
    ctx.fillStyle = mainColor;
    ctx.beginPath();
    ctx.ellipse(4, 4, 18, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-14, 6, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#312e81';
    ctx.lineWidth = 2.5;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 7, 8);
      ctx.lineTo(i * 15 - 6, 26);
      ctx.stroke();
    }
    ctx.fillStyle = '#84cc16';
    ctx.fillRect(-20, 3, 3, 3);
    ctx.fillRect(-15, 3, 3, 3);
  } else {
    // Humanoid / Monster (Kobold, Bandit, Gnoll, Golem, Skeleton, Worgen, Troll, Abomination, Pirate, Shredder)
    ctx.fillStyle = mainColor;
    ctx.beginPath();
    ctx.roundRect(-15, -14, 30, 34, 8);
    ctx.fill();

    // Head
    ctx.fillStyle =
      visual === 'skeleton' ? '#f8fafc' : visual === 'bandit' || visual === 'pirate_boss' ? '#fcd34d' : mainColor;
    ctx.beginPath();
    ctx.arc(0, -24, 11, 0, Math.PI * 2);
    ctx.fill();

    // Signature details
    if (visual === 'kobold') {
      // Iconic head candle!
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(-3, -43, 6, 10);
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(0, -46 + Math.sin(t * 14) * 1.2, 4.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (visual === 'bandit' || visual === 'pirate_boss') {
      // Red Defias bandana mask
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-11, -24, 22, 6);
      if (visual === 'pirate_boss') {
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.moveTo(-16, -30);
        ctx.lineTo(0, -44);
        ctx.lineTo(16, -30);
        ctx.closePath();
        ctx.fill();
      }
    } else if (visual === 'troll') {
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-4, -40, 8, 10);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-9, -19, 3, 5);
      ctx.fillRect(6, -19, 3, 5);
    }

    // Menacing eyes
    ctx.fillStyle = visual === 'skeleton' || visual === 'abomination_boss' ? '#4ade80' : '#ef4444';
    ctx.fillRect(-6, -26, 4, 3);
    ctx.fillRect(2, -26, 4, 3);

    // Enemy Weapon
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-16, 4);
    ctx.lineTo(-26, -18);
    ctx.stroke();
  }

  // Slow frost tint
  if (slowed) {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -4, 28, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Stunned stars
  if (stunned) {
    ctx.fillStyle = '#facc15';
    for (let i = 0; i < 3; i++) {
      const a = t * 6 + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 16, -42 + Math.sin(a) * 4, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Casting charge glow
  if (casting) {
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, -6, 30 + Math.sin(t * 18) * 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

export const BattleCanvas: React.FC<BattleCanvasProps> = ({ engineRef, onTapEnemy }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<AmbientParticle[]>(makeParticles(24));

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();

    const render = (now: number) => {
      const canvas = canvasRef.current;
      const engine = engineRef.current;
      if (canvas && engine) {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const targetW = Math.max(1, Math.floor(rect.width * dpr));
        const targetH = Math.max(1, Math.floor(rect.height * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = rect.width;
          const h = rect.height;
          const t = (now - start) / 1000;

          ctx.save();
          ctx.scale(dpr, dpr);

          // Screen shake
          if (engine.screenShake > 0) {
            const mag = engine.screenShake * 16;
            ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
          }

          const zone = getZoneById(engine.player.currentZoneId);
          drawBackdrop(ctx, w, h, zone.theme, t, particlesRef.current);

          const heroX = w * 0.25;
          const heroY = h * 0.67;
          const enemyX = w * 0.74;
          const enemyY = h * 0.66;

          const weapon = engine.player.equipment.weapon;
          const weaponColor = weapon ? RARITY_COLORS[weapon.rarity] : '#94a3b8';
          const shieldBuff = engine.buffs.find((b) => (b.shieldAmount ?? 0) > 0);

          drawHero(
            ctx,
            heroX,
            heroY,
            engine.player.classId,
            weaponColor,
            engine.playerAnim,
            Boolean(shieldBuff),
            shieldBuff?.color ?? '#60a5fa',
            t
          );

          if (engine.enemy) {
            drawEnemy(
              ctx,
              enemyX,
              enemyY,
              engine.enemy.def.visual,
              Boolean(engine.enemy.def.isBoss),
              engine.enemy.hitFlash,
              engine.enemy.slowedRemaining > 0,
              engine.enemy.stunnedRemaining > 0,
              Boolean(engine.enemy.casting),
              engine.enemyAnim,
              t
            );
          } else if (engine.respawnTimer > 0 && engine.deathTimer <= 0) {
            ctx.fillStyle = 'rgba(255,255,255,0.75)';
            ctx.font = '600 12px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('Searching for next foe...', enemyX, enemyY);
          }

          // Visual effects
          for (const fx of engine.effects) {
            const p = Math.min(1, fx.age / fx.duration);
            const alpha = 1 - p;
            ctx.save();
            ctx.globalAlpha = alpha;
            if (fx.kind === 'projectile' || fx.kind === 'boss_blast') {
              const sx = fx.fromPlayer ? heroX + 20 : enemyX - 20;
              const ex = fx.fromPlayer ? enemyX : heroX;
              const cx = sx + (ex - sx) * p;
              const cy = heroY - 12 - Math.sin(p * Math.PI) * 18;
              ctx.shadowColor = fx.color;
              ctx.shadowBlur = 16;
              ctx.fillStyle = fx.color;
              ctx.beginPath();
              ctx.arc(cx, cy, fx.kind === 'boss_blast' ? 12 : 8, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#ffffff';
              ctx.beginPath();
              ctx.arc(cx, cy, 4, 0, Math.PI * 2);
              ctx.fill();
            } else if (fx.kind === 'slash') {
              ctx.strokeStyle = fx.color;
              ctx.lineWidth = 4;
              ctx.shadowColor = fx.color;
              ctx.shadowBlur = 10;
              ctx.beginPath();
              ctx.arc(enemyX, enemyY - 8, 28, -Math.PI * 0.75 + p * 1.2, Math.PI * 0.25 + p * 0.6);
              ctx.stroke();
            } else if (fx.kind === 'nova') {
              ctx.strokeStyle = fx.color;
              ctx.fillStyle = `${fx.color}44`;
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.arc(enemyX, enemyY - 8, 12 + p * 44, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            } else if (fx.kind === 'heal' || fx.kind === 'shield') {
              ctx.strokeStyle = fx.color;
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.arc(heroX, heroY - 8, 18 + p * 26, 0, Math.PI * 2);
              ctx.stroke();
            } else if (fx.kind === 'levelup') {
              const pillar = ctx.createLinearGradient(heroX, 0, heroX, h);
              pillar.addColorStop(0, 'rgba(250, 204, 21, 0)');
              pillar.addColorStop(0.5, 'rgba(250, 204, 21, 0.75)');
              pillar.addColorStop(1, 'rgba(250, 204, 21, 0.15)');
              ctx.fillStyle = pillar;
              ctx.fillRect(heroX - 30 * (1 - p * 0.4), 0, 60 * (1 - p * 0.4), h);
            } else if (fx.kind === 'loot') {
              ctx.fillStyle = fx.color;
              ctx.shadowColor = fx.color;
              ctx.shadowBlur = 14;
              ctx.beginPath();
              ctx.arc(enemyX, enemyY + 8 - p * 22, 7, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }

          // Floating combat text
          for (const ft of engine.floatingTexts) {
            const p = ft.age / ft.maxAge;
            const alpha = p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;
            const pop = p < 0.14 ? 0.75 + (p / 0.14) * 0.35 : 1.0;
            const fontSize = Math.round(14 * ft.scale * pop);
            ctx.save();
            ctx.globalAlpha = Math.max(0, alpha);
            ctx.font = `800 ${fontSize}px system-ui, -apple-system, sans-serif`;
            ctx.textAlign = 'center';
            ctx.lineWidth = 3.5;
            ctx.strokeStyle = 'rgba(8, 10, 15, 0.92)';
            ctx.strokeText(ft.text, ft.x * w, ft.y * h);
            ctx.fillStyle = ft.color;
            ctx.fillText(ft.text, ft.x * w, ft.y * h);
            ctx.restore();
          }

          ctx.restore();
        }
      }
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [engineRef]);

  return (
    <canvas
      ref={canvasRef}
      onClick={onTapEnemy}
      className="battle-canvas"
      aria-label="Live RPG Battle Arena"
    />
  );
};
