/**
 * Premium Tournament-Grade 60 FPS Carrom Canvas Renderer
 * - Photorealistic procedural rosewood frame with 3D chamfered rails, mitered corners & brass rivets
 * - Birch plywood surface with fine grain, boric powder dust texture, varnish sheen & overhead lamp vignette
 * - Traditional ornate 16-point mandala compass rose, curved double arrows, and recessed leather pockets
 * - Authentic Carrom baseline mechanics:
 *     1) Drag striker horizontally inside its baseline zone (or tap baseline) to position it first
 *     2) Pull back away from the baseline to aim & shoot seamlessly
 * - Target-coin deflection vector preview, dynamic power arc, motion-blur speed trails, shockwave rings & spiral pocket sink
 */
(function (root) {
  'use strict';

  const C = root.CarromConstants;

  class CarromRenderer {
    constructor(canvas, callbacks = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.callbacks = callbacks;

      this.flipped = false;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.displaySize = 680;

      // Offscreen cached static board texture
      this.boardCache = document.createElement('canvas');
      this.boardCtx = this.boardCache.getContext('2d');

      // Authentic 2-stage striker interaction state: 'idle' | 'sliding' | 'aiming'
      this.interactionMode = 'idle';
      this.canInteract = false;
      this.isValidPlacement = true;
      this.aimPullX = 0;
      this.aimPullY = 0;
      this.aimAngle = -Math.PI / 2;
      this.aimPower = 0;
      this.currentGame = null;
      this.pointerStartLogical = null;

      // FX pools
      this.particles = [];
      this.shockwaves = [];
      this.pocketAnims = [];
      this.trails = new Map(); // pieceId -> array of recent {x,y}
      this.shakeMag = 0;
      this.pulsePhase = 0;
      this.predictorEnabled = false;
      this._predCache = { key: null, data: null };

      this._bindPointerEvents();
      this.resize();
      window.addEventListener('resize', () => this.resize());
    }

    setPredictorEnabled(enabled) {
      this.predictorEnabled = Boolean(enabled);
      this._predCache = { key: null, data: null };
    }

    setFlipped(flipped) {
      this.flipped = Boolean(flipped);
    }

    setInteractive(enabled) {
      this.canInteract = Boolean(enabled);
      if (!enabled) {
        this.interactionMode = 'idle';
        this.aimPower = 0;
      }
    }

    resize() {
      const parent = this.canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const size = Math.max(260, Math.floor(Math.min(rect.width, rect.height)));
      this.displaySize = size;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      this.canvas.width = Math.floor(size * this.dpr);
      this.canvas.height = Math.floor(size * this.dpr);

      this.boardCache.width = this.canvas.width;
      this.boardCache.height = this.canvas.height;
      this._buildStaticBoardCache();
    }

    _clientToLogical(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const nx = ((clientX - rect.left) / rect.width) * C.BOARD_SIZE;
      const ny = ((clientY - rect.top) / rect.height) * C.BOARD_SIZE;
      return {
        x: this.flipped ? C.BOARD_SIZE - nx : nx,
        y: this.flipped ? C.BOARD_SIZE - ny : ny
      };
    }

    /**
     * Pre-renders photorealistic tournament Carrom board ONCE per resize
     */
    _buildStaticBoardCache() {
      const ctx = this.boardCtx;
      const scale = (this.displaySize * this.dpr) / C.BOARD_SIZE;
      ctx.save();
      ctx.scale(scale, scale);

      const B = C.BOARD_SIZE;
      const F = C.FRAME_WIDTH;
      const P0 = C.PLAY_MIN;
      const P1 = C.PLAY_MAX;
      const PS = P1 - P0;

      // 1. Deep Rosewood Outer Frame with 3D Mitered Rails
      const frameBase = ctx.createLinearGradient(0, 0, B, B);
      frameBase.addColorStop(0, '#5a2e1c');
      frameBase.addColorStop(0.45, '#3b1b0e');
      frameBase.addColorStop(1, '#1d0b05');
      ctx.fillStyle = frameBase;
      ctx.fillRect(0, 0, B, B);

      // Highlighted top/left bevel rails & shadowed bottom/right rails
      ctx.fillStyle = 'rgba(255, 210, 160, 0.10)';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(B, 0); ctx.lineTo(P1, P0); ctx.lineTo(P0, P0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255, 200, 145, 0.06)';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(P0, P0); ctx.lineTo(P0, P1); ctx.lineTo(0, B); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.beginPath(); ctx.moveTo(B, B); ctx.lineTo(0, B); ctx.lineTo(P0, P1); ctx.lineTo(P1, P1); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.beginPath(); ctx.moveTo(B, 0); ctx.lineTo(B, B); ctx.lineTo(P1, P1); ctx.lineTo(P1, P0); ctx.closePath(); ctx.fill();

      // Organic wood-grain rings across frame
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 195, 130, 0.045)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 65; i++) {
        const y = (i / 65) * B;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(B * 0.3, y + Math.sin(i) * 8, B * 0.7, y - Math.cos(i) * 8, B, y);
        ctx.stroke();
      }
      ctx.restore();

      // Miter corner seams
      ctx.strokeStyle = 'rgba(12, 4, 1, 0.5)';
      ctx.lineWidth = 2;
      [[0, 0, P0, P0], [B, 0, P1, P0], [0, B, P0, P1], [B, B, P1, P1]].forEach(([x1, y1, x2, y2]) => {
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      });

      // Double gold inlay pinstripe along frame
      ctx.strokeStyle = 'rgba(235, 196, 118, 0.42)';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(12, 12, B - 24, B - 24);
      ctx.strokeStyle = 'rgba(235, 196, 118, 0.16)';
      ctx.lineWidth = 1;
      ctx.strokeRect(18, 18, B - 36, B - 36);

      // Ornate Brass Corner Brackets with Rivets
      [[7, 7, 1, 1], [B - 7, 7, -1, 1], [7, B - 7, 1, -1], [B - 7, B - 7, -1, -1]].forEach(([cx, cy, dx, dy]) => {
        ctx.fillStyle = '#d4a652';
        ctx.fillRect(cx, cy, dx * 38, dy * 6);
        ctx.fillRect(cx, cy, dx * 6, dy * 38);
        ctx.fillStyle = '#6f4c17';
        ctx.beginPath(); ctx.arc(cx + dx * 28, cy + dy * 3, 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(cx + dx * 3, cy + dy * 28, 1.8, 0, Math.PI * 2); ctx.fill();
      });

      // 2. Premium Birch Plywood Playing Surface
      const surfGrad = ctx.createRadialGradient(C.CENTER, C.CENTER - 28, 30, C.CENTER, C.CENTER, PS * 0.76);
      surfGrad.addColorStop(0, '#fcf3df');
      surfGrad.addColorStop(0.55, '#f0dec0');
      surfGrad.addColorStop(0.85, '#dfbe92');
      surfGrad.addColorStop(1, '#c9a675');
      ctx.fillStyle = surfGrad;
      ctx.fillRect(P0, P0, PS, PS);

      // Fine vertical birch grain lines
      ctx.save();
      ctx.beginPath();
      ctx.rect(P0, P0, PS, PS);
      ctx.clip();
      for (let x = P0; x < P1; x += 5) {
        const alpha = 0.018 + (Math.sin(x * 0.13) + 1) * 0.016;
        ctx.strokeStyle = `rgba(120, 78, 36, ${alpha})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x, P0);
        ctx.bezierCurveTo(x + 2, C.CENTER - 100, x - 2, C.CENTER + 100, x, P1);
        ctx.stroke();
      }

      // Subtle boric powder dust speckles for authentic silky board feel
      let seed = 4219;
      const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
      for (let i = 0; i < 650; i++) {
        const px = P0 + rand() * PS;
        const py = P0 + rand() * PS;
        const r = 0.5 + rand() * 1.4;
        ctx.fillStyle = `rgba(255, 253, 246, ${0.08 + rand() * 0.16})`;
        ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
      }

      // Overhead warm specular sheen
      const sheen = ctx.createLinearGradient(P0, P0, P1, P1);
      sheen.addColorStop(0, 'rgba(255, 255, 245, 0.16)');
      sheen.addColorStop(0.45, 'rgba(255, 255, 245, 0.02)');
      sheen.addColorStop(1, 'rgba(0, 0, 0, 0.06)');
      ctx.fillStyle = sheen;
      ctx.fillRect(P0, P0, PS, PS);
      ctx.restore();

      // Inner recessed cushion shadow around rails
      const shadowThick = 16;
      const topS = ctx.createLinearGradient(0, P0, 0, P0 + shadowThick);
      topS.addColorStop(0, 'rgba(25, 10, 2, 0.52)'); topS.addColorStop(1, 'transparent');
      ctx.fillStyle = topS; ctx.fillRect(P0, P0, PS, shadowThick);

      const leftS = ctx.createLinearGradient(P0, 0, P0 + shadowThick, 0);
      leftS.addColorStop(0, 'rgba(25, 10, 2, 0.44)'); leftS.addColorStop(1, 'transparent');
      ctx.fillStyle = leftS; ctx.fillRect(P0, P0, shadowThick, PS);

      const botS = ctx.createLinearGradient(0, P1, 0, P1 - shadowThick);
      botS.addColorStop(0, 'rgba(25, 10, 2, 0.36)'); botS.addColorStop(1, 'transparent');
      ctx.fillStyle = botS; ctx.fillRect(P0, P1 - shadowThick, PS, shadowThick);

      const rightS = ctx.createLinearGradient(P1, 0, P1 - shadowThick, 0);
      rightS.addColorStop(0, 'rgba(25, 10, 2, 0.36)'); rightS.addColorStop(1, 'transparent');
      ctx.fillStyle = rightS; ctx.fillRect(P1 - shadowThick, P0, shadowThick, PS);

      // 3. Traditional Tournament Markings
      const inkDark = '#24150c';
      const inkRuby = '#b02231';
      const inkGold = '#b3822d';

      // Ornate 16-Point Mandala Compass Rose
      ctx.save();
      ctx.translate(C.CENTER, C.CENTER);

      ctx.beginPath(); ctx.arc(0, 0, 88, 0, Math.PI * 2);
      ctx.strokeStyle = inkDark; ctx.lineWidth = 2.4; ctx.stroke();

      ctx.beginPath(); ctx.arc(0, 0, 81, 0, Math.PI * 2);
      ctx.strokeStyle = inkRuby; ctx.lineWidth = 1.2; ctx.stroke();

      // Secondary filigree star (8 smaller gold/dark petals)
      for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 4 + Math.PI / 8);
        ctx.beginPath();
        ctx.moveTo(0, -64); ctx.lineTo(8, -22); ctx.lineTo(0, 0); ctx.closePath();
        ctx.fillStyle = '#d9b56c'; ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, -64); ctx.lineTo(-8, -22); ctx.lineTo(0, 0); ctx.closePath();
        ctx.fillStyle = '#5c3b21'; ctx.fill();
        ctx.restore();
      }

      // Primary 8-point compass rose
      for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 4);
        const outerR = i % 2 === 0 ? 80 : 62;
        ctx.beginPath(); ctx.moveTo(0, -outerR); ctx.lineTo(12, -18); ctx.lineTo(0, 0); ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? inkRuby : inkDark; ctx.fill();
        ctx.beginPath(); ctx.moveTo(0, -outerR); ctx.lineTo(-12, -18); ctx.lineTo(0, 0); ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? '#f0cf88' : '#7a5232'; ctx.fill();
        ctx.restore();
      }

      // Queen center circle
      ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fillStyle = '#f5e6c8'; ctx.fill();
      ctx.lineWidth = 2.4; ctx.strokeStyle = inkRuby; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 15.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(176, 34, 49, 0.22)'; ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, 15.5, 0, Math.PI * 2);
      ctx.lineWidth = 1; ctx.strokeStyle = inkGold; ctx.stroke();
      ctx.restore();

      // 4 Baselines with Red Base Moons & Gold Inner Rings
      const drawBaseline = (rotAngle) => {
        ctx.save();
        ctx.translate(C.CENTER, C.CENTER);
        ctx.rotate(rotAngle);
        const y = C.BASELINES[0].y - C.CENTER;
        const halfLen = (C.BASELINES[0].maxX - C.BASELINES[0].minX) / 2;
        const bandHalf = 15;

        // Subtle warm baseline zone tint
        ctx.fillStyle = 'rgba(180, 130, 50, 0.05)';
        ctx.fillRect(-halfLen, y - bandHalf, halfLen * 2, bandHalf * 2);

        ctx.strokeStyle = inkDark; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(-halfLen, y - bandHalf); ctx.lineTo(halfLen, y - bandHalf); ctx.stroke();
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(-halfLen, y + bandHalf); ctx.lineTo(halfLen, y + bandHalf); ctx.stroke();

        [-halfLen, halfLen].forEach((ex) => {
          const mg = ctx.createRadialGradient(ex - 4, y - 4, 2, ex, y, bandHalf);
          mg.addColorStop(0, '#e34857'); mg.addColorStop(0.75, '#9e1c28'); mg.addColorStop(1, '#5e0c14');
          ctx.beginPath(); ctx.arc(ex, y, bandHalf, 0, Math.PI * 2);
          ctx.fillStyle = mg; ctx.fill();
          ctx.lineWidth = 2; ctx.strokeStyle = inkDark; ctx.stroke();
          ctx.beginPath(); ctx.arc(ex, y, bandHalf * 0.56, 0, Math.PI * 2);
          ctx.strokeStyle = '#f5d68c'; ctx.lineWidth = 1.4; ctx.stroke();
        });
        ctx.restore();
      };
      [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2].forEach(drawBaseline);

      // 4 Traditional Diagonal Foul Arrows
      C.POCKETS.forEach((pocket) => {
        const dx = pocket.x - C.CENTER;
        const dy = pocket.y - C.CENTER;
        const dist = Math.hypot(dx, dy);
        const ux = dx / dist, uy = dy / dist;
        const sx = C.CENTER + ux * 116;
        const sy = C.CENTER + uy * 116;
        const ex = C.CENTER + ux * (dist - 58);
        const ey = C.CENTER + uy * (dist - 58);

        ctx.strokeStyle = inkDark; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();

        const angle = Math.atan2(uy, ux);
        ctx.save();
        ctx.translate(ex, ey); ctx.rotate(angle);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-14, -6); ctx.lineTo(-9, 0); ctx.lineTo(-14, 6); ctx.closePath();
        ctx.fillStyle = inkDark; ctx.fill();
        ctx.restore();

        // Decorative crescent arc
        ctx.save();
        ctx.translate(sx, sy); ctx.rotate(angle + Math.PI);
        ctx.beginPath(); ctx.arc(0, 0, 22, -0.85, 0.85);
        ctx.strokeStyle = inkDark; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, 17, -0.75, 0.75);
        ctx.strokeStyle = inkRuby; ctx.lineWidth = 1.1; ctx.stroke();
        ctx.restore();
      });

      // 4. Deep Recessed Leather Corner Pockets
      for (const pocket of C.POCKETS) {
        // Raised stitched leather collar
        ctx.beginPath(); ctx.arc(pocket.x, pocket.y, C.POCKET_RADIUS + 5.5, 0, Math.PI * 2);
        ctx.fillStyle = '#2d160b'; ctx.fill();
        ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(235, 196, 118, 0.25)'; ctx.stroke();

        // Deep void radial gradient
        const pGrad = ctx.createRadialGradient(pocket.x - 5, pocket.y - 5, 3, pocket.x, pocket.y, C.POCKET_RADIUS);
        pGrad.addColorStop(0, '#1e1612'); pGrad.addColorStop(0.55, '#090605'); pGrad.addColorStop(1, '#000000');
        ctx.beginPath(); ctx.arc(pocket.x, pocket.y, C.POCKET_RADIUS, 0, Math.PI * 2);
        ctx.fillStyle = pGrad; ctx.fill();

        // Subtle inner woven net texture arcs
        ctx.save();
        ctx.beginPath(); ctx.arc(pocket.x, pocket.y, C.POCKET_RADIUS, 0, Math.PI * 2); ctx.clip();
        ctx.strokeStyle = 'rgba(130, 100, 75, 0.14)'; ctx.lineWidth = 1;
        for (let a = 0; a < Math.PI; a += 0.45) {
          ctx.beginPath();
          ctx.moveTo(pocket.x + Math.cos(a) * C.POCKET_RADIUS, pocket.y + Math.sin(a) * C.POCKET_RADIUS);
          ctx.lineTo(pocket.x - Math.cos(a) * C.POCKET_RADIUS, pocket.y - Math.sin(a) * C.POCKET_RADIUS);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.restore();
    }

    triggerEvents(events = []) {
      for (const ev of events) {
        if (ev.type === 'piece_hit') {
          const count = Math.min(14, Math.ceil(ev.intensity * 12));
          this._spawnParticles(ev.x, ev.y, count, 'rgba(255, 250, 238, 0.85)', 3.0 * ev.intensity, 2.4);
          if (ev.intensity > 0.35) {
            this.shockwaves.push({
              x: ev.x, y: ev.y, r: 8, maxR: 28 + ev.intensity * 42,
              color: ev.involvesStriker ? '#f8dfa0' : '#ffffff',
              life: 1.0
            });
          }
          if (ev.involvesStriker && ev.intensity > 0.48) {
            this.shakeMag = Math.max(this.shakeMag, ev.intensity * 7.5);
          }
        } else if (ev.type === 'wall_hit') {
          this._spawnParticles(ev.x, ev.y, 5, 'rgba(235, 196, 118, 0.6)', 2.0 * ev.intensity, 1.8);
        } else if (ev.type === 'coin_pocketed') {
          const color = ev.coinType === 'queen' ? '#ff596a' : ev.coinType === 'white' ? '#fff4d6' : '#8b95a5';
          this._spawnParticles(ev.x, ev.y, 26, ev.coinType === 'queen' ? '#ff8e99' : '#f8dfa0', 4.8, 3.4);
          this.shockwaves.push({ x: ev.x, y: ev.y, r: 10, maxR: 72, color: ev.coinType === 'queen' ? '#ff596a' : '#f8dfa0', life: 1.0 });
          this.pocketAnims.push({ x: ev.x, y: ev.y, color, radius: C.COIN_RADIUS, life: 1.0, angle: 0 });
        } else if (ev.type === 'striker_foul') {
          this._spawnParticles(ev.x, ev.y, 22, '#ff5b6b', 4.2, 3.2);
          this.shockwaves.push({ x: ev.x, y: ev.y, r: 10, maxR: 68, color: '#ff5b6b', life: 1.0 });
          this.shakeMag = 8.5;
        }
      }
    }

    _spawnParticles(x, y, count, color, speed, size) {
      if (this.particles.length > 180) return;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = (0.25 + Math.random() * 0.95) * speed;
        this.particles.push({
          x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          color, size: size * (0.55 + Math.random() * 0.75),
          life: 1.0, decay: 0.028 + Math.random() * 0.024
        });
      }
    }

    _updateTrails(game) {
      if (!game || game.status !== 'SIMULATING') {
        this.trails.clear();
        return;
      }
      const list = [...game.coins, game.striker];
      for (const p of list) {
        if (p.pocketed) { this.trails.delete(p.id); continue; }
        const speed = Math.hypot(p.vx, p.vy);
        if (speed > 4.5) {
          let arr = this.trails.get(p.id);
          if (!arr) { arr = []; this.trails.set(p.id, arr); }
          arr.push({ x: p.x, y: p.y, r: p.radius, type: p.type });
          if (arr.length > 7) arr.shift();
        } else {
          this.trails.delete(p.id);
        }
      }
    }

    render(game) {
      this.currentGame = game;
      this.pulsePhase += 0.065;
      this._updateTrails(game);

      const ctx = this.ctx;
      const scale = (this.displaySize * this.dpr) / C.BOARD_SIZE;

      ctx.save();
      if (this.shakeMag > 0.18) {
        ctx.translate(
          (Math.random() - 0.5) * this.shakeMag * this.dpr,
          (Math.random() - 0.5) * this.shakeMag * this.dpr
        );
        this.shakeMag *= 0.84;
      } else {
        this.shakeMag = 0;
      }

      // 1. Pre-rendered photorealistic board
      ctx.drawImage(this.boardCache, 0, 0);

      ctx.scale(scale, scale);
      if (this.flipped) {
        ctx.translate(C.BOARD_SIZE, C.BOARD_SIZE);
        ctx.rotate(Math.PI);
      }

      // 2. Subtle active baseline zone highlight
      if (game && game.status === 'AIMING') {
        const bl = C.BASELINES[game.turn];
        const alpha = this.interactionMode === 'sliding' ? 0.36 : 0.16 + Math.sin(this.pulsePhase) * 0.06;
        ctx.save();
        ctx.strokeStyle = this.isValidPlacement
          ? `rgba(248, 223, 160, ${alpha})`
          : `rgba(255, 91, 107, ${alpha + 0.15})`;
        ctx.lineWidth = 30;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(bl.minX, bl.y); ctx.lineTo(bl.maxX, bl.y); ctx.stroke();
        ctx.restore();
      }

      // 3. Shockwave rings
      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        sw.life -= 0.065;
        if (sw.life <= 0) { this.shockwaves.splice(i, 1); continue; }
        const curR = sw.r + (sw.maxR - sw.r) * (1 - sw.life);
        ctx.save();
        ctx.globalAlpha = sw.life * 0.65;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 3 * sw.life;
        ctx.beginPath(); ctx.arc(sw.x, sw.y, curR, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }

      // 4. Spiral Pocket Sink Animations
      for (let i = this.pocketAnims.length - 1; i >= 0; i--) {
        const anim = this.pocketAnims[i];
        anim.life -= 0.055;
        anim.angle += 0.25;
        if (anim.life <= 0) { this.pocketAnims.splice(i, 1); continue; }
        ctx.save();
        ctx.globalAlpha = anim.life;
        ctx.translate(anim.x + Math.cos(anim.angle) * 4 * anim.life, anim.y + Math.sin(anim.angle) * 4 * anim.life);
        ctx.beginPath(); ctx.arc(0, 0, anim.radius * anim.life, 0, Math.PI * 2);
        ctx.fillStyle = anim.color; ctx.fill();
        ctx.restore();
      }

      // 5. Kinetic speed motion-blur trails
      for (const arr of this.trails.values()) {
        for (let i = 0; i < arr.length; i++) {
          const t = arr[i];
          const frac = (i + 1) / (arr.length + 1);
          ctx.save();
          ctx.globalAlpha = frac * 0.22;
          ctx.fillStyle = t.type === 'striker' ? '#f8dfa0' : t.type === 'queen' ? '#ff6b7c' : t.type === 'white' ? '#fff4d6' : '#555562';
          ctx.beginPath(); ctx.arc(t.x, t.y, t.r * (0.65 + frac * 0.3), 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }

      // 6. Coins
      if (game) {
        for (const c of game.coins) {
          if (!c.pocketed) this._drawCoin(ctx, c);
        }

        // 7. Aiming Slingshot & Target Coin Deflection Preview
        if (this.interactionMode === 'aiming' && this.canInteract && game.status === 'AIMING' && this.aimPower > 0.05) {
          this._drawAimOverlay(ctx, game);
        }

        // 8. Striker
        if (!game.striker.pocketed) {
          this._drawStriker(ctx, game.striker, game.status === 'AIMING' && this.canInteract);
        }
      }

      // 9. Particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx; p.y += p.vy;
        p.vx *= 0.93; p.vy *= 0.93;
        p.life -= p.decay;
        if (p.life <= 0) { this.particles.splice(i, 1); continue; }
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    }

    _drawCoin(ctx, coin) {
      const { x, y, radius: r, type } = coin;

      // Grounded directional drop shadow
      ctx.beginPath();
      ctx.arc(x + 3, y + 4.2, r * 1.02, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(18, 9, 2, 0.36)';
      ctx.fill();

      // 3D sculpted disc gradient
      const grad = ctx.createRadialGradient(x - r * 0.36, y - r * 0.36, r * 0.08, x, y, r);
      if (type === 'white') {
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.45, '#f2e2c2');
        grad.addColorStop(0.85, '#cbb082');
        grad.addColorStop(1, '#9c7e4e');
      } else if (type === 'black') {
        grad.addColorStop(0, '#727280');
        grad.addColorStop(0.4, '#2c2c34');
        grad.addColorStop(0.85, '#131317');
        grad.addColorStop(1, '#070709');
      } else {
        grad.addColorStop(0, '#ff8e9b');
        grad.addColorStop(0.45, '#d42038');
        grad.addColorStop(0.85, '#8c0f22');
        grad.addColorStop(1, '#540611');
      }

      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = grad; ctx.fill();

      // Lathe-turned grooves
      ctx.strokeStyle =
        type === 'white' ? 'rgba(120, 86, 40, 0.38)' :
        type === 'queen' ? 'rgba(255, 224, 150, 0.65)' :
        'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(x, y, r * 0.74, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, r * 0.44, 0, Math.PI * 2); ctx.stroke();

      // Overhead specular rim highlight
      ctx.beginPath();
      ctx.arc(x - r * 0.25, y - r * 0.25, r * 0.28, Math.PI, Math.PI * 1.65);
      ctx.strokeStyle = type === 'black' ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.5;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Queen center crown dot
      if (type === 'queen') {
        ctx.fillStyle = '#ffe9aa';
        ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill();
      }
    }

    _drawStriker(ctx, striker, showInteractive) {
      const { x, y, radius: r } = striker;

      // Visual state halo: amber/green when valid, pulsing red when blocked, expanding glow while sliding
      if (showInteractive) {
        const haloR = r + (this.interactionMode === 'sliding' ? 8 : 5 + Math.sin(this.pulsePhase * 1.4) * 2.5);
        ctx.beginPath(); ctx.arc(x, y, haloR, 0, Math.PI * 2);
        ctx.strokeStyle = !this.isValidPlacement
          ? 'rgba(255, 85, 102, 0.92)'
          : this.interactionMode === 'sliding'
            ? 'rgba(40, 194, 142, 0.85)'
            : 'rgba(248, 223, 160, 0.58)';
        ctx.lineWidth = this.interactionMode === 'sliding' ? 3 : 2.2;
        ctx.stroke();
      }

      // Soft drop shadow
      ctx.beginPath(); ctx.arc(x + 3.5, y + 5, r * 1.03, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(12, 6, 2, 0.42)'; ctx.fill();

      // Luxury Pearl-Emerald-Gold Tournament Striker
      const grad = ctx.createRadialGradient(x - r * 0.34, y - r * 0.34, 2, x, y, r);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.5, '#f5e8c8');
      grad.addColorStop(0.84, '#d1a24e');
      grad.addColorStop(1, '#7a551a');
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = grad; ctx.fill();

      // Decorative emerald & ruby rings
      ctx.beginPath(); ctx.arc(x, y, r * 0.76, 0, Math.PI * 2);
      ctx.strokeStyle = '#186b4e'; ctx.lineWidth = 2.8; ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, r * 0.46, 0, Math.PI * 2);
      ctx.strokeStyle = '#b02231'; ctx.lineWidth = 1.8; ctx.stroke();

      // Specular glass highlight
      ctx.beginPath();
      ctx.arc(x - r * 0.25, y - r * 0.25, r * 0.35, Math.PI * 0.95, Math.PI * 1.65);
      ctx.strokeStyle = 'rgba(255,255,255,0.68)'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.stroke();

      // Center jewel
      ctx.beginPath(); ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = '#186b4e'; ctx.fill();
    }

    _drawAimOverlay(ctx, game) {
      const s = game.striker;
      const power = this.aimPower;
      const angle = this.aimAngle;
      const ringColor = power < 0.45 ? '#28c28e' : power < 0.78 ? '#f0b849' : '#e64758';

      ctx.save();
      // Power aura ring
      const ringR = s.radius + 12 + power * 48;
      ctx.beginPath(); ctx.arc(s.x, s.y, ringR, 0, Math.PI * 2);
      ctx.fillStyle = ringColor + '1c'; ctx.fill();
      ctx.lineWidth = 2.8; ctx.strokeStyle = ringColor; ctx.stroke();

      // Pull tension elastic line
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(this.aimPullX, this.aimPullY);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)'; ctx.lineWidth = 2.2;
      ctx.setLineDash([4, 4]); ctx.stroke();

      // Exact 100% Deterministic Physics Predictor (Shift+H)
      if (this.predictorEnabled && power >= 0.08 && typeof game.predictShot === 'function') {
        const cacheKey = `${game.turnCount}|${s.x.toFixed(2)}|${angle.toFixed(4)}|${power.toFixed(4)}`;
        let pred = this._predCache.key === cacheKey ? this._predCache.data : null;
        if (!pred) {
          pred = game.predictShot(s.x, angle, power);
          this._predCache = { key: cacheKey, data: pred };
        }
        if (pred) {
          this._drawPredictedPaths(ctx, game, pred);
          ctx.restore();
          return;
        }
      }

      // Raycast forward to first coin or wall
      const dirX = Math.cos(angle), dirY = Math.sin(angle);
      const maxLen = 210 + power * 360;
      let hitDist = maxLen;
      let hitCoin = null;
      let hitWallNormal = null;

      const minB = C.PLAY_MIN + s.radius, maxB = C.PLAY_MAX - s.radius;
      if (dirX < -1e-5) { const t = (minB - s.x) / dirX; if (t > 0 && t < hitDist) { hitDist = t; hitWallNormal = { x: 1, y: 0 }; } }
      else if (dirX > 1e-5) { const t = (maxB - s.x) / dirX; if (t > 0 && t < hitDist) { hitDist = t; hitWallNormal = { x: -1, y: 0 }; } }
      if (dirY < -1e-5) { const t = (minB - s.y) / dirY; if (t > 0 && t < hitDist) { hitDist = t; hitWallNormal = { x: 0, y: 1 }; } }
      else if (dirY > 1e-5) { const t = (maxB - s.y) / dirY; if (t > 0 && t < hitDist) { hitDist = t; hitWallNormal = { x: 0, y: -1 }; } }

      for (const c of game.coins) {
        if (c.pocketed) continue;
        const ocX = c.x - s.x, ocY = c.y - s.y;
        const proj = ocX * dirX + ocY * dirY;
        if (proj <= 0) continue;
        const perpSq = ocX * ocX + ocY * ocY - proj * proj;
        const sumR = s.radius + c.radius;
        if (perpSq < sumR * sumR) {
          const t = proj - Math.sqrt(sumR * sumR - perpSq);
          if (t > 0 && t < hitDist) {
            hitDist = t;
            hitCoin = c;
            hitWallNormal = null;
          }
        }
      }

      const endX = s.x + dirX * hitDist;
      const endY = s.y + dirY * hitDist;

      // Primary dotted aim line
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(endX, endY);
      ctx.strokeStyle = 'rgba(255, 252, 240, 0.92)'; ctx.lineWidth = 3;
      ctx.setLineDash([7, 7]); ctx.stroke();

      // Ghost impact ring
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(endX, endY, s.radius * 0.92, 0, Math.PI * 2);
      ctx.strokeStyle = ringColor; ctx.lineWidth = 2.2; ctx.stroke();

      // Target coin predicted travel direction vector
      if (hitCoin) {
        const nx = hitCoin.x - endX, ny = hitCoin.y - endY;
        const nLen = Math.hypot(nx, ny);
        if (nLen > 1) {
          const ux = nx / nLen, uy = ny / nLen;
          ctx.beginPath();
          ctx.moveTo(hitCoin.x, hitCoin.y);
          ctx.lineTo(hitCoin.x + ux * 110, hitCoin.y + uy * 110);
          ctx.strokeStyle = 'rgba(248, 223, 160, 0.85)';
          ctx.lineWidth = 2.6;
          ctx.setLineDash([5, 5]);
          ctx.stroke();
        }
      } else if (hitWallNormal && hitDist < maxLen) {
        const dot = dirX * hitWallNormal.x + dirY * hitWallNormal.y;
        const rx = dirX - 2 * dot * hitWallNormal.x;
        const ry = dirY - 2 * dot * hitWallNormal.y;
        ctx.beginPath();
        ctx.moveTo(endX, endY);
        ctx.lineTo(endX + rx * 105, endY + ry * 105);
        ctx.strokeStyle = 'rgba(248, 223, 160, 0.55)';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([5, 6]);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawPredictedPaths(ctx, game, pred) {
      const s = game.striker;

      // 1. Draw predicted coin trajectories & end ghosts / pocket markers
      for (const cp of pred.coinPaths) {
        if (!cp.points || cp.points.length < 2) continue;
        const strokeColor =
          cp.type === 'queen' ? 'rgba(255, 92, 118, 0.95)' :
          cp.type === 'white' ? 'rgba(255, 248, 214, 0.92)' :
          'rgba(105, 212, 255, 0.92)';

        // Soft outer glow
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cp.points[0].x, cp.points[0].y);
        for (let i = 1; i < cp.points.length; i++) {
          ctx.lineTo(cp.points[i].x, cp.points[i].y);
        }
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 5.5;
        ctx.globalAlpha = 0.24;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.setLineDash([]);
        ctx.stroke();

        // Crisp core trajectory line
        ctx.globalAlpha = 0.92;
        ctx.lineWidth = 2.4;
        ctx.stroke();

        if (cp.pocketed && cp.pocketPos) {
          // Glowing green pocket-sink confirmation ring
          ctx.beginPath();
          ctx.arc(cp.pocketPos.x, cp.pocketPos.y, C.POCKET_RADIUS + 4, 0, Math.PI * 2);
          ctx.strokeStyle = '#22f588';
          ctx.lineWidth = 3.2;
          ctx.globalAlpha = 0.95;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(cp.pocketPos.x, cp.pocketPos.y, C.COIN_RADIUS * 0.65, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(34, 245, 136, 0.35)';
          ctx.fill();
        } else if (cp.end) {
          // Exact final resting ghost circle for moved coin
          ctx.beginPath();
          ctx.arc(cp.end.x, cp.end.y, C.COIN_RADIUS, 0, Math.PI * 2);
          ctx.fillStyle = strokeColor;
          ctx.globalAlpha = 0.18;
          ctx.fill();
          ctx.globalAlpha = 0.85;
          ctx.lineWidth = 1.8;
          ctx.strokeStyle = strokeColor;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2. Draw exact striker trajectory
      if (pred.strikerPath && pred.strikerPath.length >= 2) {
        const isFoul = pred.strikerPocketed;
        const strikerColor = isFoul ? '#ff4d63' : '#22f588';

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(pred.strikerPath[0].x, pred.strikerPath[0].y);
        for (let i = 1; i < pred.strikerPath.length; i++) {
          ctx.lineTo(pred.strikerPath[i].x, pred.strikerPath[i].y);
        }
        ctx.strokeStyle = strikerColor;
        ctx.lineWidth = 6.5;
        ctx.globalAlpha = 0.22;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.setLineDash([]);
        ctx.stroke();

        ctx.globalAlpha = 0.95;
        ctx.lineWidth = 2.6;
        ctx.setLineDash([8, 5]);
        ctx.stroke();

        // Striker resting ghost or foul warning at pocket
        ctx.setLineDash([]);
        if (isFoul && pred.strikerPocketPos) {
          const px = pred.strikerPocketPos.x;
          const py = pred.strikerPocketPos.y;
          ctx.beginPath();
          ctx.arc(px, py, C.POCKET_RADIUS + 5, 0, Math.PI * 2);
          ctx.strokeStyle = '#ff4d63';
          ctx.lineWidth = 3.2;
          ctx.stroke();
          // Small X inside pocket for foul warning
          const d = 8;
          ctx.beginPath();
          ctx.moveTo(px - d, py - d); ctx.lineTo(px + d, py + d);
          ctx.moveTo(px + d, py - d); ctx.lineTo(px - d, py + d);
          ctx.lineWidth = 2.6;
          ctx.stroke();
        } else if (pred.strikerEnd) {
          ctx.beginPath();
          ctx.arc(pred.strikerEnd.x, pred.strikerEnd.y, s.radius, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(34, 245, 136, 0.16)';
          ctx.fill();
          ctx.strokeStyle = strikerColor;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    /**
     * Authentic Carrom 2-Stage Input:
     *  - Click/drag anywhere inside the baseline zone -> SLIDE striker left/right smoothly
     *  - Drag striker backward (away from baseline) -> seamlessly switch to AIM & SHOOT
     */
    _bindPointerEvents() {
      const onDown = (e) => {
        if (!this.canInteract || !this.currentGame || this.currentGame.status !== 'AIMING') return;
        const pt = this._clientToLogical(e.clientX, e.clientY);
        const s = this.currentGame.striker;
        const bl = C.BASELINES[this.currentGame.turn];
        const distToStriker = Math.hypot(pt.x - s.x, pt.y - s.y);
        const nearBaselineY = Math.abs(pt.y - bl.y) <= 28;
        const insideBaselineX = pt.x >= bl.minX - 22 && pt.x <= bl.maxX + 22;

        this.pointerStartLogical = pt;

        // Grabbed striker directly -> start in adaptive mode (will slide horizontally OR pull back to aim)
        if (distToStriker <= s.radius * 2.1) {
          this.interactionMode = 'adaptive';
          this.aimPower = 0;
          this.canvas.setPointerCapture && this.canvas.setPointerCapture(e.pointerId);
        } else if (nearBaselineY && insideBaselineX) {
          // Tapped/dragged anywhere along the baseline rail -> slide striker directly to that spot!
          this.interactionMode = 'sliding';
          const clampedX = Math.max(bl.minX, Math.min(bl.maxX, pt.x));
          this._moveStrikerAlongBaseline(clampedX);
          this.canvas.setPointerCapture && this.canvas.setPointerCapture(e.pointerId);
        }
      };

      const onMove = (e) => {
        if (this.interactionMode === 'idle' || !this.currentGame) return;
        const pt = this._clientToLogical(e.clientX, e.clientY);
        const s = this.currentGame.striker;
        const bl = C.BASELINES[this.currentGame.turn];

        if (this.interactionMode === 'adaptive' && this.pointerStartLogical) {
          const dx = pt.x - this.pointerStartLogical.x;
          const dy = pt.y - this.pointerStartLogical.y;
          const moveDist = Math.hypot(dx, dy);
          if (moveDist > 10) {
            // Side 0 (white/bottom) pulls DOWN (+dy) to shoot UP; Side 1 (black/top) pulls UP (-dy) to shoot DOWN
            const pullingBack = this.currentGame.turn === 0 ? dy > 8 : dy < -8;
            if (pullingBack && Math.abs(dy) >= Math.abs(dx) * 0.55) {
              this.interactionMode = 'aiming';
            } else {
              this.interactionMode = 'sliding';
            }
          }
        }

        if (this.interactionMode === 'sliding') {
          const clampedX = Math.max(bl.minX, Math.min(bl.maxX, pt.x));
          this._moveStrikerAlongBaseline(clampedX);
        } else if (this.interactionMode === 'aiming') {
          const dx = s.x - pt.x;
          const dy = s.y - pt.y;
          const pullDist = Math.hypot(dx, dy);
          const maxPull = 148;
          this.aimPower = Math.min(1, pullDist / maxPull);
          this.aimAngle = Math.atan2(dy, dx);
          this.aimPullX = s.x - Math.cos(this.aimAngle) * Math.min(pullDist, maxPull);
          this.aimPullY = s.y - Math.sin(this.aimAngle) * Math.min(pullDist, maxPull);
        }
      };

      const onUp = () => {
        if (this.interactionMode === 'aiming' && this.aimPower >= 0.08 && this.isValidPlacement) {
          if (this.callbacks.onShoot) {
            this.callbacks.onShoot({
              strikerX: this.currentGame.striker.x,
              angle: this.aimAngle,
              power: this.aimPower
            });
          }
        }
        this.interactionMode = 'idle';
        this.aimPower = 0;
        this.pointerStartLogical = null;
      };

      this.canvas.addEventListener('pointerdown', onDown);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    }

    _moveStrikerAlongBaseline(x) {
      if (!this.currentGame) return;
      this.currentGame.striker.x = x;
      this.currentGame.striker.y = C.BASELINES[this.currentGame.turn].y;
      this.isValidPlacement = this.currentGame.isStrikerPositionValid(x, this.currentGame.turn);
      if (this.callbacks.onStrikerSlide) {
        this.callbacks.onStrikerSlide(x, this.isValidPlacement);
      }
    }
  }

  root.CarromRenderer = CarromRenderer;
})(window);
