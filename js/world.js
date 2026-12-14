// Faithful HTML5 Canvas 2D port of WorldRenderer.cs, enhanced for iPhone 17 ProMotion & Super Retina XDR
(function () {
  'use strict';

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerpColor(a, b, t) {
    return [
      Math.round(a[0] + (b[0] - a[0]) * t),
      Math.round(a[1] + (b[1] - a[1]) * t),
      Math.round(a[2] + (b[2] - a[2]) * t)
    ];
  }

  function rgba(c, a) {
    return `rgba(${c[0]},${c[1]},${c[2]},${clamp(a, 0, 1).toFixed(4)})`;
  }

  function rgb(c) {
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }

  function drawRoundedRectPath(ctx, x, y, w, h, rx, ry) {
    const rX = Math.min(rx, w * 0.5);
    const rY = Math.min(ry !== undefined ? ry : rx, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rX, y);
    ctx.lineTo(x + w - rX, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rY);
    ctx.lineTo(x + w, y + h - rY);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rX, y + h);
    ctx.lineTo(x + rX, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rY);
    ctx.lineTo(x, y + rY);
    ctx.quadraticCurveTo(x, y, x + rX, y);
    ctx.closePath();
  }

  function drawSoftRadialGlow(ctx, cx, cy, rx, ry, col, peakAlpha255) {
    if (peakAlpha255 <= 0.5 || rx <= 0.5 || ry <= 0.5) return;
    const a0 = clamp(peakAlpha255 / 255, 0, 1);
    const a1 = a0 * 0.42;
    const a2 = a0 * 0.10;
    const g1 = Math.round(col[1] * 0.88);
    const b1 = Math.round(col[2] * 0.72);
    const g2 = Math.round(col[1] * 0.76);
    const b2 = Math.round(col[2] * 0.55);
    const g3 = Math.round(col[1] * 0.70);
    const b3 = Math.round(col[2] * 0.45);

    ctx.save();
    ctx.translate(cx, cy);
    if (Math.abs(rx - ry) > 0.5) {
      ctx.scale(1, ry / rx);
    }
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    grad.addColorStop(0.0, `rgba(${col[0]},${col[1]},${col[2]},${a0.toFixed(4)})`);
    grad.addColorStop(0.42, `rgba(${col[0]},${g1},${b1},${a1.toFixed(4)})`);
    grad.addColorStop(0.76, `rgba(${col[0]},${g2},${b2},${a2.toFixed(4)})`);
    grad.addColorStop(1.0, `rgba(${col[0]},${g3},${b3},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawSimpleRadialGlow(ctx, cx, cy, rx, ry, innerCol, innerAlpha255, outerCol) {
    if (innerAlpha255 <= 0.5 || rx <= 0.5 || ry <= 0.5) return;
    ctx.save();
    ctx.translate(cx, cy);
    if (Math.abs(rx - ry) > 0.5) {
      ctx.scale(1, ry / rx);
    }
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    grad.addColorStop(0, rgba(innerCol, innerAlpha255 / 255));
    grad.addColorStop(1, rgba(outerCol, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function getSeasonColors(season) {
    switch (season) {
      case 'otono':
        return {
          skyTop: [20, 11, 10],
          skyMid: [38, 19, 15],
          skyBot: [66, 33, 21],
          farHill: [33, 18, 15],
          midHill: [24, 13, 11],
          groundCol: [18, 10, 8]
        };
      case 'invierno':
        return {
          skyTop: [15, 12, 20],
          skyMid: [28, 21, 32],
          skyBot: [50, 32, 34],
          farHill: [25, 19, 28],
          midHill: [19, 14, 21],
          groundCol: [16, 12, 16]
        };
      case 'primavera':
        return {
          skyTop: [22, 13, 20],
          skyMid: [42, 23, 30],
          skyBot: [72, 39, 34],
          farHill: [35, 20, 26],
          midHill: [24, 14, 18],
          groundCol: [18, 11, 12]
        };
      default: // verano
        return {
          skyTop: [18, 11, 14],
          skyMid: [34, 20, 20],
          skyBot: [62, 35, 24],
          farHill: [30, 18, 18],
          midHill: [21, 13, 13],
          groundCol: [16, 10, 9]
        };
    }
  }

  class WorldRenderer {
    constructor(canvas, config) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.config = config;
      this.rng = mulberry32(2026);

      this.stars = [];
      this.particles = [];
      this.sparks = [];
      this.lanterns = [];
      this.trees = [];
      this.cabins = [];
      this.butterflies = [];
      this.shootingStars = [];

      // Public world state updated by app controller
      this.time = 0;
      this.playerX = 180.0;
      this.playerVelX = 0;
      this.playerFacing = 1.0;
      this.playerJumpY = 0;
      this.partnerJumpY = 0;
      this.kissProgress = 0;
      this.walkCycle = 0;
      this.cameraX = 180.0;

      const lastX =
        config.meses.length > 0 ? config.meses[config.meses.length - 1].worldX : 460.0;
      this.miradorX = lastX + 540.0;
      this.futureHouseX = this.miradorX + 1150.0;
      this.minWorldX = 80.0;
      this.maxWorldX = this.miradorX + 120.0;

      this.nearbyMonthIndex = -1;
      this.nearMirador = false;
      this.nearFutureHouse = false;
      this.futureUnlocked = false;
      this.allLit = false;
      this.chargeProgress = 0;
      this.chargingMonthIndex = -1;
      this.finaleBlend = 0;
      this.worldDim = 0;
      this.idleTimer = 0;

      this._heartCooldown = 0;
      this._emberCooldown = 0;
      this._particlesInit = false;

      // Viewport metrics (updated on resize)
      this.cssW = window.innerWidth || 402;
      this.cssH = window.innerHeight || 874;
      this._lastRectW = 0;
      this._lastRectH = 0;
      this.dpr = Math.min(window.devicePixelRatio || 1, 3);
      this.zoom = 1.0;
      this.vw = this.cssW;
      this.vh = this.cssH;
      this.isPortrait = this.cssH > this.cssW;

      this.serifFont = '"Cormorant Garamond", "Palatino Linotype", Georgia, serif';
      this.sansFont = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif';

      this._initScenery();
      this.resize();
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const rawW = rect.width || window.innerWidth || 402;
      const rawH = rect.height || window.innerHeight || 320;
      const prevPortrait = this.isPortrait;

      this._lastRectW = Math.round(rawW);
      this._lastRectH = Math.round(rawH);
      this.cssW = Math.max(180, rawW);
      this.cssH = Math.max(180, rawH);
      this.dpr = Math.min(window.devicePixelRatio || 1, 3);
      this.isPortrait = this.cssH > this.cssW;

      // Smart responsive virtual resolution tuned for iPhone 17 Portrait, Short Safari Landscape, PWA Landscape & Desktop
      if (this.isPortrait) {
        this.zoom = clamp(this.cssW / 470, 0.78, 1.05);
      } else {
        this.zoom = clamp(this.cssH / 540, 0.52, 1.0);
      }

      this.vw = this.cssW / this.zoom;
      this.vh = this.cssH / this.zoom;

      const targetW = Math.round(this.cssW * this.dpr);
      const targetH = Math.round(this.cssH * this.dpr);
      if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
        this.canvas.width = targetW;
        this.canvas.height = targetH;
      }

      // Re-distribute ambient particles cleanly when switching orientation
      if (this._particlesInit && prevPortrait !== this.isPortrait) {
        for (let i = 0; i < this.particles.length; i++) {
          this.particles[i].x = this.rng() * this.vw;
          this.particles[i].y = this.rng() * this.vh * 0.85;
        }
      }
    }

    getGroundY() {
      if (this.isPortrait) {
        // Leave generous space below ground for ergonomic thumb controls on iPhone 17 portrait
        return this.vh * (0.68 + this.finaleBlend * 0.14);
      }
      return this.vh * (0.76 + this.finaleBlend * 0.12);
    }

    getLookahead() {
      return this.isPortrait ? 42.0 : 85.0;
    }

    worldToScreenX(worldX, vw) {
      return worldX - this.cameraX + vw * 0.5;
    }

    clientToWorldX(clientX) {
      const rect = this.canvas.getBoundingClientRect();
      const vx = (clientX - rect.left) / this.zoom;
      return vx - this.vw * 0.5 + this.cameraX;
    }

    _initScenery() {
      // Stars
      for (let i = 0; i < 110; i++) {
        this.stars.push({
          x: this.rng() * 2400.0,
          y: this.rng() * 0.56,
          size: 0.9 + this.rng() * 2.1,
          phase: this.rng() * Math.PI * 2.0,
          speed: 0.7 + this.rng() * 1.8,
          brightness: 0.35 + this.rng() * 0.65
        });
      }

      // Trees along background parallax hills
      for (let x = -300; x < this.futureHouseX + 1100; x += 95 + this.rng() * 140) {
        this.trees.push({
          worldX: x,
          scale: 0.65 + this.rng() * 0.85,
          style: Math.floor(this.rng() * 3),
          layer: this.rng() < 0.45 ? 0 : 1
        });
      }

      // Occasional distant cozy cottages with glowing amber windows
      for (let x = 220; x < this.futureHouseX + 500; x += 820 + this.rng() * 480) {
        this.cabins.push({
          worldX: x,
          scale: 0.75 + this.rng() * 0.45,
          windowPhase: this.rng() * Math.PI * 2.0
        });
      }

      // Sky lanterns for the finale (64 lanterns sorted by depth)
      for (let i = 0; i < 64; i++) {
        const depth = 0.32 + Math.pow(this.rng(), 1.3) * 0.92;
        this.lanterns.push({
          x: 0.04 + this.rng() * 0.92,
          y: 0.15 + this.rng() * 1.35,
          depth,
          speedY: (0.022 + this.rng() * 0.028) * depth,
          swayAmp: 0.008 + this.rng() * 0.016,
          swayFreq: 0.4 + this.rng() * 0.6,
          phase: this.rng() * Math.PI * 2.0,
          glowHueShift: (this.rng() - 0.5) * 18.0
        });
      }
      this.lanterns.sort((a, b) => a.depth - b.depth);
    }

    _ensureParticles(w, h) {
      if (this._particlesInit || w < 100 || h < 100) return;
      this._particlesInit = true;
      for (let i = 0; i < 68; i++) {
        this.particles.push({
          x: this.rng() * w,
          y: this.rng() * h * 0.85,
          size: 1.6 + this.rng() * 3.4,
          phase: this.rng() * Math.PI * 2.0,
          alpha: 0.25 + this.rng() * 0.65,
          rotation: this.rng() * Math.PI * 2.0,
          rotSpeed: (this.rng() - 0.5) * 1.8,
          vx: (this.rng() - 0.5) * 18.0,
          vy: (this.rng() - 0.5) * 14.0
        });
      }
    }

    spawnIgniteBurst(worldX, groundYOffset) {
      for (let i = 0; i < 28; i++) {
        const ang = this.rng() * Math.PI * 2.0;
        const spd = 30.0 + this.rng() * 115.0;
        const maxLife = 0.85 + this.rng() * 0.95;
        this.sparks.push({
          worldX: worldX + (this.rng() - 0.5) * 14.0,
          y: groundYOffset - 86.0 + (this.rng() - 0.5) * 14.0,
          vx: Math.cos(ang) * spd * 0.75,
          vy: Math.sin(ang) * spd * 0.6 - 55.0,
          maxLife,
          life: maxLife,
          size: 2.0 + this.rng() * 3.2,
          isHeart: false
        });
      }
    }

    spawnButterflies(count) {
      const w = this.vw;
      const h = this.vh;
      for (let i = 0; i < count; i++) {
        const maxLife = 5.5 + this.rng() * 3.5;
        this.butterflies.push({
          x: w * (0.12 + this.rng() * 0.76),
          y: h * (0.58 + this.rng() * 0.30),
          vx: (this.rng() - 0.5) * 44.0,
          vy: -34.0 - this.rng() * 38.0,
          flapPhase: this.rng() * Math.PI * 2.0,
          flapSpeed: 9.0 + this.rng() * 6.0,
          size: 6.5 + this.rng() * 5.0,
          maxLife,
          life: maxLife,
          warmRose: this.rng() < 0.35
        });
      }
    }

    triggerShootingStar() {
      const w = this.vw;
      const h = this.vh;
      this.shootingStars.push({
        x: w * (0.72 + this.rng() * 0.22),
        y: h * (0.08 + this.rng() * 0.12),
        vx: -w * 0.48,
        vy: h * 0.18,
        maxLife: 1.45,
        life: 1.45
      });
    }

    spawnKissHearts(worldX) {
      for (let i = 0; i < 8; i++) {
        const maxLife = 1.8 + this.rng() * 1.1;
        this.sparks.push({
          worldX: worldX + (this.rng() - 0.5) * 32.0,
          y: -58.0 - this.rng() * 16.0,
          vx: (this.rng() - 0.5) * 26.0,
          vy: -26.0 - this.rng() * 24.0,
          maxLife,
          life: maxLife,
          size: 5.0 + this.rng() * 2.5,
          isHeart: true
        });
      }
      for (let i = 0; i < 8; i++) {
        const maxLife = 0.9 + this.rng() * 0.6;
        this.sparks.push({
          worldX: worldX + (this.rng() - 0.5) * 28.0,
          y: -52.0 - this.rng() * 14.0,
          vx: (this.rng() - 0.5) * 36.0,
          vy: -22.0 - this.rng() * 28.0,
          maxLife,
          life: maxLife,
          size: 1.8 + this.rng() * 1.8,
          isHeart: false
        });
      }
    }

    spawnJumpSparkles(worldX, liftY) {
      for (let i = 0; i < 6; i++) {
        const maxLife = 0.55 + this.rng() * 0.35;
        this.sparks.push({
          worldX: worldX + (this.rng() - 0.5) * 24.0,
          y: -24.0 - liftY + (this.rng() - 0.5) * 14.0,
          vx: (this.rng() - 0.5) * 42.0,
          vy: -18.0 - this.rng() * 34.0,
          maxLife,
          life: maxLife,
          size: 1.6 + this.rng() * 1.8,
          isHeart: false
        });
      }
    }

    spawnFootstepDust(worldX) {
      for (let i = 0; i < 2; i++) {
        const maxLife = 0.45 + this.rng() * 0.25;
        this.sparks.push({
          worldX: worldX + (this.rng() - 0.5) * 16.0,
          y: -4.0,
          vx: -this.playerFacing * (12.0 + this.rng() * 18.0),
          vy: -14.0 - this.rng() * 18.0,
          maxLife,
          life: maxLife,
          size: 1.8 + this.rng() * 1.6,
          isHeart: false
        });
      }
    }

    update(dt) {
      this.time += dt;
      const w = this.vw;
      const h = this.vh;
      this._ensureParticles(w, h);

      // Smooth month light ramps
      for (let i = 0; i < this.config.meses.length; i++) {
        const m = this.config.meses[i];
        if (m.isLit && m.lightProgress < 1.0) {
          m.lightProgress = Math.min(1.0, m.lightProgress + dt * 1.4);
        }
      }

      // Seasonal ambient particles
      const season = this._getCurrentSeason();
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        p.phase += dt * 1.4;
        p.rotation += p.rotSpeed * dt;

        if (season === 'verano') {
          p.x += (Math.sin(p.phase * 0.8) * 14.0 - this.playerVelX * 0.14) * dt;
          p.y += (Math.cos(p.phase * 0.6) * 9.0 - 5.0) * dt;
        } else if (season === 'otono') {
          p.x += (-22.0 + Math.sin(p.phase * 1.3) * 26.0 - this.playerVelX * 0.18) * dt;
          p.y += (24.0 + p.size * 4.5) * dt;
        } else if (season === 'invierno') {
          p.x += (Math.sin(p.phase * 0.9) * 14.0 - 8.0 - this.playerVelX * 0.15) * dt;
          p.y += (18.0 + p.size * 4.0) * dt;
        } else {
          p.x += (-14.0 + Math.sin(p.phase * 1.1) * 20.0 - this.playerVelX * 0.16) * dt;
          p.y += (11.0 + Math.cos(p.phase) * 8.0) * dt;
        }

        if (p.x < -20) p.x += w + 40;
        if (p.x > w + 20) p.x -= w + 40;
        if (p.y < -20) p.y = h * 0.82;
        if (p.y > h * 0.86) p.y = -12;
      }

      // Continuous embers from lit candles + charging sparks
      this._emberCooldown -= dt;
      if (this._emberCooldown <= 0) {
        this._emberCooldown = 0.12;
        for (let i = 0; i < this.config.meses.length; i++) {
          const m = this.config.meses[i];
          if (m.isLit && Math.abs(m.worldX - this.cameraX) < w * 0.9 && this.rng() < 0.35) {
            const maxLife = 1.4 + this.rng() * 1.0;
            this.sparks.push({
              worldX: m.worldX + (this.rng() - 0.5) * 12.0,
              y: -88.0,
              vx: (this.rng() - 0.5) * 14.0,
              vy: -26.0 - this.rng() * 24.0,
              maxLife,
              life: maxLife,
              size: 1.4 + this.rng() * 1.8,
              isHeart: false
            });
          }
        }
        if (
          this.chargeProgress > 0.05 &&
          this.chargingMonthIndex >= 0 &&
          this.chargingMonthIndex < this.config.meses.length
        ) {
          const cm = this.config.meses[this.chargingMonthIndex];
          const maxLife = 0.65 + this.rng() * 0.45;
          this.sparks.push({
            worldX: cm.worldX + (this.rng() - 0.5) * 18.0,
            y: -84.0,
            vx: (this.rng() - 0.5) * 32.0,
            vy: -35.0 - this.chargeProgress * 55.0,
            maxLife,
            life: maxLife,
            size: 1.8 + this.chargeProgress * 2.2,
            isHeart: false
          });
        }
      }

      // Gentle floating tiny heart when standing together by a lit candle or during finale
      this._heartCooldown -= dt;
      const calmTogether =
        (Math.abs(this.playerVelX) < 5.0 &&
          this.idleTimer > 2.2 &&
          this.nearbyMonthIndex >= 0 &&
          this.config.meses[this.nearbyMonthIndex].isLit) ||
        this.finaleBlend > 0.5;
      if (calmTogether && this._heartCooldown <= 0) {
        this._heartCooldown = 2.6 + this.rng() * 2.2;
        this.sparks.push({
          worldX: (this.finaleBlend > 0.5 ? this.miradorX : this.playerX) + (this.rng() - 0.5) * 14.0,
          y: -66.0,
          vx: (this.rng() - 0.5) * 10.0,
          vy: -22.0 - this.rng() * 10.0,
          maxLife: 2.6,
          life: 2.6,
          size: 5.5,
          isHeart: true
        });
      }

      // Update sparks
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const sp = this.sparks[i];
        sp.life -= dt;
        if (sp.life <= 0) {
          this.sparks.splice(i, 1);
          continue;
        }
        sp.worldX += sp.vx * dt + Math.sin(this.time * 3.0 + i) * 6.0 * dt;
        sp.y += sp.vy * dt;
        sp.vy *= Math.pow(0.65, dt);
      }

      // Update butterflies
      for (let i = this.butterflies.length - 1; i >= 0; i--) {
        const b = this.butterflies[i];
        b.life -= dt;
        if (b.life <= 0) {
          this.butterflies.splice(i, 1);
          continue;
        }
        b.flapPhase += dt * b.flapSpeed;
        b.x += (b.vx + Math.sin(b.flapPhase * 0.35) * 26.0) * dt;
        b.y += (b.vy + Math.cos(b.flapPhase * 0.5) * 14.0) * dt;
      }

      // Update shooting stars
      for (let i = this.shootingStars.length - 1; i >= 0; i--) {
        const st = this.shootingStars[i];
        st.life -= dt;
        if (st.life <= 0) {
          this.shootingStars.splice(i, 1);
          continue;
        }
        st.x += st.vx * dt;
        st.y += st.vy * dt;
      }

      // Update rising finale lanterns
      if (this.finaleBlend > 0.01) {
        for (let i = 0; i < this.lanterns.length; i++) {
          const l = this.lanterns[i];
          l.y -= l.speedY * dt;
          if (l.y < -0.18) {
            l.y = 1.18 + this.rng() * 0.25;
            l.x = 0.04 + this.rng() * 0.92;
          }
        }
      }
    }

    _getCurrentSeason() {
      const meses = this.config.meses;
      if (meses.length === 0) return 'verano';
      let nearest = 0;
      let best = Infinity;
      for (let i = 0; i < meses.length; i++) {
        const d = Math.abs(meses[i].worldX - this.cameraX);
        if (d < best) {
          best = d;
          nearest = i;
        }
      }
      return meses[nearest].estacion;
    }

    _getBlendedPalette() {
      const meses = this.config.meses;
      if (meses.length === 0) return getSeasonColors('verano');

      let idxA = 0;
      for (let i = 0; i < meses.length; i++) {
        if (this.cameraX >= meses[i].worldX) idxA = i;
      }
      const idxB = Math.min(meses.length - 1, idxA + 1);
      let blend = 0.0;
      if (idxB > idxA) {
        const span = meses[idxB].worldX - meses[idxA].worldX;
        if (span > 1.0) {
          blend = clamp((this.cameraX - meses[idxA].worldX) / span, 0, 1);
        }
      }

      const p1 = getSeasonColors(meses[idxA].estacion);
      const p2 = getSeasonColors(meses[idxB].estacion);

      let skyTop = lerpColor(p1.skyTop, p2.skyTop, blend);
      const skyMid = lerpColor(p1.skyMid, p2.skyMid, blend);
      let skyBot = lerpColor(p1.skyBot, p2.skyBot, blend);
      const farHill = lerpColor(p1.farHill, p2.farHill, blend);
      const midHill = lerpColor(p1.midHill, p2.midHill, blend);
      const groundCol = lerpColor(p1.groundCol, p2.groundCol, blend);

      if (this.finaleBlend > 0.01) {
        skyTop = lerpColor(skyTop, [16, 10, 14], this.finaleBlend * 0.6);
        skyBot = lerpColor(skyBot, [64, 33, 22], this.finaleBlend * 0.55);
      }
      return { skyTop, skyMid, skyBot, farHill, midHill, groundCol };
    }

    render() {
      // Auto-sync canvas dimensions if Safari toolbar or orientation animated since last frame
      const rect = this.canvas.getBoundingClientRect();
      if (
        Math.abs(Math.round(rect.width) - this._lastRectW) > 1 ||
        Math.abs(Math.round(rect.height) - this._lastRectH) > 1
      ) {
        this.resize();
      }

      const ctx = this.ctx;
      const w = this.vw;
      const h = this.vh;
      if (w < 10 || h < 10) return;

      const scale = this.dpr * this.zoom;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);

      const pal = this._getBlendedPalette();
      const groundY = this.getGroundY();

      // 1. Warm nocturnal sky gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0.0, rgb(pal.skyTop));
      skyGrad.addColorStop(0.56, rgb(pal.skyMid));
      skyGrad.addColorStop(1.0, rgb(pal.skyBot));
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // 2. Stars, Moon & Shooting Stars
      this._drawStarsAndMoon(ctx, w, h, groundY);
      this._drawShootingStars(ctx);

      // 3. Far sky lanterns (behind hills during finale)
      if (this.finaleBlend > 0.01) {
        this._drawSkyLanterns(ctx, w, h, groundY, 0.0, 0.62);
      }

      // 4. Far rolling hills & cottages
      this._drawHillsLayer(ctx, w, h, groundY - 82, 0.14, 52.0, 0.0024, pal.farHill, 0);
      this._drawDistantCabins(ctx, w, groundY - 72, 0.14);
      this._drawHillsLayer(ctx, w, h, groundY - 34, 0.32, 34.0, 0.0042, pal.midHill, 1);

      // 5. Ground, illuminated golden path & swaying grass
      this._drawGroundAndPath(ctx, w, h, groundY, pal.groundCol);

      // 6. Month Candle Lantern Pedestals
      this._drawMonthLanterns(ctx, w, groundY);

      // 7. El Mirador & secret Future House under construction
      this._drawMirador(ctx, w, groundY);
      if (this.futureUnlocked && this.finaleBlend < 0.05) {
        this._drawFutureHouse(ctx, w, groundY);
      }

      // 8. Tochi & Nico walking hand-in-hand (or sitting at Mirador)
      this._drawCharacters(ctx, w, groundY);

      // 9. Sparks, embers & floating hearts
      this._drawSparks(ctx, w, groundY);

      // 10. Seasonal ambient particles & butterflies
      this._drawAmbientParticles(ctx);
      this._drawButterflies(ctx);

      // 11. Foreground near lanterns during finale
      if (this.finaleBlend > 0.01) {
        this._drawSkyLanterns(ctx, w, h, groundY, 0.62, 2.0);
      }

      // 12. Foreground parallax grass silhouettes
      this._drawForegroundSilhouettes(ctx, w, h);

      // 13. Warm vignette
      this._drawWarmVignette(ctx, w, h);

      // 14. Modal dim scrim
      if (this.worldDim > 0.005) {
        ctx.fillStyle = `rgba(13,7,5,${((this.worldDim * 175) / 255).toFixed(4)})`;
        ctx.fillRect(0, 0, w, h);
      }
    }

    _drawShootingStars(ctx) {
      for (let i = 0; i < this.shootingStars.length; i++) {
        const st = this.shootingStars[i];
        const frac = Math.max(0.0, st.life / st.maxLife);
        const vis = Math.sin(frac * Math.PI);
        const tailLen = 0.24;
        const hx = st.x;
        const hy = st.y;
        const tx = st.x - st.vx * tailLen;
        const ty = st.y - st.vy * tailLen;

        const trail = ctx.createLinearGradient(hx, hy, tx, ty);
        trail.addColorStop(0, `rgba(255,240,198,${((235 * vis) / 255).toFixed(4)})`);
        trail.addColorStop(1, 'rgba(255,190,96,0)');

        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = trail;
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(tx, ty);
        ctx.stroke();

        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.restore();

        drawSoftRadialGlow(ctx, hx, hy, 20, 20, [255, 232, 168], 210 * vis);
        ctx.fillStyle = `rgba(255,250,230,${((250 * vis) / 255).toFixed(4)})`;
        ctx.beginPath();
        ctx.arc(hx, hy, 3.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawButterflies(ctx) {
      for (let i = 0; i < this.butterflies.length; i++) {
        const b = this.butterflies[i];
        const frac = Math.max(0.0, b.life / b.maxLife);
        const fade = frac > 0.85 ? (1.0 - frac) / 0.15 : Math.min(1.0, frac / 0.25);
        const wingScale = 0.28 + 0.72 * Math.abs(Math.sin(b.flapPhase));
        const wingRgb = b.warmRose ? [246, 176, 152] : [252, 208, 120];

        drawSoftRadialGlow(ctx, b.x, b.y, b.size * 2.6, b.size * 2.6, wingRgb, 72.0 * fade);

        const angle = (Math.atan2(b.vy, b.vx) + Math.PI * 0.5) * 0.25;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(angle);
        ctx.fillStyle = rgba(wingRgb, (215 * fade) / 255);

        const s = b.size;
        ctx.beginPath();
        ctx.ellipse(-s * 0.45 * wingScale, -s * 0.18, s * 0.55 * wingScale, s * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(s * 0.45 * wingScale, -s * 0.18, s * 0.55 * wingScale, s * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(-s * 0.34 * wingScale, s * 0.32, s * 0.36 * wingScale, s * 0.30, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(s * 0.34 * wingScale, s * 0.32, s * 0.36 * wingScale, s * 0.30, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawStarsAndMoon(ctx, w, h, groundY) {
      const parallaxX = this.cameraX * 0.04;
      const span = w + 120.0;
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        let sx = (s.x - parallaxX) % span;
        if (sx < 0) sx += span;
        sx -= 60.0;
        const sy = s.y * (groundY - 40.0);
        const twinkle = 0.55 + 0.45 * Math.sin(this.time * s.speed + s.phase);
        const alpha = (s.brightness * twinkle * 210.0) / 255.0;
        ctx.fillStyle =
          i % 4 === 0
            ? `rgba(255,224,172,${alpha.toFixed(4)})`
            : `rgba(252,238,214,${alpha.toFixed(4)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, s.size * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }

      const journeyFrac = clamp(this.cameraX / Math.max(1.0, this.miradorX), 0, 1);
      const moonX = w * (this.isPortrait ? 0.80 - journeyFrac * 0.16 : 0.78 - journeyFrac * 0.16);
      const moonY = h * (this.isPortrait ? 0.21 - Math.sin(journeyFrac * Math.PI) * 0.04 : 0.18 - Math.sin(journeyFrac * Math.PI) * 0.04);

      drawSimpleRadialGlow(ctx, moonX, moonY, 125, 125, [255, 212, 145], 52, [255, 190, 110]);
      drawSimpleRadialGlow(ctx, moonX, moonY, 54, 54, [255, 228, 175], 95, [255, 200, 120]);

      ctx.fillStyle = 'rgb(252,232,192)';
      ctx.beginPath();
      ctx.arc(moonX, moonY, 24, 0, Math.PI * 2);
      ctx.fill();
    }

    _drawHillsLayer(ctx, w, h, baseY, parallax, amp, freq, col, layerId) {
      ctx.fillStyle = rgb(col);
      ctx.beginPath();
      ctx.moveTo(-10, h + 10);
      ctx.lineTo(-10, baseY);
      for (let x = -10; x <= w + 24; x += 22) {
        const wx = x + this.cameraX * parallax;
        const ridge =
          Math.sin(wx * freq) * amp +
          Math.sin(wx * freq * 2.17 + 1.4) * (amp * 0.42) +
          Math.cos(wx * freq * 0.53) * (amp * 0.35);
        ctx.lineTo(x, baseY + ridge);
      }
      ctx.lineTo(w + 24, h + 10);
      ctx.closePath();
      ctx.fill();

      const treeCol = [
        Math.max(0, col[0] - 5),
        Math.max(0, col[1] - 4),
        Math.max(0, col[2] - 4)
      ];
      ctx.fillStyle = rgb(treeCol);

      for (let i = 0; i < this.trees.length; i++) {
        const t = this.trees[i];
        if (t.layer !== layerId) continue;
        const sx = t.worldX - this.cameraX * parallax + w * 0.5;
        if (sx < -80 || sx > w + 80) continue;
        const wx = sx + this.cameraX * parallax;
        const ridge =
          Math.sin(wx * freq) * amp +
          Math.sin(wx * freq * 2.17 + 1.4) * (amp * 0.42) +
          Math.cos(wx * freq * 0.53) * (amp * 0.35);
        const ty = baseY + ridge + 6;
        const th = (layerId === 0 ? 34.0 : 52.0) * t.scale;
        const tw = th * 0.42;

        if (t.style === 0) {
          ctx.beginPath();
          ctx.ellipse(sx, ty - th * 0.48, tw * 0.42, th * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (t.style === 1) {
          ctx.beginPath();
          ctx.moveTo(sx, ty - th);
          ctx.lineTo(sx + tw * 0.72, ty - th * 0.25);
          ctx.lineTo(sx - tw * 0.72, ty - th * 0.25);
          ctx.closePath();
          ctx.fill();
          ctx.fillRect(sx - 2, ty - th * 0.28, 4, th * 0.32);
        } else {
          ctx.fillRect(sx - 2.2, ty - th * 0.45, 4.4, th * 0.48);
          ctx.beginPath();
          ctx.ellipse(sx, ty - th * 0.62, tw * 0.75, th * 0.34, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    _drawDistantCabins(ctx, w, baseY, parallax) {
      for (let i = 0; i < this.cabins.length; i++) {
        const c = this.cabins[i];
        const sx = c.worldX - this.cameraX * parallax + w * 0.5;
        if (sx < -60 || sx > w + 60) continue;

        const wx = sx + this.cameraX * parallax;
        const ridge =
          Math.sin(wx * 0.0024) * 52.0 +
          Math.sin(wx * 0.0024 * 2.17 + 1.4) * (52.0 * 0.42) +
          Math.cos(wx * 0.0024 * 0.53) * (52.0 * 0.35);
        const cy = baseY + ridge + 2;
        const cw = 26 * c.scale;
        const ch = 16 * c.scale;

        ctx.fillStyle = 'rgb(22,13,12)';
        ctx.fillRect(sx - cw * 0.5, cy - ch, cw, ch);
        ctx.beginPath();
        ctx.moveTo(sx - cw * 0.65, cy - ch);
        ctx.lineTo(sx, cy - ch - 11 * c.scale);
        ctx.lineTo(sx + cw * 0.65, cy - ch);
        ctx.closePath();
        ctx.fill();

        const flick = 0.8 + 0.2 * Math.sin(this.time * 3.1 + c.windowPhase);
        drawSimpleRadialGlow(ctx, sx, cy - ch * 0.48, 14 * c.scale, 14 * c.scale, [255, 198, 102], 150 * flick, [255, 160, 60]);
        ctx.fillStyle = 'rgb(255,214,132)';
        ctx.fillRect(sx - 2.4 * c.scale, cy - ch * 0.62, 4.8 * c.scale, 4.4 * c.scale);
      }
    }

    _drawGroundAndPath(ctx, w, h, groundY, groundCol) {
      const topCol = [
        Math.min(255, groundCol[0] + 12),
        Math.min(255, groundCol[1] + 8),
        Math.min(255, groundCol[2] + 6)
      ];
      const gGrad = ctx.createLinearGradient(0, groundY, 0, h + 10);
      gGrad.addColorStop(0, rgb(topCol));
      gGrad.addColorStop(1, 'rgb(10,6,5)');
      ctx.fillStyle = gGrad;
      ctx.fillRect(0, groundY, w, h - groundY + 10);

      // Soft footpath band
      const pGrad = ctx.createLinearGradient(0, groundY + 1, 0, groundY + 17);
      pGrad.addColorStop(0, 'rgba(102,68,48,0.255)');
      pGrad.addColorStop(1, 'rgba(40,24,16,0.047)');
      ctx.fillStyle = pGrad;
      ctx.fillRect(0, groundY + 1, w, 16);

      // Golden thread between lit candles
      const meses = this.config.meses;
      for (let i = 0; i < meses.length - 1; i++) {
        const a = meses[i];
        const b = meses[i + 1];
        if (a.isLit && b.isLit) {
          const x1 = this.worldToScreenX(a.worldX, w);
          const x2 = this.worldToScreenX(b.worldX, w);
          if (x2 < -50 || x1 > w + 50) continue;
          const glow = Math.min(a.lightProgress, b.lightProgress) * (0.75 + 0.25 * Math.sin(this.time * 2.0 + i));
          ctx.strokeStyle = `rgba(255,185,86,${((48 * glow) / 255).toFixed(4)})`;
          ctx.lineWidth = 7.0;
          ctx.beginPath();
          ctx.moveTo(x1, groundY + 4);
          ctx.lineTo(x2, groundY + 4);
          ctx.stroke();

          ctx.strokeStyle = `rgba(255,218,138,${((120 * glow) / 255).toFixed(4)})`;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(x1, groundY + 4);
          ctx.lineTo(x2, groundY + 4);
          ctx.stroke();
        }
      }

      // Golden thread to Mirador when all candles lit
      if (this.allLit && meses.length > 0) {
        const x1 = this.worldToScreenX(meses[meses.length - 1].worldX, w);
        const x2 = this.worldToScreenX(this.miradorX, w);
        const pulse = 0.65 + 0.35 * Math.sin(this.time * 2.6);
        ctx.strokeStyle = `rgba(255,198,102,${((60 * pulse) / 255).toFixed(4)})`;
        ctx.lineWidth = 8.0;
        ctx.beginPath();
        ctx.moveTo(x1, groundY + 4);
        ctx.lineTo(x2, groundY + 4);
        ctx.stroke();

        ctx.strokeStyle = `rgba(255,232,165,${((150 * pulse) / 255).toFixed(4)})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(x1, groundY + 4);
        ctx.lineTo(x2, groundY + 4);
        ctx.stroke();
      }

      // Dashed golden path leading past Mirador to Future House
      if (this.futureUnlocked && this.finaleBlend < 0.05) {
        const x1 = this.worldToScreenX(this.miradorX + 55.0, w);
        const x2 = this.worldToScreenX(this.futureHouseX - 75.0, w);
        const pulse = 0.55 + 0.30 * Math.sin(this.time * 2.1);
        ctx.strokeStyle = `rgba(255,198,102,${((44 * pulse) / 255).toFixed(4)})`;
        ctx.lineWidth = 6.0;
        ctx.beginPath();
        ctx.moveTo(x1, groundY + 4);
        ctx.lineTo(x2, groundY + 4);
        ctx.stroke();

        ctx.save();
        ctx.strokeStyle = `rgba(255,228,162,${((110 * pulse) / 255).toFixed(4)})`;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 8]);
        ctx.lineDashOffset = -this.time * 18.0;
        ctx.beginPath();
        ctx.moveTo(x1, groundY + 4);
        ctx.lineTo(x2, groundY + 4);
        ctx.stroke();
        ctx.restore();
      }

      // Subtle swaying grass blades & stepping stones
      const startTile = Math.floor((this.cameraX - w * 0.6) / 38.0) * 38.0;
      const endTile = this.cameraX + w * 0.6;
      ctx.strokeStyle = 'rgba(48,30,24,0.55)';
      ctx.lineWidth = 1.4;
      ctx.fillStyle = 'rgba(92,64,48,0.294)';

      for (let wx = startTile; wx <= endTile; wx += 38.0) {
        const sx = this.worldToScreenX(wx, w);
        const hash = Math.abs(Math.trunc(wx * 13.37));
        const sway = Math.sin(this.time * 1.9 + wx * 0.03) * 3.8;
        const gh = 7.0 + (hash % 7);

        ctx.beginPath();
        ctx.moveTo(sx, groundY + 2);
        ctx.lineTo(sx + sway, groundY - gh);
        ctx.moveTo(sx + 5, groundY + 2);
        ctx.lineTo(sx + 5 + sway * 0.8 + 2, groundY - gh * 0.72);
        ctx.stroke();

        if (hash % 3 === 0) {
          ctx.beginPath();
          ctx.ellipse(sx + 12, groundY + 7 + (hash % 5), 9.0, 2.8, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    _drawMonthLanterns(ctx, w, groundY) {
      const meses = this.config.meses;
      for (let i = 0; i < meses.length; i++) {
        const m = meses[i];
        const sx = this.worldToScreenX(m.worldX, w);
        if (sx < -260 || sx > w + 260) continue;

        const flicker =
          0.88 + 0.08 * Math.sin(this.time * 7.3 + i * 2.1) + 0.04 * Math.sin(this.time * 13.7 + i * 4.7);
        const isChargingThis = this.chargingMonthIndex === i && this.chargeProgress > 0.01;
        const lightStrength = m.isLit ? m.lightProgress : isChargingThis ? this.chargeProgress * 0.85 : 0.0;

        if (lightStrength > 0.01) {
          const rWide = (210.0 + 40.0 * lightStrength) * flicker;
          drawSoftRadialGlow(ctx, sx, groundY - 82, rWide, rWide, [255, 174, 74], 88.0 * lightStrength);
          drawSoftRadialGlow(
            ctx,
            sx,
            groundY + 6,
            145 * lightStrength * flicker,
            30 * lightStrength,
            [255, 190, 94],
            96.0 * lightStrength
          );
        } else {
          const invite = (this.nearbyMonthIndex === i ? 0.55 : 0.22) * (0.7 + 0.3 * Math.sin(this.time * 2.4 + i));
          drawSimpleRadialGlow(ctx, sx, groundY - 82, 54, 54, [255, 180, 95], 58 * invite, [255, 150, 60]);
        }

        // Stone base + carved wooden pedestal
        ctx.fillStyle = 'rgb(48,33,27)';
        drawRoundedRectPath(ctx, sx - 18, groundY - 8, 36, 10, 4, 4);
        ctx.fill();

        ctx.fillStyle = 'rgb(42,26,20)';
        ctx.strokeStyle = 'rgba(175,118,68,0.353)';
        ctx.lineWidth = 1.2;
        ctx.fillRect(sx - 4.5, groundY - 72, 9, 65);
        ctx.strokeRect(sx - 4.5, groundY - 72, 9, 65);

        // Ornate brass shelf
        ctx.fillStyle = 'rgb(138,96,52)';
        drawRoundedRectPath(ctx, sx - 14, groundY - 74, 28, 5, 2, 2);
        ctx.fill();

        // Glass cage
        ctx.fillStyle =
          lightStrength > 0.01
            ? `rgba(255,206,118,${((55 + 90 * lightStrength) / 255).toFixed(4)})`
            : 'rgba(210,175,135,0.094)';
        ctx.strokeStyle = 'rgb(126,88,52)';
        ctx.lineWidth = 1.5;
        drawRoundedRectPath(ctx, sx - 12, groundY - 102, 24, 28, 4, 4);
        ctx.fill();
        ctx.stroke();

        // Roof cap + ring
        ctx.fillStyle = 'rgb(138,96,52)';
        ctx.beginPath();
        ctx.moveTo(sx - 15, groundY - 101);
        ctx.lineTo(sx, groundY - 114);
        ctx.lineTo(sx + 15, groundY - 101);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgb(126,88,52)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(sx, groundY - 117, 3.2, 0, Math.PI * 2);
        ctx.stroke();

        // Wax candle inside
        ctx.fillStyle = 'rgb(236,218,186)';
        drawRoundedRectPath(ctx, sx - 4.5, groundY - 88, 9, 14, 1.5, 1.5);
        ctx.fill();

        // Dancing flame or wick
        if (lightStrength > 0.02) {
          const sway = Math.sin(this.time * 9.5 + i * 1.7) * 1.4;
          const fScale = (0.45 + 0.65 * lightStrength) * flicker;
          const flameH = 13.0 * fScale;
          const flameW = 4.6 * fScale;
          const fx = sx;
          const fy = groundY - 88;

          drawSimpleRadialGlow(ctx, fx + sway * 0.4, fy - flameH * 0.5, 26 * fScale, 26 * fScale, [255, 224, 140], 170 * lightStrength, [255, 160, 60]);

          ctx.fillStyle = 'rgb(255,164,58)';
          ctx.beginPath();
          ctx.moveTo(fx, fy);
          ctx.quadraticCurveTo(fx - flameW, fy - flameH * 0.45, fx + sway, fy - flameH);
          ctx.quadraticCurveTo(fx + flameW, fy - flameH * 0.45, fx, fy);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = 'rgb(255,245,205)';
          ctx.beginPath();
          ctx.ellipse(fx + sway * 0.35, fy - flameH * 0.36, flameW * 0.42, flameH * 0.34, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = 'rgb(82,58,44)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(sx, groundY - 88);
          ctx.lineTo(sx, groundY - 92);
          ctx.stroke();
        }

        // Golden radial charging ring while holding action
        if (isChargingThis) {
          this._drawChargeArc(ctx, sx, groundY - 88, 34.0, this.chargeProgress);
        }

        // Elegant month label
        const labelAlpha = (m.isLit ? 235 : this.nearbyMonthIndex === i ? 220 : 125) / 255;
        ctx.fillStyle = m.isLit
          ? `rgba(246,214,158,${labelAlpha.toFixed(4)})`
          : `rgba(210,178,144,${labelAlpha.toFixed(4)})`;
        ctx.font = `500 15px ${this.serifFont}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(m.nombre, sx, groundY + 18);

        if (m.isLit) {
          const mark = m.hasPhoto ? '✦' : '♥';
          ctx.fillStyle = 'rgba(240,186,104,0.706)';
          ctx.font = `11px ${this.sansFont}`;
          ctx.fillText(mark, sx, groundY + 38);
        }
      }
    }

    _drawMirador(ctx, w, groundY) {
      const sx = this.worldToScreenX(this.miradorX, w);
      if (sx < -280 || sx > w + 280) return;

      const beacon = this.allLit ? 0.85 + 0.15 * Math.sin(this.time * 2.5) : 0.16;
      const mult = this.allLit ? 1.0 : 0.5;
      drawSimpleRadialGlow(ctx, sx, groundY - 72, 230 * mult, 180 * mult, [255, 192, 98], 105 * beacon, [255, 140, 52]);

      const warmOutline = `rgba(235,178,108,${((120 * beacon) / 255).toFixed(4)})`;

      // Bench legs
      ctx.fillStyle = 'rgb(46,27,20)';
      ctx.fillRect(sx - 34, groundY - 22, 5, 23);
      ctx.fillRect(sx + 29, groundY - 22, 5, 23);

      // Bench seat & backrest
      ctx.fillStyle = 'rgb(78,46,32)';
      ctx.strokeStyle = warmOutline;
      ctx.lineWidth = 1.2;

      drawRoundedRectPath(ctx, sx - 42, groundY - 25, 84, 7, 2, 2);
      ctx.fill();
      ctx.stroke();

      drawRoundedRectPath(ctx, sx - 40, groundY - 44, 80, 6, 2, 2);
      ctx.fill();
      ctx.stroke();

      drawRoundedRectPath(ctx, sx - 40, groundY - 35, 80, 5, 2, 2);
      ctx.fill();

      // Curved lantern archway post
      ctx.fillStyle = 'rgb(46,27,20)';
      ctx.fillRect(sx + 54, groundY - 122, 7, 123);
      ctx.strokeRect(sx + 54, groundY - 122, 7, 123);

      ctx.strokeStyle = 'rgb(118,82,48)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(sx + 57, groundY - 120);
      ctx.quadraticCurveTo(sx + 54, groundY - 144, sx + 30, groundY - 134);
      ctx.stroke();

      // Hanging lantern
      const lx = sx + 30;
      const ly = groundY - 122;
      if (this.allLit) {
        drawSimpleRadialGlow(ctx, lx, ly, 44 * beacon, 44 * beacon, [255, 218, 130], 190, [255, 160, 60]);
      }
      ctx.fillStyle = this.allLit ? 'rgb(255,212,128)' : 'rgba(180,145,110,0.157)';
      ctx.strokeStyle = 'rgb(140,96,52)';
      ctx.lineWidth = 1.5;
      drawRoundedRectPath(ctx, lx - 8, ly - 10, 16, 20, 4, 4);
      ctx.fill();
      ctx.stroke();

      // Label
      ctx.fillStyle = `rgba(248,216,162,${((this.allLit ? 235 : 105) / 255).toFixed(4)})`;
      ctx.font = `italic 500 15.5px ${this.serifFont}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(this.config.final.titulo_mirador, sx, groundY + 18);
    }

    _drawFutureHouse(ctx, w, groundY) {
      const sx = this.worldToScreenX(this.futureHouseX, w);
      if (sx < -320 || sx > w + 320) return;

      const flicker = 0.90 + 0.07 * Math.sin(this.time * 6.8) + 0.03 * Math.sin(this.time * 11.3);
      drawSoftRadialGlow(ctx, sx + 10, groundY - 76, 220 * flicker, 170 * flicker, [255, 184, 88], 96.0 * flicker);
      drawSoftRadialGlow(ctx, sx + 10, groundY + 6, 175 * flicker, 26, [255, 186, 92], 82.0 * flicker);

      const timberRim = 'rgba(228,174,108,0.568)';
      const hx = sx + 24.0;

      // Stone foundation
      ctx.fillStyle = 'rgb(56,40,33)';
      ctx.strokeStyle = timberRim;
      ctx.lineWidth = 1.3;
      drawRoundedRectPath(ctx, hx - 78, groundY - 12, 156, 14, 3, 3);
      ctx.fill();
      ctx.stroke();

      // Half-built walls
      ctx.fillStyle = 'rgb(74,42,32)';
      ctx.fillRect(hx - 70, groundY - 82, 92, 70);
      ctx.strokeRect(hx - 70, groundY - 82, 92, 70);
      ctx.fillRect(hx + 22, groundY - 56, 48, 44);
      ctx.strokeRect(hx + 22, groundY - 56, 48, 44);
      ctx.fillRect(hx + 22, groundY - 68, 30, 12);
      ctx.strokeRect(hx + 22, groundY - 68, 30, 12);
      ctx.fillRect(hx + 22, groundY - 78, 16, 10);
      ctx.strokeRect(hx + 22, groundY - 78, 16, 10);

      // Doorway
      ctx.fillStyle = 'rgb(28,16,12)';
      drawRoundedRectPath(ctx, hx - 54, groundY - 56, 26, 44, 3, 3);
      ctx.fill();
      ctx.stroke();

      // Warm glowing window
      drawSoftRadialGlow(ctx, hx - 4, groundY - 52, 38, 38, [255, 210, 118], 115 * flicker);
      ctx.fillStyle = 'rgba(255,208,118,0.804)';
      ctx.strokeStyle = 'rgb(118,76,44)';
      ctx.lineWidth = 2.2;
      drawRoundedRectPath(ctx, hx - 17, groundY - 64, 26, 24, 2, 2);
      ctx.fill();
      ctx.stroke();

      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(hx - 4, groundY - 64);
      ctx.lineTo(hx - 4, groundY - 40);
      ctx.moveTo(hx - 17, groundY - 52);
      ctx.lineTo(hx + 9, groundY - 52);
      ctx.stroke();

      // Structural timber posts
      ctx.fillStyle = 'rgb(118,76,44)';
      ctx.fillRect(hx - 72, groundY - 86, 6, 74);
      ctx.fillRect(hx + 66, groundY - 86, 6, 74);
      ctx.fillRect(hx + 18, groundY - 86, 5, 74);
      ctx.fillRect(hx - 74, groundY - 88, 148, 5);

      // Roof slopes & rafters
      const peakX = hx;
      const peakY = groundY - 144;
      const leftEaveX = hx - 84;
      const leftEaveY = groundY - 84;
      const rightEaveX = hx + 84;
      const rightEaveY = groundY - 84;

      ctx.fillStyle = 'rgb(54,33,22)';
      ctx.strokeStyle = timberRim;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(leftEaveX, leftEaveY);
      ctx.lineTo(hx - 14, groundY - 134);
      ctx.lineTo(hx - 14, groundY - 125);
      ctx.lineTo(hx - 76, groundY - 82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgb(118,76,44)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(leftEaveX, leftEaveY);
      ctx.lineTo(peakX, peakY);
      ctx.lineTo(rightEaveX, rightEaveY);
      ctx.stroke();

      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(hx, groundY - 140);
      ctx.lineTo(hx, groundY - 86);
      ctx.stroke();

      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(hx - 34, groundY - 118);
      ctx.lineTo(hx + 34, groundY - 118);
      ctx.moveTo(hx + 22, groundY - 86);
      ctx.lineTo(hx + 44, groundY - 112);
      ctx.moveTo(hx + 48, groundY - 86);
      ctx.lineTo(hx + 64, groundY - 98);
      ctx.stroke();
      ctx.restore();

      // Hanging work-lantern dangling gently from open roof beam
      const sway = Math.sin(this.time * 2.2) * 3.0;
      const lampX = hx + 40 + sway;
      const lampY = groundY - 88;
      ctx.strokeStyle = 'rgb(165,120,72)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(hx + 40, groundY - 114);
      ctx.lineTo(lampX, lampY - 7);
      ctx.stroke();

      drawSoftRadialGlow(ctx, lampX, lampY, 36 * flicker, 36 * flicker, [255, 218, 128], 175 * flicker);
      ctx.fillStyle = 'rgb(255,224,140)';
      ctx.strokeStyle = 'rgb(145,96,48)';
      ctx.lineWidth = 1.2;
      drawRoundedRectPath(ctx, lampX - 5, lampY - 7, 10, 14, 3, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgb(255,250,224)';
      ctx.beginPath();
      ctx.ellipse(lampX, lampY, 3, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Wooden ladder leaning against right side
      ctx.strokeStyle = 'rgb(132,86,48)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(hx + 66, groundY - 90);
      ctx.lineTo(hx + 86, groundY - 2);
      ctx.moveTo(hx + 76, groundY - 90);
      ctx.lineTo(hx + 96, groundY - 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgb(142,94,54)';
      ctx.lineWidth = 1.8;
      for (let r = 1; r <= 5; r++) {
        const t = r / 6.0;
        const lx1 = hx + 66 + 20 * t;
        const ly1 = groundY - 90 + 88 * t;
        ctx.beginPath();
        ctx.moveTo(lx1, ly1);
        ctx.lineTo(lx1 + 10, ly1);
        ctx.stroke();
      }

      // Stack of timber planks
      ctx.fillStyle = 'rgb(118,76,44)';
      drawRoundedRectPath(ctx, hx + 92, groundY - 7, 26, 4, 1, 1);
      ctx.fill();
      ctx.fillStyle = 'rgb(138,92,54)';
      drawRoundedRectPath(ctx, hx + 94, groundY - 11, 22, 4, 1, 1);
      ctx.fill();

      // Rustic signpost "Continuará..."
      const signX = sx - 116.0;
      ctx.fillStyle = 'rgb(54,33,22)';
      ctx.strokeStyle = timberRim;
      ctx.lineWidth = 1.3;
      ctx.fillRect(signX - 3, groundY - 82, 6, 82);
      ctx.strokeRect(signX - 3, groundY - 82, 6, 82);

      ctx.fillStyle = 'rgb(58,34,22)';
      ctx.strokeStyle = 'rgb(218,168,98)';
      ctx.lineWidth = 1.4;
      drawRoundedRectPath(ctx, signX - 66, groundY - 104, 132, 34, 5, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgb(252,228,180)';
      ctx.font = `italic 500 18px ${this.serifFont}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.config.final.futuro_cartel, signX, groundY - 87);

      ctx.fillStyle = 'rgba(232,198,152,0.765)';
      ctx.font = `500 13.5px ${this.serifFont}`;
      ctx.textBaseline = 'top';
      ctx.fillText('Nuestro próximo capítulo', hx, groundY + 18);
    }

    _drawCharacters(ctx, w, groundY) {
      if (this.finaleBlend > 0.45) {
        const bx = this.worldToScreenX(this.miradorX, w);
        this._drawSeatedCouple(ctx, bx, groundY);
        return;
      }

      const sx = this.worldToScreenX(this.playerX, w);
      const speedFactor = Math.min(1.0, Math.abs(this.playerVelX) / 140.0);
      const onGroundTochi = this.playerJumpY < 1.0 ? 1.0 : 0.0;
      const onGroundNico = this.partnerJumpY < 1.0 ? 1.0 : 0.0;
      const bobTochi =
        (Math.abs(Math.sin(this.walkCycle)) * 3.4 * speedFactor + Math.sin(this.time * 2.1) * 0.7) * onGroundTochi;
      const bobNico =
        (Math.abs(Math.sin(this.walkCycle + 0.55)) * 3.8 * speedFactor + Math.sin(this.time * 2.1 + 0.7) * 0.8) * onGroundNico;
      const stride = Math.sin(this.walkCycle) * 7.2 * speedFactor;

      const k = clamp(this.kissProgress, 0, 1);
      const tochiTiptoe = k * 3.4;

      const tochiFootY = groundY - bobTochi - this.playerJumpY - tochiTiptoe;
      const nicoFootY = groundY - bobNico - this.partnerJumpY;
      const tochiAir = Math.min(1.0, this.playerJumpY / 48.0);
      const nicoAir = Math.min(1.0, this.partnerJumpY / 48.0);

      const tochiX = sx + this.playerFacing * (11.5 - 4.9 * k);
      const nicoX = sx - this.playerFacing * (13.5 - 6.8 * k);
      const tochiFacing = k > 0.30 ? -this.playerFacing : this.playerFacing;

      const tochiScarf = [126, 184, 140]; // Pastel sage green
      const nicoScarf = [92, 148, 212];   // Luminous blue

      const lanternX = tochiX + this.playerFacing * (17.0 - 4.0 * k);
      const lanternY =
        tochiFootY - 26.5 + Math.sin(this.walkCycle) * 2.0 * speedFactor * onGroundTochi + tochiAir * 3.5 + k * 4.5;
      const flicker = 0.92 + 0.08 * Math.sin(this.time * 8.4);

      drawSoftRadialGlow(ctx, lanternX, lanternY, 165 * flicker, 140 * flicker, [255, 192, 96], 98.0);

      if (k > 0.05) {
        drawSoftRadialGlow(ctx, sx, groundY - 46.0, 68 * k, 68 * k, [252, 178, 148], 76.0 * k);
      }

      drawSoftRadialGlow(
        ctx,
        sx + this.playerFacing * 16.0,
        groundY + 5,
        118 * flicker,
        24,
        [255, 186, 88],
        84.0 * (1.0 - tochiAir * 0.28)
      );

      // Soft ground shadow
      const avgAir = (tochiAir + nicoAir) * 0.5;
      const shScale = Math.max(0.45, 1.0 - avgAir * 0.42);
      ctx.fillStyle = `rgba(8,4,3,${((90 * shScale) / 255).toFixed(4)})`;
      ctx.beginPath();
      ctx.ellipse(sx, groundY + 2, (29 - 5 * k) * shScale, 5 * shScale, 0, 0, Math.PI * 2);
      ctx.fill();

      // Nico (1.76m -> 1.04)
      this._drawSingleCharacter(
        ctx,
        nicoX,
        nicoFootY,
        1.04,
        -stride * 0.95 * (1.0 - k),
        this.playerFacing,
        nicoScarf,
        [28, 26, 36],
        speedFactor * (1.0 - k),
        nicoAir,
        this.playerFacing * 3.1 * k,
        2.8 * k
      );

      // Tochi (1.58m -> 0.934)
      this._drawSingleCharacter(
        ctx,
        tochiX,
        tochiFootY,
        0.934,
        stride * (1.0 - k),
        tochiFacing,
        tochiScarf,
        [42, 26, 30],
        speedFactor * (1.0 - k),
        tochiAir,
        -this.playerFacing * 2.2 * k,
        -1.0 * k
      );

      // Held hands / gentle embrace
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgb(216,170,126)';
      ctx.lineWidth = 2.7;
      ctx.beginPath();
      ctx.moveTo(nicoX + this.playerFacing * (5.0 - 1.0 * k), nicoFootY - 30.5 - 2.5 * k);
      ctx.lineTo(tochiX - this.playerFacing * (4.8 - 1.5 * k), tochiFootY - 27.5 - 3.5 * k);
      ctx.stroke();

      // Arm carrying hand lantern
      ctx.strokeStyle = 'rgb(54,36,34)';
      ctx.lineWidth = 2.9;
      ctx.beginPath();
      ctx.moveTo(tochiX + this.playerFacing * 3.8, tochiFootY - 34.0);
      ctx.lineTo(lanternX, lanternY - 7);
      ctx.stroke();
      ctx.restore();

      // Glowing mini hand lantern
      ctx.fillStyle = 'rgb(255,224,142)';
      ctx.strokeStyle = 'rgb(145,96,48)';
      ctx.lineWidth = 1.2;
      drawRoundedRectPath(ctx, lanternX - 4.5, lanternY - 6, 9, 12, 2.5, 2.5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgb(255,248,220)';
      ctx.beginPath();
      ctx.ellipse(lanternX, lanternY, 2.5, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    _drawSingleCharacter(ctx, x, footY, scale, stride, facing, scarfCol, coatCol, speedFactor, airLift, headLeanX, headLeanY) {
      ctx.save();
      ctx.lineCap = 'round';

      // Legs
      ctx.strokeStyle = 'rgb(28,18,20)';
      ctx.lineWidth = 3.4 * scale;
      const tuck = airLift * 5.2 * scale;
      const airSpread = airLift * 3.6 * scale * facing;
      ctx.beginPath();
      ctx.moveTo(x - 2 * scale, footY - 19 * scale);
      ctx.lineTo(x - stride * 0.8 * (1.0 - airLift * 0.6) - airSpread, footY - tuck);
      ctx.moveTo(x + 2 * scale, footY - 19 * scale);
      ctx.lineTo(x + stride * 0.8 * (1.0 - airLift * 0.6) + airSpread * 0.6, footY - tuck * 0.65);
      ctx.stroke();

      // Long coat silhouette with warm candle rim-light
      ctx.fillStyle = rgb(coatCol);
      ctx.strokeStyle = 'rgba(255,198,120,0.431)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x - 7.5 * scale, footY - 40 * scale);
      ctx.lineTo(x + 7.5 * scale, footY - 40 * scale);
      ctx.lineTo(x + 10.5 * scale, footY - 15 * scale);
      ctx.lineTo(x - 10.5 * scale, footY - 15 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Flowing scarf draping down their back
      const flutter = Math.sin(this.time * (3.5 + speedFactor * 4.5) + scale * 3.0) * (2.2 + speedFactor * 2.5);
      const tailBack = (6.5 + speedFactor * 5.0) * scale;
      ctx.strokeStyle = rgb(scarfCol);
      ctx.lineWidth = 3.6 * scale;
      ctx.beginPath();
      ctx.moveTo(x - facing * 3.5 * scale, footY - 39 * scale);
      ctx.quadraticCurveTo(
        x - facing * (tailBack * 0.7),
        footY - 31 * scale + flutter * 0.4,
        x - facing * tailBack,
        footY - 22 * scale + flutter
      );
      ctx.stroke();

      ctx.fillStyle = rgb(scarfCol);
      drawRoundedRectPath(ctx, x - 7.0 * scale, footY - 43 * scale, 14 * scale, 4.8 * scale, 2.4, 2.4);
      ctx.fill();

      // Head
      ctx.fillStyle = 'rgb(42,28,28)';
      ctx.strokeStyle = 'rgba(255,198,120,0.431)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(x + facing * 0.8 + headLeanX, footY - 50.5 * scale + headLeanY, 7.4 * scale, 7.8 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    _drawSeatedCouple(ctx, bx, groundY) {
      const breath = Math.sin(this.time * 1.8) * 0.7;
      const k = clamp(this.kissProgress, 0, 1);

      if (k > 0.05) {
        drawSoftRadialGlow(ctx, bx - 3, groundY - 52, 56 * k, 56 * k, [252, 178, 148], 72.0 * k);
      }

      const rim = 'rgba(255,206,128,0.51)';
      ctx.lineWidth = 1.1;

      // Nico on the left
      ctx.fillStyle = 'rgb(28,26,36)';
      ctx.strokeStyle = rim;
      drawRoundedRectPath(ctx, bx - 22 + k * 1.5, groundY - 49 + breath, 19, 27, 6, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgb(42,28,28)';
      ctx.beginPath();
      ctx.ellipse(bx - 12 + k * 4.2, groundY - 57.5 + breath + k * 2.2, 7.6, 7.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgb(92,148,212)';
      drawRoundedRectPath(ctx, bx - 20 + k * 1.5, groundY - 51 + breath, 16, 4.7, 2.2, 2.2);
      ctx.fill();

      // Tochi on the right
      ctx.fillStyle = 'rgb(42,26,30)';
      ctx.strokeStyle = rim;
      drawRoundedRectPath(ctx, bx + 0.5 - k * 1.5, groundY - 45.5 + breath, 17, 23.5, 5.8, 5.8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgb(42,28,28)';
      ctx.beginPath();
      ctx.ellipse(bx + 5.5 - k * 3.8, groundY - 53.0 + breath - k * 1.0, 7.0, 7.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgb(126,184,140)';
      drawRoundedRectPath(ctx, bx + 1.5 - k * 1.5, groundY - 47.2 + breath, 14.5, 4.2, 2, 2);
      ctx.fill();

      // Resting lantern beside bench
      const lx = bx - 52;
      const ly = groundY - 8;
      drawSimpleRadialGlow(ctx, lx, ly, 52, 42, [255, 200, 108], 120, [255, 140, 50]);
      ctx.fillStyle = 'rgb(255,220,138)';
      drawRoundedRectPath(ctx, lx - 4, ly - 6, 8, 11, 2, 2);
      ctx.fill();
    }

    _drawSparks(ctx, w, groundY) {
      for (let i = 0; i < this.sparks.length; i++) {
        const sp = this.sparks[i];
        const sx = this.worldToScreenX(sp.worldX, w);
        if (sx < -40 || sx > w + 40) continue;
        const sy = groundY + sp.y;
        const frac = Math.max(0.0, sp.life / sp.maxLife);

        if (sp.isHeart) {
          const a = (Math.sin(frac * Math.PI) * 200.0) / 255.0;
          ctx.fillStyle = `rgba(245,166,132,${a.toFixed(4)})`;
          ctx.font = `13px ${this.sansFont}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('♥', sx, sy);
        } else {
          const a = (frac * 225.0) / 255.0;
          ctx.fillStyle = `rgba(255,208,118,${a.toFixed(4)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, sp.size * 0.5 * frac, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    _drawAmbientParticles(ctx) {
      const season = this._getCurrentSeason();
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        const pulse = 0.55 + 0.45 * Math.sin(p.phase * 1.4);

        if (season === 'verano') {
          const a255 = p.alpha * pulse * 210.0;
          drawSimpleRadialGlow(ctx, p.x, p.y, p.size * 3.4, p.size * 3.4, [255, 218, 122], a255, [255, 170, 60]);
          ctx.fillStyle = `rgba(255,242,185,${(a255 / 255).toFixed(4)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.55, 0, Math.PI * 2);
          ctx.fill();
        } else if (season === 'otono') {
          const a = (p.alpha * 165.0) / 255.0;
          const col = i % 3 === 0 ? [214, 118, 56] : i % 3 === 1 ? [186, 78, 52] : [232, 164, 72];
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = rgba(col, a);
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * 1.3, p.size * 0.62, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (season === 'invierno') {
          const a = (p.alpha * 155.0) / 255.0;
          ctx.fillStyle = `rgba(248,232,214,${a.toFixed(4)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.65, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const a = (p.alpha * 175.0) / 255.0;
          const col = i % 2 === 0 ? [244, 184, 168] : [252, 218, 174];
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = rgba(col, a);
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * 1.1, p.size * 0.65, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    _drawSkyLanterns(ctx, w, h, groundY, minDepth, maxDepth) {
      const baseVis = Math.min(1.0, this.finaleBlend * 1.25);
      for (let i = 0; i < this.lanterns.length; i++) {
        const l = this.lanterns[i];
        if (l.depth < minDepth || l.depth >= maxDepth) continue;

        const sway = Math.sin(this.time * l.swayFreq + l.phase) * l.swayAmp * w;
        const lx = l.x * w + sway;
        const ly = l.y * h;
        if (ly < -80 || ly > groundY + 18) continue;

        const horizonFade = clamp((groundY + 12.0 - ly) / 85.0, 0, 1);
        const vis = baseVis * horizonFade;
        if (vis <= 0.01) continue;

        const lw = 16.0 * l.depth;
        const lh = 22.0 * l.depth;
        const flick = 0.90 + 0.10 * Math.sin(this.time * 5.2 + l.phase);

        drawSoftRadialGlow(ctx, lx, ly, lw * 3.4, lh * 2.8, [255, 184, 82], 78.0 * vis * l.depth * flick);

        const tilt = (Math.cos(this.time * l.swayFreq + l.phase) * 4.5 * Math.PI) / 180;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(tilt);

        const bodyGrad = ctx.createLinearGradient(0, -lh * 0.5, 0, lh * 0.5);
        bodyGrad.addColorStop(0, `rgba(232,132,54,${((235 * vis) / 255).toFixed(4)})`);
        bodyGrad.addColorStop(1, `rgba(255,224,138,${((250 * vis) / 255).toFixed(4)})`);
        ctx.fillStyle = bodyGrad;
        drawRoundedRectPath(ctx, -lw * 0.5, -lh * 0.5, lw, lh, lw * 0.28, lw * 0.22);
        ctx.fill();

        ctx.fillStyle = `rgba(255,246,206,${((240 * vis) / 255).toFixed(4)})`;
        ctx.beginPath();
        ctx.ellipse(0, lh * 0.25, lw * 0.24, lh * 0.18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawForegroundSilhouettes(ctx, w, h) {
      const fgStart = Math.floor((this.cameraX * 1.32 - w * 0.6) / 140.0) * 140.0;
      const fgEnd = this.cameraX * 1.32 + w * 0.6;
      ctx.strokeStyle = 'rgba(12,6,5,0.667)';
      ctx.lineWidth = 3.2;

      for (let wx = fgStart; wx <= fgEnd; wx += 140.0) {
        const sx = wx - this.cameraX * 1.32 + w * 0.5;
        const sway = Math.sin(this.time * 1.6 + wx * 0.02) * 8.0;
        ctx.beginPath();
        ctx.moveTo(sx, h + 4);
        ctx.lineTo(sx + sway - 8, h - 38);
        ctx.moveTo(sx + 10, h + 4);
        ctx.lineTo(sx + 10 + sway + 6, h - 28);
        ctx.stroke();
      }
    }

    _drawWarmVignette(ctx, w, h) {
      const cx = w * 0.5;
      const cy = h * 0.48;
      const rx = w * 0.72;
      const ry = h * 0.76;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      const grad = ctx.createRadialGradient(0, 0, rx * 0.55, 0, 0, rx);
      grad.addColorStop(0, 'rgba(10,5,4,0)');
      grad.addColorStop(1, 'rgba(10,5,4,0.568)');
      ctx.fillStyle = grad;
      ctx.fillRect(-w, -h * (rx / ry), w * 2, h * 2 * (rx / ry));
      ctx.restore();
    }

    _drawChargeArc(ctx, cx, cy, radius, progress) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,206,132,0.294)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();

      const clamped = clamp(progress, 0.01, 0.999);
      const startAng = -Math.PI * 0.5;
      const endAng = startAng + clamped * Math.PI * 2.0;

      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,190,92,0.431)';
      ctx.lineWidth = 7.0;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, startAng, endAng);
      ctx.stroke();

      ctx.strokeStyle = 'rgb(255,232,168)';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, startAng, endAng);
      ctx.stroke();
      ctx.restore();
    }
  }

  window.WorldRenderer = WorldRenderer;
})();
