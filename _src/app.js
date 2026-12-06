(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const rand = (min, max) => min + Math.random() * (max - min);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  const app = $("#app");
  const landing = $("#landing");
  const wishForm = $("#wishForm");
  const wishInput = $("#wishInput");
  const wishEntry = $("#wishEntry");
  const formError = $("#formError");
  const startBtn = $("#startBtn");
  const homeUnlockForm = $("#homeUnlockForm");
  const homeOtpInputs = $$("#homeOtp input");
  const homeUnlockBtn = $("#homeUnlockBtn");
  const homeUnlockError = $("#homeUnlockError");
  const homeLinkToggle = $("#homeLinkToggle");
  const homeLinkWrap = $("#homeLinkWrap");
  const homeShareLink = $("#homeShareLink");
  const homeLinkApply = $("#homeLinkApply");
  const celebration = $("#celebration");
  const gate = $("#gate");
  const gateCard = $("#gateCard");
  const codeForm = $("#codeForm");
  const otpInputs = $$("#otp input");
  const gateError = $("#gateError");
  const unlockBtn = $("#unlockBtn");
  const shareModal = $("#shareModal");
  const shareLoading = $("#shareLoading");
  const shareContent = $("#shareContent");
  const shareLink = $("#shareLink");
  const shareCode = $("#shareCode");
  const localWarning = $("#localWarning");
  const toast = $("#toast");
  const treeCanvas = $("#treeCanvas");
  const treeStage = $("#treeStage");
  const soundBtn = $("#soundBtn");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const state = {
    view: "landing",
    word: "",
    received: false,
    running: false,
    starting: false,
    unlocking: false,
    modalOpen: false,
    gateToken: null,
    gateBroken: false,
    share: null,
    homeToken: null,
    homeUnlocking: false,
    runId: 0,
    shareRun: 0,
    lastFocus: null,
    toastTimer: 0,
    audio: null,
  };

  const WISH_MAX = 16;
  const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

  /* ------------------------------------------------------------------
     Small utilities
  ------------------------------------------------------------------- */
  function normalizeWord(value) {
    const cleaned = String(value || "").replace(/\s+/g, " ").trim();
    return Array.from(cleaned).slice(0, WISH_MAX).join("");
  }

  function setView(view) {
    state.view = view;
    app.dataset.view = view;
    if (view === "gate") {
      gate.setAttribute("aria-hidden", "false");
      landing.setAttribute("aria-hidden", "true");
    } else if (view === "landing") {
      gate.setAttribute("aria-hidden", "true");
      landing.setAttribute("aria-hidden", "false");
    } else {
      gate.setAttribute("aria-hidden", "true");
      landing.setAttribute("aria-hidden", "true");
    }
    syncBodyLock();
  }

  function syncBodyLock() {
    document.body.classList.toggle("is-locked", state.modalOpen || state.view === "gate");
  }

  function showToast(message, duration = 2300) {
    window.clearTimeout(state.toastTimer);
    toast.textContent = message;
    toast.classList.add("is-on");
    state.toastTimer = window.setTimeout(() => {
      toast.classList.remove("is-on");
    }, duration);
  }

  function clearHash() {
    try {
      history.replaceState(null, "", location.href.split("#")[0]);
    } catch (error) {
      try {
        location.hash = "";
      } catch (hashError) {
        /* file:// can be strict; the page still works without clearing. */
      }
    }
    state.gateToken = null;
  }

  function getShareToken() {
    if (!location.hash) return null;
    try {
      const params = new URLSearchParams(location.hash.replace(/^#/, ""));
      return params.get("s");
    } catch (error) {
      return null;
    }
  }

  function isLocalPreview() {
    const host = location.hostname;
    return (
      location.protocol === "file:" ||
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "[::1]" ||
      host === "::1"
    );
  }

  /* ------------------------------------------------------------------
     The tree
  ------------------------------------------------------------------- */
  const TAU = Math.PI * 2;

  const TIERS = [
    { top: 140, bottom: 350, w: 116 },
    { top: 280, bottom: 500, w: 182 },
    { top: 420, bottom: 645, w: 244 },
    { top: 560, bottom: 785, w: 300 },
    { top: 700, bottom: 920, w: 344 },
  ];

  function seededRandom(seed) {
    let value = seed >>> 0;
    return () => {
      value += 0x6d2b79f5;
      let t = value;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const treeParticles = {
    particles: [],
    star: [],
    width: 720,
    height: 1000,
    form: 0,
    target: 0,
    from: 0,
    startTime: 0,
    duration: 2400,
    built: false,
    sprites: {},
    ctx: treeCanvas ? treeCanvas.getContext("2d") : null,

    build() {
      if (!this.ctx || this.built) return;
      this.built = true;

      const compact = window.matchMedia("(max-width: 700px)").matches;
      const factor = compact ? 0.7 : 0.92;
      const rng = seededRandom(0x5a17c0de);
      const palette = [
        ["#35dca8", 5.2],
        ["#a9ffe2", 2.2],
        ["#169e7c", 3.4],
        ["#ffcf72", 4.0],
        ["#ffecb2", 1.2],
        ["#ffb8ca", 0.35],
      ];
      const pickColor = () => {
        const total = palette.reduce((sum, entry) => sum + entry[1], 0);
        let roll = rng() * total;
        for (const entry of palette) {
          roll -= entry[1];
          if (roll <= 0) return entry[0];
        }
        return palette[0][0];
      };

      const make = (data) => ({
        kind: "body",
        angle: rng() * TAU,
        speed: 0.045 + rng() * 0.095,
        size: 0.55 + rng() * 1.35,
        alpha: 0.34 + rng() * 0.5,
        phase: rng() * TAU,
        bob: 0.6 + rng() * 2.2,
        tilt: 0.1 + rng() * 0.095,
        delay: rng() * 0.28,
        glow: rng() < 0.11,
        color: pickColor(),
        ...data,
      });

      TIERS.forEach((tier, tierIndex) => {
        const tierHeight = tier.bottom - tier.top;
        const bodyCount = Math.round(((tierIndex === TIERS.length - 1 ? 380 : 330) * factor));
        for (let i = 0; i < bodyCount; i += 1) {
          const level = Math.pow(rng(), 0.72);
          const y = tier.top + level * tierHeight;
          const envelope = tier.w * (0.13 + 0.87 * level);
          const roll = rng();
          let radius;
          if (roll < 0.58) {
            radius = envelope * (0.82 + rng() * 0.18);
          } else if (roll < 0.88) {
            radius = envelope * Math.sqrt(rng()) * 0.88;
          } else {
            radius = envelope * (0.2 + rng() * 0.42);
          }

          const shell = radius / Math.max(1, envelope) > 0.82;
          const sizeBoost = rng() < 0.06 ? 1.2 : 0;
          this.particles.push(
            make({
              y,
              radius,
              tier: tierIndex,
              size: (1.05 + rng() * 2.0 + sizeBoost) * (compact ? 1.18 : 1),
              alpha: (0.44 + rng() * 0.4 + (shell ? 0.15 : 0)) * (tierIndex === 4 ? 1.05 : 1),
              speed: (0.24 - tierIndex * 0.016) + rng() * 0.18,
              glow: rng() < (shell ? 0.28 : 0.14),
            })
          );
        }

        // Dense, bright skirts of particles at the bottom of each layer.
        const rimCount = Math.round(118 * factor);
        for (let i = 0; i < rimCount; i += 1) {
          this.particles.push(
            make({
              kind: "rim",
              y: tier.bottom - rng() * 6,
              radius: tier.w * (0.9 + rng() * 0.16),
              tier: tierIndex,
              size: (1.5 + rng() * 2.1) * (compact ? 1.16 : 1),
              alpha: 0.62 + rng() * 0.34,
              speed: (0.21 - tierIndex * 0.01) + rng() * 0.16,
              delay: rng() * 0.22,
              glow: rng() < 0.46,
              color: rng() < 0.64 ? "#ffd274" : (rng() < 0.5 ? "#8effd4" : pickColor()),
            })
          );
        }

        // A few slow sparks linger at the left and right branch tips.
        for (let i = 0; i < Math.round(28 * factor); i += 1) {
          const side = i % 2 === 0 ? 0 : Math.PI;
          this.particles.push(
            make({
              kind: "tip",
              y: tier.bottom - rng() * tierHeight * 0.28,
              radius: tier.w * (0.94 + rng() * 0.09),
              angle: side + (rng() - 0.5) * 0.34,
              tier: tierIndex,
              size: (1.2 + rng() * 1.9) * (compact ? 1.12 : 1),
              alpha: 0.72 + rng() * 0.26,
              speed: 0.12 + rng() * 0.08,
              bob: 0.8 + rng() * 1.7,
              glow: rng() < 0.25,
              color: rng() < 0.52 ? "#ffd67d" : pickColor(),
            })
          );
        }
      });

      // One continuous strand of bright particles spirals around the cone.
      const helixCount = Math.round(158 * factor);
      for (let i = 0; i < helixCount; i += 1) {
        const t = i / helixCount;
        this.particles.push(
          make({
            kind: "helix",
            y: 170 + 750 * t,
            radius: (0.075 + 0.925 * t) * 312,
            angle: t * TAU * 3.15 + 0.4,
            speed: 0.13 + rng() * 0.06,
            size: (1.45 + rng() * 2.0) * (compact ? 1.16 : 1),
            alpha: 0.8 + rng() * 0.2,
            bob: 0.4 + rng() * 1.4,
            tilt: 0.09 + rng() * 0.05,
            delay: 0.04 + t * 0.2,
            glow: rng() < 0.62,
            color: rng() < 0.72 ? "#ffd77d" : "#a8ffe2",
          })
        );
      }

      // A soft galaxy of particles pools around the base of the tree.
      const baseCount = Math.round(150 * factor);
      for (let i = 0; i < baseCount; i += 1) {
        const angle = rng() * TAU;
        this.particles.push(
          make({
            kind: "base",
            y: 916 + rng() * 44,
            radius: 60 + Math.pow(rng(), 0.72) * 276,
            angle,
            speed: 0.018 + rng() * 0.045,
            size: 0.9 + rng() * 1.7,
            alpha: 0.24 + rng() * 0.38,
            speed: 0.035 + rng() * 0.07,
            bob: 0.3 + rng() * 1.2,
            tilt: 0.06 + rng() * 0.06,
            delay: 0.1 + rng() * 0.2,
            glow: rng() < 0.14,
            color: rng() < 0.32 ? "#ffd274" : pickColor(),
          })
        );
      }

      // A quiet central stem, made of the same light.
      for (let i = 0; i < Math.round(60 * factor); i += 1) {
        this.particles.push(
          make({
            kind: "trunk",
            y: 846 + rng() * 114,
            radius: 4 + rng() * 17,
            speed: 0.02 + rng() * 0.03,
            size: 0.45 + rng() * 0.85,
            alpha: 0.2 + rng() * 0.3,
            bob: 0.3 + rng() * 0.8,
            tilt: 0.04,
            delay: rng() * 0.2,
            glow: false,
            color: rng() < 0.5 ? "#ffd47c" : "#75ecc4",
          })
        );
      }

      this.buildStar(rng, compact);
    },

    buildStar(rng, compact) {
      const centerX = 360;
      const centerY = 101;
      const outer = 53;
      const inner = 19.5;
      const points = [];
      for (let i = 0; i < 10; i += 1) {
        const angle = -Math.PI / 2 + (i * Math.PI) / 5;
        const radius = i % 2 === 0 ? outer : inner;
        points.push({
          x: Math.cos(angle) * radius,
          y: Math.sin(angle) * radius,
        });
      }

      const count = Math.round(162 * (compact ? 0.8 : 1));
      for (let i = 0; i < count; i += 1) {
        let x;
        let y;
        if (rng() < 0.78) {
          const edge = Math.floor(rng() * points.length);
          const start = points[edge];
          const end = points[(edge + 1) % points.length];
          const t = rng();
          x = start.x + (end.x - start.x) * t + (rng() - 0.5) * 3.2;
          y = start.y + (end.y - start.y) * t + (rng() - 0.5) * 3.2;
        } else {
          const angle = rng() * TAU;
          const radius = Math.sqrt(rng()) * 22;
          x = Math.cos(angle) * radius;
          y = Math.sin(angle) * radius;
        }
        this.star.push({
          x,
          y,
          size: 1.0 + rng() * 2.0,
          alpha: 0.68 + rng() * 0.3,
          phase: rng() * TAU,
          glow: rng() < 0.36,
          color: rng() < 0.72 ? "#ffdf92" : "#fff4cc",
        });
      }

      this.starCenter = { x: centerX, y: centerY };
    },

    reveal() {
      this.target = 1;
      this.from = this.form;
      this.duration = reduceMotion ? 800 : 2400;
      this.startTime = performance.now();
    },

    hide() {
      this.target = 0;
      this.from = this.form;
      this.duration = reduceMotion ? 180 : 650;
      this.startTime = performance.now();
    },

    reset() {
      this.form = 0;
      this.target = 0;
      this.from = 0;
      this.startTime = 0;
    },

    updateForm(now) {
      if (!this.startTime) return;
      const progress = clamp((now - this.startTime) / this.duration, 0, 1);
      const eased = progress * progress * (3 - 2 * progress);
      this.form = this.from + (this.target - this.from) * eased;
      if (progress >= 1) {
        this.form = this.target;
        this.startTime = 0;
      }
    },

    resize() {
      if (!this.ctx || !treeCanvas) return;
      const width = treeCanvas.clientWidth;
      const height = treeCanvas.clientHeight;
      if (!width || !height) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 1.6);
      treeCanvas.width = Math.round(width * ratio);
      treeCanvas.height = Math.round(height * ratio);
      this.ctx.setTransform(
        treeCanvas.width / this.width,
        0,
        0,
        treeCanvas.height / this.height,
        0,
        0
      );
    },

    draw(now, dt, time) {
      if (!this.ctx) return;
      this.updateForm(now);
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.width, this.height);
      if (this.form < 0.003) return;

      const form = this.form;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      // Diffuse light is allowed to bloom; the silhouette itself is particles only.
      ctx.save();
      ctx.translate(360, 555);
      ctx.scale(1, 1.32);
      const halo = ctx.createRadialGradient(0, 0, 20, 0, 0, 330);
      halo.addColorStop(0, `rgba(120,255,214,${0.16 * form})`);
      halo.addColorStop(0.44, `rgba(48,201,156,${0.085 * form})`);
      halo.addColorStop(0.76, `rgba(21,108,85,${0.018 * form})`);
      halo.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 330, 0, TAU);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(360, 928);
      ctx.scale(1, 0.22);
      const baseGlow = ctx.createRadialGradient(0, 0, 0, 0, 0, 330);
      baseGlow.addColorStop(0, `rgba(132,255,220,${0.13 * form})`);
      baseGlow.addColorStop(0.55, `rgba(255,218,142,${0.04 * form})`);
      baseGlow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = baseGlow;
      ctx.beginPath();
      ctx.arc(0, 0, 330, 0, TAU);
      ctx.fill();
      ctx.restore();

      const drawOne = (particle, local) => {
        const ease = local * local * (3 - 2 * local);
        if (ease <= 0.002) return;
        const angle =
          particle.angle +
          particle.speed * time +
          (1 - ease) * 2.8;
        const radius =
          particle.radius * (0.14 + 0.86 * ease) +
          (1 - ease) * (45 + particle.size * 34);
        const depth = Math.sin(angle);
        const frontness = (depth + 1) / 2;
        const x = 360 + Math.cos(angle) * radius;
        const y =
          particle.y +
          Math.sin(time * 0.48 + particle.phase) * particle.bob +
          depth * radius * particle.tilt;
        const alpha =
          particle.alpha *
          ease *
          (0.4 + 0.6 * frontness) *
          (particle.kind === "base" ? 0.9 : 1);
        const size = particle.size * (0.72 + 0.45 * frontness);

        if (
          (particle.kind === "rim" || particle.kind === "helix") &&
          ease > 0.72
        ) {
          const trailAngle = angle - (particle.speed > 0 ? 0.28 : -0.28);
          const trailRadius = radius;
          const trailX = 360 + Math.cos(trailAngle) * trailRadius;
          const trailY =
            particle.y +
            Math.sin(time * 0.48 + particle.phase) * particle.bob +
            Math.sin(trailAngle) * trailRadius * particle.tilt;
          ctx.globalAlpha = alpha * 0.26;
          ctx.strokeStyle = particle.color;
          ctx.lineWidth = Math.max(0.45, size * 0.48);
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(trailX, trailY);
          ctx.lineTo(x, y);
          ctx.stroke();
        }

        if (particle.glow || size > 2.15) {
          drawSprite(
            ctx,
            particle.color,
            x,
            y,
            Math.max(8, size * 7.5),
            Math.min(1, alpha * 0.5)
          );
        }
        ctx.globalAlpha = alpha;
        ctx.fillStyle = particle.color;
        if (size < 1.7) {
          const dot = Math.max(0.55, size * 0.82);
          ctx.fillRect(x - dot * 0.5, y - dot * 0.5, dot, dot);
        } else {
          ctx.beginPath();
          ctx.arc(x, y, Math.max(0.4, size * 0.55), 0, TAU);
          ctx.fill();
        }
      };

      for (const particle of this.particles) {
        const local = clamp(
          (form - particle.delay) / Math.max(0.001, 1 - particle.delay),
          0,
          1
        );
        drawOne(particle, local);
      }

      // The topper is a loose cluster of star-shaped light, not a solid icon.
      const starAlpha = clamp((form - 0.18) / 0.68, 0, 1);
      if (starAlpha > 0) {
        const center = this.starCenter;
        const pulse = 1 + Math.sin(time * 1.25) * 0.028;
        const rotation = Math.sin(time * 0.34) * 0.045;
        ctx.globalAlpha = 1;
        const starGlow = ctx.createRadialGradient(
          center.x,
          center.y,
          0,
          center.x,
          center.y,
          88
        );
        starGlow.addColorStop(0, `rgba(255,244,194,${0.42 * starAlpha})`);
        starGlow.addColorStop(0.4, `rgba(255,211,112,${0.19 * starAlpha})`);
        starGlow.addColorStop(1, "rgba(255,211,112,0)");
        ctx.fillStyle = starGlow;
        ctx.beginPath();
        ctx.arc(center.x, center.y, 88, 0, TAU);
        ctx.fill();

        ctx.save();
        ctx.translate(center.x, center.y);
        ctx.rotate(rotation);
        ctx.scale(pulse, pulse);
        for (const particle of this.star) {
          const twinkle =
            0.7 + 0.3 * Math.sin(time * 1.5 + particle.phase);
          const alpha = particle.alpha * starAlpha * twinkle;
          if (particle.glow) {
            drawSprite(
              ctx,
              particle.color,
              particle.x,
              particle.y,
              Math.max(6, particle.size * 7),
              Math.min(1, alpha * 0.55)
            );
          }
          ctx.globalAlpha = alpha;
          ctx.fillStyle = particle.color;
          ctx.beginPath();
          ctx.arc(particle.x, particle.y, particle.size * 0.58, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.restore();
    },
  };


  function dragonSVG() {
    return `<div class="nailong-sprite" role="img" aria-label="奶龙"></div>`;
  }

  const DRAGON_TIER_COUNTS = [4, 5, 6, 6, 7];
  const DRAGON_WIDTHS = [
    [5.6, 7.6],
    [6.6, 9.0],
    [7.8, 10.4],
    [8.8, 11.6],
    [9.8, 13.0],
  ];
  const DRAGONS = [];
  const dragonOrbiters = [];

  (() => {
    let index = 0;
    DRAGON_TIER_COUNTS.forEach((count, tierIndex) => {
      const tier = TIERS[tierIndex];
      for (let i = 0; i < count; i += 1) {
        const [minWidth, maxWidth] = DRAGON_WIDTHS[tierIndex];
        DRAGONS.push({
          tier: tierIndex,
          angle0: ((i + 0.42) / count) * TAU + tierIndex * 0.43 + rand(-0.07, 0.07),
          width: rand(minWidth, maxWidth),
          orbitR: tier.w * (0.8 + rand(0, 0.09)),
          baseY: tier.bottom - 10 - rand(0, (tier.bottom - tier.top) * 0.3),
          speed: (0.265 - tierIndex * 0.011) + rand(0, 0.05),
          rot: rand(-8, 8),
          dur: rand(6.2, 9.2),
          delay: -rand(0, 4.2),
          phase: rand(0, TAU),
          back: false,
        });
        index += 1;
      }
    });
  })();

  function mountDragons() {
    const field = $("#dragonField");
    if (!field) return;
    field.innerHTML = "";
    dragonOrbiters.length = 0;

    DRAGONS.forEach((dragon, index) => {
      const el = document.createElement("div");
      el.className = "dragon";
      el.style.setProperty("--w", `${dragon.width.toFixed(2)}%`);
      el.style.setProperty("--dur", `${dragon.dur.toFixed(2)}s`);
      el.style.setProperty("--delay", `${dragon.delay.toFixed(2)}s`);
      el.dataset.index = String(index);
      el.dataset.tier = String(dragon.tier);
      el.innerHTML = `<div class="dragon-bob"><div class="dragon-sway">${dragonSVG()}</div></div>`;
      el.addEventListener("click", (event) => {
        const rect = el.getBoundingClientRect();
        fxBurst(
          event.clientX || rect.left + rect.width / 2,
          event.clientY || rect.top + rect.height / 2,
          reduceMotion ? 12 : 26,
          0.65
        );
        el.classList.remove("is-boop");
        void el.offsetWidth;
        el.classList.add("is-boop");
        window.setTimeout(() => el.classList.remove("is-boop"), 700);
        if (state.audio && state.audio.on) state.audio.chime(pick([783.99, 880, 987.77]), 0.45);
      });
      field.appendChild(el);
      dragonOrbiters.push({ el, dragon, lastBack: null });
    });

    updateDragonOrbits(0);
  }

  function updateDragonOrbits(time) {
    if (!dragonOrbiters.length) return;
    for (const entry of dragonOrbiters) {
      const dragon = entry.dragon;
      const el = entry.el;
      const angle = dragon.angle0 + dragon.speed * time;
      const depth = Math.sin(angle);
      const frontness = (depth + 1) * 0.5;
      const x = 360 + Math.cos(angle) * dragon.orbitR;
      const y =
        dragon.baseY +
        depth * dragon.orbitR * 0.095 +
        Math.sin(time * 0.55 + dragon.phase) * 1.5;
      const scale = 0.8 + frontness * 0.2;
      const tilt = dragon.rot + Math.cos(angle) * 4.2;

      el.style.left = `${((x / 720) * 100).toFixed(3)}%`;
      el.style.top = `${((y / 1000) * 100).toFixed(3)}%`;
      el.style.transform = `translate(-50%, -50%) rotate(${tilt.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
      el.style.opacity = "1";
      // Every Nailong stays above the particle tree so the same official face
      // and body stay visible as it circles around.
      el.style.zIndex = String(2 + Math.round(frontness * 2));
      if (entry.lastBack) {
        el.classList.remove("is-back");
        entry.lastBack = false;
      }
    }
  }


  function mountLandingDragons() {
    const first = $("#landingDragon");
    const second = $("#landingDragon2");
    if (first) first.innerHTML = dragonSVG();
    if (second) second.innerHTML = dragonSVG();
  }

  /* ------------------------------------------------------------------
     Celebration
  ------------------------------------------------------------------- */
  function prepareCelebration(word) {
    celebration.innerHTML = "";
    const xixiField = document.createElement("div");
    xixiField.className = "xixi-field";
    xixiField.setAttribute("aria-hidden", "true");

    const spots = [
      [7, 13, 1.08], [22, 9, 0.72], [39, 14, 0.88], [58, 8, 0.82], [78, 12, 1.0], [93, 19, 0.68],
      [4, 34, 0.82], [17, 45, 0.64], [84, 37, 0.72], [96, 47, 0.88],
      [8, 63, 0.72], [22, 71, 0.94], [79, 67, 0.82], [90, 61, 0.66],
      [5, 84, 0.86], [23, 92, 0.66], [42, 88, 0.74], [61, 91, 0.86], [78, 87, 0.66], [95, 89, 0.78],
      [32, 28, 0.52], [68, 32, 0.54], [50, 73, 0.56], [36, 60, 0.48], [64, 56, 0.46],
    ];
    const palette = ["#ffd98c", "#bfffe7", "#fff6dc", "#ffb7c8", "#a8f8dd"];
    const base = Math.max(0.72, Math.min(window.innerWidth, 1500) / 1500);

    spots.forEach((spot, index) => {
      const span = document.createElement("span");
      span.className = `xixi${index % 5 === 0 ? " outline" : ""}`;
      const x = spot[0] + rand(-1.8, 1.8);
      const y = spot[1] + rand(-1.5, 1.5);
      const fs = (28 + rand(0, 54) * spot[2]) * base;
      span.style.setProperty("--x", `${x}%`);
      span.style.setProperty("--y", `${y}%`);
      span.style.setProperty("--r", `${rand(-9, 9).toFixed(1)}deg`);
      span.style.setProperty("--fs", `${fs.toFixed(1)}px`);
      span.style.setProperty("--c", palette[index % palette.length]);
      span.style.setProperty("--o", (0.52 + rand(0, 0.42)).toFixed(2));
      span.style.setProperty("--delay", `${rand(0, 0.5).toFixed(2)}s`);
      span.textContent = "嘻嘻嘻";
      xixiField.appendChild(span);
    });

    const core = document.createElement("div");
    core.className = "celebration-core";

    const kicker = document.createElement("p");
    kicker.className = "celebration-kicker";
    kicker.textContent = "MERRY CHRISTMAS";

    const title = document.createElement("h2");
    title.className = "merry-title";
    title.textContent = "圣诞快乐";

    const wish = document.createElement("p");
    wish.className = "celebration-wish";
    wish.append("「");
    const wishWord = document.createElement("span");
    wishWord.id = "celebrationWord";
    wishWord.textContent = word;
    wish.append(wishWord, "」");

    const stars = document.createElement("div");
    stars.className = "celebration-stars";
    stars.setAttribute("aria-hidden", "true");
    stars.innerHTML = "<span>✦</span><span>✦</span><span>✦</span>";

    core.append(kicker, title, wish, stars);

    const flash = document.createElement("div");
    flash.className = "celebration-flash";
    flash.setAttribute("aria-hidden", "true");

    celebration.append(xixiField, core, flash);
  }

  async function startExperience({ received = false } = {}) {
    const run = ++state.runId;
    state.received = received;
    state.starting = true;
    closeShareModal(true);
    clearFormError();
    updateWordUI();
    app.classList.remove("tree-ready");

    prepareCelebration(state.word);
    setView("experience");
    treeParticles.resize();
    treeParticles.reset();
    document.body.classList.add("is-celebrating");
    app.classList.add("is-celebrating");
    celebration.setAttribute("aria-hidden", "false");
    // Force a style flush so the freshly created celebration starts from frame zero.
    void celebration.offsetWidth;
    celebration.classList.add("is-on");

    if (!reduceMotion) {
      window.setTimeout(() => {
        if (run === state.runId) {
          fxBurst(window.innerWidth * 0.5, window.innerHeight * 0.46, 34, 1.1);
        }
      }, 260);
    }

    // The tree is not sitting there waiting: it assembles from orbiting light
    // just as the full-screen greeting dissolves.
    window.setTimeout(() => {
      if (run === state.runId) treeParticles.reveal();
    }, reduceMotion ? 500 : 2920);

    await wait(reduceMotion ? 1750 : 2920);
    if (run !== state.runId) return;

    celebration.classList.add("is-leaving");
    await wait(reduceMotion ? 120 : 640);
    if (run !== state.runId) return;

    celebration.classList.remove("is-on", "is-leaving");
    celebration.setAttribute("aria-hidden", "true");
    document.body.classList.remove("is-celebrating");
    app.classList.remove("is-celebrating");

    if (!reduceMotion) {
      await wait(900);
      if (run !== state.runId) return;
    }

    app.classList.add("tree-ready");
    state.starting = false;
  }

  function returnToLanding({ clear = true } = {}) {
    state.runId += 1;
    state.starting = false;
    state.received = false;
    state.share = null;
    app.classList.remove("tree-ready", "is-celebrating");
    app.classList.remove("is-received");
    document.body.classList.remove("is-celebrating");
    celebration.classList.remove("is-on", "is-leaving");
    celebration.setAttribute("aria-hidden", "true");
    closeShareModal(true);
    clearFormError();
    if (clear) {
      clearHash();
      state.gateToken = null;
    }
    updateWordUI();
    setView("landing");
    treeParticles.hide();
    wishInput.value = state.word;
    window.setTimeout(() => {
      if (window.matchMedia("(pointer: fine)").matches) {
        wishInput.focus({ preventScroll: true });
        wishInput.select();
      }
    }, 650);
  }

  function escapeXml(value) {
    return String(value).replace(/[<>&"']/g, (character) => {
      const entities = {
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        '"': "&quot;",
        "'": "&apos;",
      };
      return entities[character] || character;
    });
  }

  function wishOrnamentSVG(character) {
    return `<svg viewBox="0 0 100 172" aria-hidden="true">
      <circle cx="50" cy="112" r="53" fill="rgba(255,215,130,.055)"/>
      <line x1="50" y1="0" x2="50" y2="59" stroke="rgba(255,218,145,.55)" stroke-width="1"/>
      <circle cx="50" cy="7" r="2.4" fill="#ffe6a4" opacity=".9"/>
      <rect x="43" y="56" width="14" height="7" rx="3" fill="#f7c970" opacity=".92"/>
      <circle cx="50" cy="112" r="47" fill="rgba(5,44,31,.9)" stroke="#ffd98c" stroke-width="1.5"/>
      <circle cx="50" cy="112" r="41" fill="none" stroke="rgba(255,243,203,.18)" stroke-width=".9"/>
      <circle cx="50" cy="112" r="38" fill="rgba(68,177,133,.15)"/>
      <path d="M24 98 Q30 72 57 69" fill="none" stroke="rgba(255,255,255,.24)" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M27 139 Q40 152 62 147" fill="none" stroke="rgba(255,221,147,.13)" stroke-width="1.1" stroke-linecap="round"/>
      <text class="wish-char" x="50" y="114" text-anchor="middle" dominant-baseline="middle" font-size="44" font-weight="700">${escapeXml(character)}</text>
    </svg>`;
  }

  function layoutWishRibbon(word) {
    const field = $("#wishBaubles");
    const ribbon = $("#treeWishRibbon");
    if (!field || !ribbon) return;
    field.innerHTML = "";
    const characters = Array.from(word || "");
    if (!characters.length) {
      ribbon.classList.add("is-empty");
      return;
    }
    ribbon.classList.remove("is-empty");

    const count = characters.length;
    let basePercent;
    if (count === 1) basePercent = 13.0;
    else if (count <= 2) basePercent = 11.5;
    else if (count <= 4) basePercent = 9.0;
    else if (count <= 6) basePercent = 7.5;
    else if (count <= 9) basePercent = 6.2;
    else if (count <= 12) basePercent = 5.4;
    else basePercent = 4.7;

    const spacing = count > 1 ? Math.min(128, 460 / (count - 1)) : 0;
    const sizeUnits = Math.min((basePercent / 100) * 720, spacing > 0 ? spacing * 0.9 : 999);
    const sizePercent = (sizeUnits / 720) * 100;
    const startX = 360 - (spacing * (count - 1)) / 2;

    characters.forEach((character, index) => {
      if (!character.trim()) return;
      const x = startX + index * spacing;
      const t = clamp((x - 130) / 460, 0, 1);
      const y =
        506 * (1 - t) * (1 - t) +
        2 * (1 - t) * t * 456 +
        506 * t * t;

      const ornament = document.createElement("div");
      ornament.className = "wish-ornament";
      ornament.style.left = `${((x / 720) * 100).toFixed(3)}%`;
      ornament.style.top = `${((y / 1000) * 100).toFixed(3)}%`;
      ornament.style.setProperty("--s", `${sizePercent.toFixed(2)}%`);
      ornament.style.setProperty("--dur", `${(5.8 + Math.random() * 2.4).toFixed(2)}s`);
      ornament.style.setProperty("--delay", `${(-Math.random() * 4).toFixed(2)}s`);
      ornament.innerHTML = `<div class="swing">${wishOrnamentSVG(character)}</div>`;
      field.appendChild(ornament);
    });
  }

  function updateWordUI() {
    ["#wishWord", "#shareWord", "#celebrationWord"].forEach((selector) => {
      const el = $(selector);
      if (el) el.textContent = state.word;
    });
    layoutWishRibbon(state.word);
    app.classList.toggle("is-received", state.received);
    const restartLabel = $("#restartLabel");
    if (restartLabel) restartLabel.textContent = state.received ? "我也要许愿" : "重新再来";
    document.title = state.received
      ? "朋友为你留了一棵圣诞树 · 奶龙圣诞许愿树"
      : "奶龙圣诞许愿树 · 把心愿点亮";
  }

  /* ------------------------------------------------------------------
     Form & gate interactions
  ------------------------------------------------------------------- */
  function setFormError(message) {
    formError.textContent = message;
    formError.classList.add("is-visible");
    wishEntry.classList.remove("is-error");
    void wishEntry.offsetWidth;
    wishEntry.classList.add("is-error");
    window.setTimeout(() => wishEntry.classList.remove("is-error"), 600);
  }

  function clearFormError() {
    formError.classList.remove("is-visible");
    formError.textContent = "";
    wishEntry.classList.remove("is-error");
  }

  async function handleStart(event) {
    event.preventDefault();
    if (state.starting) return;
    const word = normalizeWord(wishInput.value);
    if (!word) {
      setFormError("先写下一个词，再点亮圣诞树");
      wishInput.focus({ preventScroll: true });
      return;
    }
    state.word = word;
    state.received = false;
    state.share = null;
    state.gateToken = null;
    state.homeToken = null;
    clearHash();
    wishInput.value = word;
    startBtn.disabled = true;
    await startExperience({ received: false });
    startBtn.disabled = false;
  }

  function readOtp() {
    return otpInputs.map((input) => input.value.trim().toUpperCase()).join("");
  }

  function clearOtp() {
    otpInputs.forEach((input) => {
      input.value = "";
      input.classList.remove("is-filled");
    });
    otpInputs[0]?.focus({ preventScroll: true });
  }

  function setGateError(message) {
    gateError.textContent = message;
    gateError.classList.toggle("is-visible", Boolean(message));
  }

  function shakeGate() {
    gateCard.classList.remove("is-shaking");
    void gateCard.offsetWidth;
    gateCard.classList.add("is-shaking");
    window.setTimeout(() => gateCard.classList.remove("is-shaking"), 600);
  }

  function setUnlocking(loading) {
    state.unlocking = loading;
    unlockBtn.disabled = loading;
    unlockBtn.classList.toggle("is-loading", loading);
    otpInputs.forEach((input) => {
      input.disabled = loading;
    });
  }

  async function handleUnlock(event) {
    event.preventDefault();
    if (state.unlocking) return;
    if (state.gateBroken) {
      setGateError("这份心愿链接不完整，请让朋友重新分享一次");
      shakeGate();
      return;
    }
    const code = readOtp();
    if (code.length !== 6) {
      setGateError("请把 6 位提取码填完整");
      shakeGate();
      const empty = otpInputs.find((input) => !input.value);
      empty?.focus({ preventScroll: true });
      return;
    }

    setUnlocking(true);
    setGateError("");
    const started = performance.now();
    try {
      const payload = await decryptToken(state.gateToken, code);
      const word = normalizeWord(payload?.w);
      if (!word) throw new Error("empty wish");
      const elapsed = performance.now() - started;
      if (elapsed < 420) await wait(420 - elapsed);
      state.received = true;
      state.word = word;
      state.share = null;
      setUnlocking(false);
      gate.setAttribute("aria-hidden", "true");
      if (state.audio && state.audio.on) state.audio.chime(880, 0.8);
      startExperience({ received: true });
    } catch (error) {
      setUnlocking(false);
      setGateError("提取码不对，再试一次吧");
      shakeGate();
      if (navigator.vibrate) navigator.vibrate(55);
      clearOtp();
    }
  }

  otpInputs.forEach((input, index) => {
    input.addEventListener("input", () => {
      const cleaned = input.value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
      input.value = cleaned.slice(-1);
      input.classList.toggle("is-filled", Boolean(input.value));
      if (gateError.classList.contains("is-visible")) setGateError("");

      if (input.value && index < otpInputs.length - 1) {
        otpInputs[index + 1].focus({ preventScroll: true });
      }
      if (readOtp().length === 6) {
        window.setTimeout(() => {
          if (!state.unlocking) codeForm.requestSubmit();
        }, 180);
      }
    });

    input.addEventListener("keydown", (event) => {
      if (event.key === "Backspace" && !input.value && index > 0) {
        event.preventDefault();
        otpInputs[index - 1].focus({ preventScroll: true });
        otpInputs[index - 1].value = "";
        otpInputs[index - 1].classList.remove("is-filled");
        if (gateError.classList.contains("is-visible")) setGateError("");
      } else if (event.key === "ArrowLeft" && index > 0) {
        event.preventDefault();
        otpInputs[index - 1].focus({ preventScroll: true });
      } else if (event.key === "ArrowRight" && index < otpInputs.length - 1) {
        event.preventDefault();
        otpInputs[index + 1].focus({ preventScroll: true });
      } else if (event.key === "Enter") {
        event.preventDefault();
        codeForm.requestSubmit();
      }
    });

    input.addEventListener("paste", (event) => {
      event.preventDefault();
      const text = (event.clipboardData || window.clipboardData)
        .getData("text")
        .replace(/[^a-zA-Z0-9]/g, "")
        .toUpperCase()
        .slice(0, 6);
      if (!text) return;
      Array.from(text).forEach((character, offset) => {
        const target = otpInputs[index + offset];
        if (target) {
          target.value = character;
          target.classList.add("is-filled");
        }
      });
      const next = otpInputs[Math.min(index + text.length, otpInputs.length - 1)];
      next?.focus({ preventScroll: true });
      if (readOtp().length === 6) {
        window.setTimeout(() => {
          if (!state.unlocking) codeForm.requestSubmit();
        }, 180);
      }
    });
  });

  function extractTokenFromShareValue(value) {
    const text = String(value || "").trim();
    if (!text) return null;
    try {
      const url = new URL(text, location.href);
      if (url.hash) {
        const params = new URLSearchParams(url.hash.replace(/^#/, ""));
        const token = params.get("s");
        if (token && (token.startsWith("a.") || token.startsWith("x."))) return token;
      }
    } catch (error) {
      /* Try the raw token below. */
    }
    if (/^[ax]\.[A-Za-z0-9_-]+$/.test(text)) return text;
    return null;
  }

  function readHomeCode() {
    return homeOtpInputs.map((input) => input.value.trim().toUpperCase()).join("");
  }

  function clearHomeCode() {
    homeOtpInputs.forEach((input) => {
      input.value = "";
      input.classList.remove("is-filled");
    });
    homeOtpInputs[0]?.focus({ preventScroll: true });
  }

  function setHomeCodeError(message, shake = false) {
    homeUnlockError.textContent = message;
    homeUnlockError.classList.toggle("is-visible", Boolean(message));
    if (message && shake) {
      homeUnlockForm.classList.remove("is-shaking");
      void homeUnlockForm.offsetWidth;
      homeUnlockForm.classList.add("is-shaking");
      window.setTimeout(() => homeUnlockForm.classList.remove("is-shaking"), 560);
    }
  }

  function setHomeUnloading(loading) {
    state.homeUnlocking = loading;
    homeUnlockBtn.disabled = loading;
    homeUnlockBtn.classList.toggle("is-loading", loading);
    homeOtpInputs.forEach((input) => {
      input.disabled = loading;
    });
  }

  function applyHomeShareLink() {
    const token = extractTokenFromShareValue(homeShareLink.value);
    if (!token) {
      setHomeCodeError("没有找到心愿链接，请粘贴朋友发来的完整链接", true);
      homeLinkWrap.hidden = false;
      homeShareLink.focus({ preventScroll: true });
      return null;
    }
    state.homeToken = token;
    homeShareLink.value = "";
    homeLinkWrap.hidden = true;
    homeLinkToggle.textContent = "心愿链接已识别 ✓";
    setHomeCodeError("");
    return token;
  }

  async function handleHomeUnlock(event) {
    event.preventDefault();
    if (state.homeUnlocking) return;

    const code = readHomeCode();
    if (code.length !== 6) {
      setHomeCodeError("请输入完整的 6 位提取码", true);
      const empty = homeOtpInputs.find((input) => !input.value);
      empty?.focus({ preventScroll: true });
      return;
    }

    let token = state.homeToken || state.gateToken;
    if (!token && homeShareLink.value.trim()) {
      token = applyHomeShareLink();
    }
    if (!token) {
      setHomeCodeError("请先粘贴朋友发来的心愿链接，再输入提取码", true);
      homeLinkWrap.hidden = false;
      homeShareLink.focus({ preventScroll: true });
      return;
    }

    setHomeUnloading(true);
    setHomeCodeError("");
    try {
      const payload = await decryptToken(token, code);
      const word = normalizeWord(payload?.w);
      if (!word) throw new Error("empty wish");
      state.received = true;
      state.word = word;
      state.share = null;
      state.gateToken = token;
      setHomeUnloading(false);
      if (state.audio && state.audio.on) state.audio.chime(880, 0.8);
      startExperience({ received: true });
    } catch (error) {
      setHomeUnloading(false);
      setHomeCodeError("提取码不对，或链接不完整", true);
      clearHomeCode();
      if (navigator.vibrate) navigator.vibrate(55);
    }
  }

  homeOtpInputs.forEach((input, index) => {
    input.addEventListener("input", () => {
      const cleaned = input.value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
      input.value = cleaned.slice(-1);
      input.classList.toggle("is-filled", Boolean(input.value));
      if (homeUnlockError.classList.contains("is-visible")) setHomeCodeError("");

      if (input.value && index < homeOtpInputs.length - 1) {
        homeOtpInputs[index + 1].focus({ preventScroll: true });
      }
      if (
        readHomeCode().length === 6 &&
        (state.homeToken || state.gateToken) &&
        !state.homeUnlocking
      ) {
        window.setTimeout(() => {
          if (!state.homeUnlocking) homeUnlockForm.requestSubmit();
        }, 180);
      }
    });

    input.addEventListener("keydown", (event) => {
      if (event.key === "Backspace" && !input.value && index > 0) {
        event.preventDefault();
        homeOtpInputs[index - 1].focus({ preventScroll: true });
        homeOtpInputs[index - 1].value = "";
        homeOtpInputs[index - 1].classList.remove("is-filled");
        if (homeUnlockError.classList.contains("is-visible")) setHomeCodeError("");
      } else if (event.key === "ArrowLeft" && index > 0) {
        event.preventDefault();
        homeOtpInputs[index - 1].focus({ preventScroll: true });
      } else if (event.key === "ArrowRight" && index < homeOtpInputs.length - 1) {
        event.preventDefault();
        homeOtpInputs[index + 1].focus({ preventScroll: true });
      } else if (event.key === "Enter") {
        event.preventDefault();
        homeUnlockForm.requestSubmit();
      }
    });

    input.addEventListener("paste", (event) => {
      event.preventDefault();
      const text = (event.clipboardData || window.clipboardData)
        .getData("text")
        .replace(/[^a-zA-Z0-9]/g, "")
        .toUpperCase()
        .slice(0, 6);
      if (!text) return;
      Array.from(text).forEach((character, offset) => {
        const target = homeOtpInputs[index + offset];
        if (target) {
          target.value = character;
          target.classList.add("is-filled");
        }
      });
      const next = homeOtpInputs[Math.min(index + text.length, homeOtpInputs.length - 1)];
      next?.focus({ preventScroll: true });
    });
  });

  homeUnlockForm.addEventListener("submit", handleHomeUnlock);

  homeLinkToggle.addEventListener("click", () => {
    homeLinkWrap.hidden = !homeLinkWrap.hidden;
    if (!homeLinkWrap.hidden) homeShareLink.focus({ preventScroll: true });
  });

  homeLinkApply.addEventListener("click", () => {
    const token = applyHomeShareLink();
    if (token && readHomeCode().length === 6) {
      homeUnlockForm.requestSubmit();
    }
  });

  homeShareLink.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      homeLinkApply.click();
    }
  });

  homeShareLink.addEventListener("input", () => {
    if (homeUnlockError.classList.contains("is-visible")) setHomeCodeError("");
    homeLinkToggle.textContent = "没有自动识别链接？粘贴朋友的心愿链接";
  });

  /* ------------------------------------------------------------------
     Sharing: encrypted link + extraction code
  ------------------------------------------------------------------- */
  function bytesToBase64Url(bytes) {
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  function base64UrlToBytes(value) {
    let normalized = value.replace(/-/g, "+").replace(/_/g, "/");
    while (normalized.length % 4) normalized += "=";
    const binary = atob(normalized);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function randomCode(length = 6) {
    const bytes = new Uint8Array(length);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(bytes, (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join("");
  }

  function xmur3(value) {
    let h = 1779033703 ^ value.length;
    for (let i = 0; i < value.length; i += 1) {
      h = Math.imul(h ^ value.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return () => {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      h ^= h >>> 16;
      return h >>> 0;
    };
  }

  function fallbackCipher(bytes, code) {
    const seed = xmur3(`nailong-christmas::${code}`)();
    let value = seed >>> 0;
    const next = () => {
      value += 0x6d2b79f5;
      let t = value;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const output = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i += 1) {
      output[i] = bytes[i] ^ (Math.floor(next() * 256) & 0xff);
    }
    return output;
  }

  async function makeShareToken(word) {
    const code = randomCode(6);
    const payload = JSON.stringify({ m: "nlx1", w: word, t: Date.now() });
    const encoder = new TextEncoder();
    const subtle = window.crypto && window.crypto.subtle;

    if (subtle) {
      try {
        const salt = window.crypto.getRandomValues(new Uint8Array(16));
        const iv = window.crypto.getRandomValues(new Uint8Array(12));
        const keyMaterial = await subtle.importKey(
          "raw",
          encoder.encode(`nailong-xmas::${code}`),
          "PBKDF2",
          false,
          ["deriveKey"]
        );
        const key = await subtle.deriveKey(
          {
            name: "PBKDF2",
            salt,
            iterations: 120000,
            hash: "SHA-256",
          },
          keyMaterial,
          { name: "AES-GCM", length: 256 },
          false,
          ["encrypt"]
        );
        const ciphertext = new Uint8Array(
          await subtle.encrypt(
            {
              name: "AES-GCM",
              iv,
              additionalData: encoder.encode("nailong-xmas-v1"),
            },
            key,
            encoder.encode(payload)
          )
        );
        const packed = new Uint8Array(salt.length + iv.length + ciphertext.length);
        packed.set(salt, 0);
        packed.set(iv, salt.length);
        packed.set(ciphertext, salt.length + iv.length);
        return { code, token: `a.${bytesToBase64Url(packed)}` };
      } catch (error) {
        // Fall through to the lightweight cipher on browsers without WebCrypto.
      }
    }

    const scrambled = fallbackCipher(encoder.encode(`NLX1${payload}`), code);
    return { code, token: `x.${bytesToBase64Url(scrambled)}` };
  }

  async function decryptToken(token, code) {
    if (!token || (token[0] !== "a" && token[0] !== "x") || token[1] !== ".") {
      throw new Error("Invalid token");
    }
    const body = token.slice(2);
    const bytes = base64UrlToBytes(body);
    const decoder = new TextDecoder();
    let payload;

    if (token.startsWith("a.")) {
      if (!window.crypto || !window.crypto.subtle) throw new Error("WebCrypto unavailable");
      const salt = bytes.slice(0, 16);
      const iv = bytes.slice(16, 28);
      const ciphertext = bytes.slice(28);
      const keyMaterial = await window.crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(`nailong-xmas::${code}`),
        "PBKDF2",
        false,
        ["deriveKey"]
      );
      const key = await window.crypto.subtle.deriveKey(
        {
          name: "PBKDF2",
          salt,
          iterations: 120000,
          hash: "SHA-256",
        },
        keyMaterial,
        { name: "AES-GCM", length: 256 },
        false,
        ["decrypt"]
      );
      const plain = await window.crypto.subtle.decrypt(
        {
          name: "AES-GCM",
          iv,
          additionalData: new TextEncoder().encode("nailong-xmas-v1"),
        },
        key,
        ciphertext
      );
      payload = JSON.parse(decoder.decode(plain));
    } else {
      const plain = decoder.decode(fallbackCipher(bytes, code));
      if (!plain.startsWith("NLX1")) throw new Error("Wrong code");
      payload = JSON.parse(plain.slice(4));
    }

    if (!payload || payload.m !== "nlx1" || typeof payload.w !== "string") {
      throw new Error("Invalid payload");
    }
    return payload;
  }

  function shareBaseUrl() {
    return location.href.split("#")[0];
  }

  function renderShare(share) {
    shareLink.value = share.url;
    shareCode.textContent = share.code;
    const shareWord = $("#shareWord");
    if (shareWord) shareWord.textContent = state.word;
    localWarning.hidden = !isLocalPreview();
    shareLoading.hidden = true;
    shareContent.hidden = false;
  }

  async function ensureShare() {
    if (state.share && state.share.word === state.word) {
      renderShare(state.share);
      return;
    }

    const run = ++state.shareRun;
    const word = state.word;
    shareContent.hidden = true;
    shareLoading.hidden = false;
    const started = performance.now();

    try {
      const result = await makeShareToken(word);
      const remaining = Math.max(0, 620 - (performance.now() - started));
      if (remaining) await wait(remaining);
      if (run !== state.shareRun || word !== state.word) return;
      state.share = {
        word,
        code: result.code,
        token: result.token,
        url: `${shareBaseUrl()}#s=${result.token}`,
      };
      renderShare(state.share);
    } catch (error) {
      if (run !== state.shareRun) return;
      shareLoading.innerHTML = '<span style="color:rgba(255,180,193,.85)">生成失败了，请关掉窗口再试一次</span>';
    }
  }

  function openShareModal() {
    if (!state.word) return;
    state.lastFocus = document.activeElement;
    state.modalOpen = true;
    shareModal.classList.add("is-open");
    shareModal.setAttribute("aria-hidden", "false");
    syncBodyLock();
    const shareWord = $("#shareWord");
    if (shareWord) shareWord.textContent = state.word;
    ensureShare();
    window.setTimeout(() => $(".modal-close", shareModal)?.focus({ preventScroll: true }), 120);
    if (!reduceMotion) {
      fxBurst(window.innerWidth * 0.5, window.innerHeight * 0.32, 24, 0.8);
    }
  }

  function closeShareModal(force = false) {
    if (!state.modalOpen && !force) return;
    state.modalOpen = false;
    state.shareRun += 1;
    shareModal.classList.remove("is-open");
    shareModal.setAttribute("aria-hidden", "true");
    syncBodyLock();
    if (state.lastFocus && typeof state.lastFocus.focus === "function" && !force) {
      state.lastFocus.focus({ preventScroll: true });
    }
  }

  async function copyText(text) {
    if (!text) return false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (error) {
      /* Use the selection fallback below. */
    }
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.left = "-9999px";
      area.style.top = "0";
      document.body.appendChild(area);
      area.select();
      area.setSelectionRange(0, area.value.length);
      const ok = document.execCommand("copy");
      document.body.removeChild(area);
      return ok;
    } catch (error) {
      return false;
    }
  }

  async function handleCopy(kind) {
    if (!state.share) return;
    const text = kind === "code" ? state.share.code : state.share.url;
    const ok = await copyText(text);
    if (!ok) {
      if (kind === "code") {
        const range = document.createRange();
        range.selectNodeContents(shareCode);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        showToast("已选中提取码，请按 Ctrl / ⌘ + C 复制");
      } else {
        shareLink.focus({ preventScroll: true });
        shareLink.select();
        showToast("已选中链接，请按 Ctrl / ⌘ + C 复制");
      }
      return;
    }
    showToast(
      kind === "code"
        ? "提取码已复制，记得单独发给朋友"
        : "链接已复制，再把提取码悄悄发给他"
    );
  }

  function trapModalFocus(event) {
    if (event.key !== "Tab" || !state.modalOpen) return;
    const focusables = $$(
      'button:not([disabled]), [href], input:not([readonly]):not([disabled]), [tabindex]:not([tabindex="-1"])',
      shareModal
    ).filter((el) => el.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  /* ------------------------------------------------------------------
     Ambient sound
  ------------------------------------------------------------------- */
  class Ambience {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.on = false;
      this.timer = 0;
      this.oscillators = [];
      this.chimeNotes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    }

    async enable() {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) throw new Error("AudioContext unsupported");
      this.ctx = new AudioContext();
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }

      this.master = this.ctx.createGain();
      this.master.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      this.master.connect(this.ctx.destination);
      this.master.gain.exponentialRampToValueAtTime(0.5, this.ctx.currentTime + 1.8);

      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 820;
      filter.Q.value = 0.7;
      filter.connect(this.master);

      const frequencies = [110, 164.81, 220, 329.63];
      frequencies.forEach((frequency, index) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = index % 2 ? "sine" : "triangle";
        osc.frequency.value = frequency;
        osc.detune.value = index % 2 ? 4 : -5;
        gain.gain.value = [0.018, 0.012, 0.01, 0.0065][index];
        const panner = this.ctx.createStereoPanner
          ? this.ctx.createStereoPanner()
          : null;
        osc.connect(gain);
        if (panner) {
          panner.pan.value = (index - 1.5) * 0.22;
          gain.connect(panner);
          panner.connect(filter);
        } else {
          gain.connect(filter);
        }
        osc.start();
        this.oscillators.push(osc);
      });

      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.frequency.value = 0.055;
      lfoGain.gain.value = 230;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
      this.oscillators.push(lfo);

      this.on = true;
      this.scheduleChime(900);
    }

    scheduleChime(delay = 2200 + Math.random() * 3200) {
      window.clearTimeout(this.timer);
      this.timer = window.setTimeout(() => {
        if (!this.on) return;
        const note = pick(this.chimeNotes);
        this.chime(note, 0.34);
        if (Math.random() > 0.62) {
          this.chime(note * 1.5, 0.2, 0.16);
        }
        this.scheduleChime();
      }, delay);
    }

    chime(frequency = 880, volume = 0.32, offset = 0) {
      if (!this.on || !this.ctx || !this.master) return;
      const now = this.ctx.currentTime + 0.04 + offset;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const osc2 = this.ctx.createOscillator();
      const gain2 = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = frequency;
      osc2.type = "triangle";
      osc2.frequency.value = frequency * 2.01;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume * 0.09, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.7);
      gain2.gain.setValueAtTime(0.0001, now);
      gain2.gain.exponentialRampToValueAtTime(volume * 0.018, now + 0.015);
      gain2.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);
      osc.connect(gain);
      osc2.connect(gain2);
      gain.connect(this.master);
      gain2.connect(this.master);
      osc.start(now);
      osc.stop(now + 2.8);
      osc2.start(now);
      osc2.stop(now + 1.5);
    }

    disable() {
      this.on = false;
      window.clearTimeout(this.timer);
      if (this.master && this.ctx) {
        const now = this.ctx.currentTime;
        try {
          this.master.gain.cancelScheduledValues(now);
          this.master.gain.setValueAtTime(this.master.gain.value, now);
          this.master.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
        } catch (error) {
          /* noop */
        }
      }
      const ctx = this.ctx;
      const oscillators = this.oscillators;
      this.oscillators = [];
      window.setTimeout(() => {
        oscillators.forEach((oscillator) => {
          try {
            oscillator.stop();
          } catch (error) {
            /* already stopped */
          }
        });
        try {
          ctx?.close();
        } catch (error) {
          /* noop */
        }
      }, 340);
      this.ctx = null;
      this.master = null;
    }

    async toggle() {
      if (this.on) {
        this.disable();
        return false;
      }
      await this.enable();
      return true;
    }
  }

  function updateSoundButton(on) {
    soundBtn.setAttribute("aria-pressed", String(on));
    soundBtn.setAttribute("aria-label", on ? "关闭环境声音" : "打开环境声音");
  }

  /* ------------------------------------------------------------------
     Canvas magic: stars, snow, fireflies, bursts
  ------------------------------------------------------------------- */
  const skyCanvas = $("#sky");
  const fxCanvas = $("#fx");
  const skyCtx = skyCanvas.getContext("2d");
  const fxCtx = fxCanvas.getContext("2d");
  let viewportW = 0;
  let viewportH = 0;
  let dpr = 1;
  let lastFrame = performance.now();
  let elapsed = 0;
  let stageRect = { left: 0, top: 0, width: 0, height: 0 };
  let stageRectClock = 0;

  const pointer = { tx: 0, ty: 0, x: 0, y: 0, active: false, lastTrail: 0 };
  const sky = { stars: [], snow: [], motes: [], shooting: null, nextShooting: 5000 };
  const fx = { fireflies: [], treeDust: [], bursts: [], trail: [], sprites: {}, nextGlitter: 1.2 };

  function hexToRgba(hex, alpha) {
    const value = hex.replace("#", "");
    const full = value.length === 3 ? value.split("").map((char) => char + char).join("") : value;
    const number = parseInt(full, 16);
    const red = (number >> 16) & 255;
    const green = (number >> 8) & 255;
    const blue = number & 255;
    return `rgba(${red},${green},${blue},${alpha})`;
  }

  function makeGlowSprite(color) {
    const sprite = document.createElement("canvas");
    sprite.width = 64;
    sprite.height = 64;
    const ctx = sprite.getContext("2d");
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, hexToRgba(color, 1));
    gradient.addColorStop(0.2, hexToRgba(color, 0.92));
    gradient.addColorStop(0.48, hexToRgba(color, 0.22));
    gradient.addColorStop(0.76, hexToRgba(color, 0.05));
    gradient.addColorStop(1, hexToRgba(color, 0));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
    return sprite;
  }

  function resizeCanvases() {
    viewportW = window.innerWidth;
    viewportH = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    while (viewportW * viewportH * dpr * dpr > 7600000 && dpr > 1) {
      dpr -= 0.15;
    }

    [skyCanvas, fxCanvas].forEach((canvas) => {
      canvas.width = Math.round(viewportW * dpr);
      canvas.height = Math.round(viewportH * dpr);
      canvas.style.width = `${viewportW}px`;
      canvas.style.height = `${viewportH}px`;
    });
    skyCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const areaFactor = Math.min(1.4, Math.max(0.65, (viewportW * viewportH) / (1440 * 900)));
    const starCount = Math.round(clamp(148 * areaFactor, 90, 210));
    const snowCount = Math.round(clamp(62 * areaFactor, 36, 88));

    sky.stars = Array.from({ length: starCount }, () => {
      const depth = Math.random();
      return {
        x: Math.random() * viewportW,
        y: Math.random() * viewportH * 0.94,
        radius: (0.35 + Math.random() * 1.25) * (0.7 + depth * 0.8),
        depth,
        phase: Math.random() * Math.PI * 2,
        speed: 0.25 + Math.random() * 1.1,
        color: pick(["#ffffff", "#dcfff3", "#ffeec7", "#ffd6df"]),
      };
    });

    sky.snow = Array.from({ length: snowCount }, () => ({
      x: Math.random() * viewportW,
      y: Math.random() * viewportH,
      radius: 0.5 + Math.random() * 1.7,
      vy: 5 + Math.random() * 17,
      vx: -5 + Math.random() * 10,
      phase: Math.random() * Math.PI * 2,
      speed: 0.25 + Math.random() * 0.7,
      alpha: 0.14 + Math.random() * 0.46,
    }));

    sky.motes = Array.from({ length: 18 }, () => ({
      x: Math.random() * viewportW,
      y: Math.random() * viewportH,
      radius: 2 + Math.random() * 6,
      vx: -2 + Math.random() * 4,
      vy: -3 - Math.random() * 5,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.03 + Math.random() * 0.07,
    }));

    fx.fireflies = Array.from({ length: Math.round(clamp(38 * areaFactor, 24, 52)) }, () => ({
      x: Math.random() * viewportW,
      y: Math.random() * viewportH,
      radius: 1.1 + Math.random() * 2.6,
      phase: Math.random() * Math.PI * 2,
      speed: 0.12 + Math.random() * 0.45,
      driftX: -5 + Math.random() * 10,
      driftY: -8 + Math.random() * 5,
      color: pick(["#ffe2a0", "#bfffe7", "#ffc1d2", "#d8fff4"]),
      alpha: 0.2 + Math.random() * 0.5,
    }));

    // A slow spiral of luminous dust hugging the tree, layer after layer.
    fx.treeDust = Array.from({ length: Math.round(clamp(94 * areaFactor, 64, 118)) }, (_, index) => ({
      level: Math.pow(Math.random(), 0.86),
      angle: Math.random() * Math.PI * 2,
      speed: (Math.random() < 0.5 ? -1 : 1) * (0.035 + Math.random() * 0.11),
      phase: Math.random() * Math.PI * 2,
      size: 0.75 + Math.random() * 2.5,
      color: pick(["#ffe2a0", "#bfffe7", "#ffc1d2", "#fff5d5", "#9ff5d6"]),
      alpha: 0.16 + Math.random() * 0.52,
      outside: index % 7 === 0 ? 1 : 0,
    }));

    fx.bursts = [];
    fx.trail = [];
    const rect = treeStage.getBoundingClientRect();
    stageRect = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  }

  function drawSky(dt, time) {
    skyCtx.clearRect(0, 0, viewportW, viewportH);
    skyCtx.save();
    skyCtx.globalCompositeOperation = "lighter";

    const mx = pointer.x * 9;
    const my = pointer.y * 6;

    for (const star of sky.stars) {
      const twinkle = 0.22 + 0.78 * (0.5 + 0.5 * Math.sin(time * star.speed + star.phase));
      const x = star.x + mx * star.depth;
      const y = star.y + my * star.depth;
      skyCtx.globalAlpha = twinkle * (0.32 + star.depth * 0.6);
      skyCtx.fillStyle = star.color;
      skyCtx.beginPath();
      skyCtx.arc(x, y, star.radius, 0, Math.PI * 2);
      skyCtx.fill();

      if (star.radius > 1.6) {
        skyCtx.globalAlpha = twinkle * 0.26;
        skyCtx.strokeStyle = star.color;
        skyCtx.lineWidth = 0.6;
        skyCtx.beginPath();
        skyCtx.moveTo(x - star.radius * 3.4, y);
        skyCtx.lineTo(x + star.radius * 3.4, y);
        skyCtx.moveTo(x, y - star.radius * 3.4);
        skyCtx.lineTo(x, y + star.radius * 3.4);
        skyCtx.stroke();
      }
    }

    for (const mote of sky.motes) {
      mote.x += mote.vx * dt;
      mote.y += mote.vy * dt;
      if (mote.y < -20) {
        mote.y = viewportH + 20;
        mote.x = Math.random() * viewportW;
      }
      if (mote.x < -20) mote.x = viewportW + 20;
      if (mote.x > viewportW + 20) mote.x = -20;
      const pulse = 0.5 + 0.5 * Math.sin(time * 0.3 + mote.phase);
      skyCtx.globalAlpha = mote.alpha * (0.5 + pulse * 0.7);
      const gradient = skyCtx.createRadialGradient(mote.x, mote.y, 0, mote.x, mote.y, mote.radius * 4);
      gradient.addColorStop(0, "rgba(255,231,170,0.7)");
      gradient.addColorStop(0.5, "rgba(255,213,128,0.16)");
      gradient.addColorStop(1, "rgba(255,213,128,0)");
      skyCtx.fillStyle = gradient;
      skyCtx.beginPath();
      skyCtx.arc(mote.x, mote.y, mote.radius * 4, 0, Math.PI * 2);
      skyCtx.fill();
    }

    skyCtx.globalCompositeOperation = "source-over";
    for (const flake of sky.snow) {
      flake.y += flake.vy * dt;
      flake.x += flake.vx * dt + Math.sin(time * flake.speed + flake.phase) * 0.16;
      if (flake.y > viewportH + 8) {
        flake.y = -8;
        flake.x = Math.random() * viewportW;
      }
      if (flake.x < -8) flake.x = viewportW + 8;
      if (flake.x > viewportW + 8) flake.x = -8;
      skyCtx.globalAlpha = flake.alpha;
      skyCtx.fillStyle = "#e5fff7";
      skyCtx.beginPath();
      skyCtx.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
      skyCtx.fill();
    }

    // A rare shooting star.
    sky.nextShooting -= dt * 1000;
    if (!sky.shooting && sky.nextShooting <= 0) {
      sky.shooting = {
        x: rand(viewportW * 0.12, viewportW * 0.82),
        y: rand(viewportH * 0.08, viewportH * 0.4),
        vx: rand(190, 300),
        vy: rand(85, 135),
        life: 0,
        maxLife: rand(0.65, 1.05),
      };
      sky.nextShooting = rand(6000, 14000);
    }

    if (sky.shooting) {
      const shot = sky.shooting;
      shot.life += dt;
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
      const progress = shot.life / shot.maxLife;
      if (progress >= 1) {
        sky.shooting = null;
      } else {
        const alpha = Math.sin(progress * Math.PI);
        const tailX = shot.x - shot.vx * 0.12;
        const tailY = shot.y - shot.vy * 0.12;
        const gradient = skyCtx.createLinearGradient(tailX, tailY, shot.x, shot.y);
        gradient.addColorStop(0, "rgba(255,240,200,0)");
        gradient.addColorStop(1, `rgba(255,247,220,${0.72 * alpha})`);
        skyCtx.globalCompositeOperation = "lighter";
        skyCtx.globalAlpha = 1;
        skyCtx.strokeStyle = gradient;
        skyCtx.lineWidth = 1.25;
        skyCtx.lineCap = "round";
        skyCtx.beginPath();
        skyCtx.moveTo(tailX, tailY);
        skyCtx.lineTo(shot.x, shot.y);
        skyCtx.stroke();
        skyCtx.fillStyle = `rgba(255,250,230,${alpha})`;
        skyCtx.beginPath();
        skyCtx.arc(shot.x, shot.y, 1.4, 0, Math.PI * 2);
        skyCtx.fill();
      }
    }

    skyCtx.restore();
  }

  function getSprite(color) {
    if (!fx.sprites[color]) fx.sprites[color] = makeGlowSprite(color);
    return fx.sprites[color];
  }

  function drawSprite(ctx, color, x, y, size, alpha) {
    const sprite = getSprite(color);
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
  }

  function fxBurst(x, y, count = 26, power = 1) {
    const colors = ["#ffe2a0", "#bfffe7", "#ffc1d2", "#fff9e8", "#a8f8dd"];
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = rand(35, 170) * power;
      fx.bursts.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - rand(5, 30),
        life: rand(0.65, 1.5),
        maxLife: 1.5,
        size: rand(1.2, 4.4),
        color: pick(colors),
        rotation: rand(0, Math.PI),
      });
    }
    if (fx.bursts.length > 600) fx.bursts.splice(0, fx.bursts.length - 600);
  }

  function drawFx(dt, time) {
    fxCtx.clearRect(0, 0, viewportW, viewportH);
    fxCtx.save();
    fxCtx.globalCompositeOperation = "lighter";

    // A soft pool of light around the tree.
    if (state.view === "experience" && stageRect.width) {
      const cx = stageRect.left + stageRect.width * 0.5;
      const cy = stageRect.top + stageRect.height * 0.56;
      const radius = Math.max(stageRect.width * 0.62, 210);
      const gradient = fxCtx.createRadialGradient(cx, cy, radius * 0.15, cx, cy, radius);
      gradient.addColorStop(0, "rgba(112,255,212,0.035)");
      gradient.addColorStop(0.62, "rgba(255,217,140,0.018)");
      gradient.addColorStop(1, "rgba(0,0,0,0)");
      fxCtx.fillStyle = gradient;
      fxCtx.beginPath();
      fxCtx.arc(cx, cy, radius, 0, Math.PI * 2);
      fxCtx.fill();
    }

    if (state.view === "experience" && stageRect.width) {
      const cx = stageRect.left + stageRect.width * 0.5;
      const top = stageRect.top;
      const height = stageRect.height;
      const width = stageRect.width;

      for (const mote of fx.treeDust) {
        mote.angle += mote.speed * dt;
        const t = mote.level;
        const half = width * (0.045 + 0.46 * t);
        const depth = (Math.sin(mote.angle) + 1) / 2;
        const x = cx + Math.cos(mote.angle) * half * (0.78 + depth * 0.3) * (1 + mote.outside * 0.28);
        const y = top + height * (0.11 + 0.78 * t) + Math.sin(time * 0.55 + mote.phase) * (5 + t * 8);
        const pulse = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(time * (0.65 + mote.size * 0.25) + mote.phase));
        const alpha = mote.alpha * pulse * (0.24 + depth * 0.9);
        const size = mote.size * (0.8 + depth * 0.9) * 8;
        drawSprite(fxCtx, mote.color, x, y, size, alpha);
        fxCtx.globalAlpha = alpha * 0.95;
        fxCtx.fillStyle = mote.color;
        fxCtx.beginPath();
        fxCtx.arc(x, y, mote.size * 0.44 * (0.8 + depth * 0.5), 0, Math.PI * 2);
        fxCtx.fill();
      }

      // Loose glints drift off the branches every second or so.
      fx.nextGlitter -= dt;
      if (fx.nextGlitter <= 0) {
        const t = Math.random();
        const half = width * (0.04 + 0.43 * t);
        const x = cx + (Math.random() * 2 - 1) * half;
        const y = top + height * (0.15 + 0.73 * t);
        fxBurst(x, y, reduceMotion ? 3 : 5 + Math.floor(Math.random() * 5), 0.28);
        fx.nextGlitter = rand(0.7, 1.65);
      }
    }

    for (const fly of fx.fireflies) {
      fly.x += (fly.driftX + Math.sin(time * fly.speed + fly.phase) * 5) * dt;
      fly.y += (fly.driftY + Math.cos(time * fly.speed * 0.9 + fly.phase) * 4) * dt;
      if (fly.x < -30) fly.x = viewportW + 30;
      if (fly.x > viewportW + 30) fly.x = -30;
      if (fly.y < -30) fly.y = viewportH + 30;
      if (fly.y > viewportH + 30) fly.y = -30;
      const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * (0.5 + fly.speed) + fly.phase));
      drawSprite(fxCtx, fly.color, fly.x, fly.y, fly.radius * 12, fly.alpha * pulse);
      fxCtx.globalAlpha = fly.alpha * pulse * 0.85;
      fxCtx.fillStyle = fly.color;
      fxCtx.beginPath();
      fxCtx.arc(fly.x, fly.y, fly.radius * 0.55, 0, Math.PI * 2);
      fxCtx.fill();
    }

    if (pointer.active && state.view === "experience") {
      const glow = fxCtx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 92);
      glow.addColorStop(0, "rgba(255,240,200,0.035)");
      glow.addColorStop(1, "rgba(255,240,200,0)");
      fxCtx.fillStyle = glow;
      fxCtx.beginPath();
      fxCtx.arc(pointer.x, pointer.y, 92, 0, Math.PI * 2);
      fxCtx.fill();
    }

    for (let i = fx.bursts.length - 1; i >= 0; i -= 1) {
      const particle = fx.bursts[i];
      particle.life -= dt;
      if (particle.life <= 0) {
        fx.bursts.splice(i, 1);
        continue;
      }
      particle.vy += 38 * dt;
      particle.vx *= 0.985;
      particle.vy *= 0.985;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      const alpha = clamp(particle.life / 1.2, 0, 1) * 0.9;
      drawSprite(fxCtx, particle.color, particle.x, particle.y, particle.size * 9, alpha * 0.55);
      fxCtx.globalAlpha = alpha;
      fxCtx.fillStyle = particle.color;
      fxCtx.beginPath();
      fxCtx.arc(particle.x, particle.y, particle.size * 0.58, 0, Math.PI * 2);
      fxCtx.fill();
    }

    for (let i = fx.trail.length - 1; i >= 0; i -= 1) {
      const particle = fx.trail[i];
      particle.life -= dt;
      if (particle.life <= 0) {
        fx.trail.splice(i, 1);
        continue;
      }
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      const alpha = particle.life / particle.maxLife;
      drawSprite(fxCtx, particle.color, particle.x, particle.y, 12, alpha * 0.3);
    }

    fxCtx.restore();
  }

  function animate(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000));
    lastFrame = now;
    elapsed += dt;

    pointer.x += (pointer.tx - pointer.x) * 0.055;
    pointer.y += (pointer.ty - pointer.y) * 0.055;
    treeStage.style.setProperty("--px", pointer.x.toFixed(3));
    treeStage.style.setProperty("--py", pointer.y.toFixed(3));

    if (state.view === "experience" && now - stageRectClock > 800) {
      stageRectClock = now;
      const rect = treeStage.getBoundingClientRect();
      stageRect = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    }

    if (!document.hidden) {
      treeParticles.draw(now, dt, elapsed);
      if (state.view === "experience") updateDragonOrbits(elapsed);
      drawSky(dt, elapsed);
      drawFx(dt, elapsed);
    }
    requestAnimationFrame(animate);
  }

  function handlePointerMove(event) {
    const x = event.clientX;
    const y = event.clientY;
    pointer.tx = (x / viewportW - 0.5) * 2;
    pointer.ty = (y / viewportH - 0.5) * 2;
    pointer.active = true;

    if (state.view === "experience" && !reduceMotion && performance.now() - pointer.lastTrail > 36) {
      pointer.lastTrail = performance.now();
      fx.trail.push({
        x: x + rand(-6, 6),
        y: y + rand(-6, 6),
        vx: rand(-8, 8),
        vy: rand(4, 20),
        life: rand(0.4, 0.9),
        maxLife: 0.9,
        color: pick(["#ffe2a0", "#bfffe7", "#ffc1d2"]),
      });
      if (fx.trail.length > 90) fx.trail.shift();
    }
  }

  /* ------------------------------------------------------------------
     Event wiring
  ------------------------------------------------------------------- */
  function bindEvents() {
    wishForm.addEventListener("submit", handleStart);
    wishInput.addEventListener("input", () => {
      if (formError.classList.contains("is-visible")) clearFormError();
    });

    codeForm.addEventListener("submit", handleUnlock);
    $("#gateHomeBtn").addEventListener("click", () => returnToLanding({ clear: true }));
    $("#restartBtn").addEventListener("click", () => {
      if (state.received) {
        returnToLanding({ clear: true });
      } else {
        returnToLanding({ clear: false });
      }
    });

    $("#shareBtn").addEventListener("click", openShareModal);
    $$("[data-close-modal]", shareModal).forEach((button) => {
      button.addEventListener("click", () => closeShareModal());
    });
    $$("[data-copy]").forEach((button) => {
      button.addEventListener("click", () => handleCopy(button.dataset.copy));
    });
    shareLink.addEventListener("focus", () => shareLink.select());
    shareLink.addEventListener("click", () => shareLink.select());
    shareCode.addEventListener("click", () => {
      const range = document.createRange();
      range.selectNodeContents(shareCode);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    });

    soundBtn.addEventListener("click", async () => {
      if (!state.audio) state.audio = new Ambience();
      try {
        const on = await state.audio.toggle();
        updateSoundButton(on);
        if (on) showToast("环境声音已打开");
      } catch (error) {
        showToast("这个浏览器暂时无法播放声音");
        updateSoundButton(false);
      }
    });

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerleave", () => {
      pointer.tx = 0;
      pointer.ty = 0;
      pointer.active = false;
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && state.modalOpen) {
        event.preventDefault();
        closeShareModal();
      }
      trapModalFocus(event);
    });

    window.addEventListener("resize", () => {
      window.clearTimeout(bindEvents.resizeTimer);
      bindEvents.resizeTimer = window.setTimeout(() => {
        resizeCanvases();
        treeParticles.resize();
      }, 160);
    });

    document.addEventListener("visibilitychange", () => {
      if (!state.audio || !state.audio.ctx) return;
      if (document.hidden) {
        state.audio.ctx.suspend().catch(() => {});
      } else if (state.audio.on) {
        state.audio.ctx.resume().catch(() => {});
      }
    });

    window.addEventListener("hashchange", () => {
      const token = getShareToken();
      if (token && token !== state.gateToken && state.view !== "gate") {
        window.location.reload();
      }
    });
  }

  /* ------------------------------------------------------------------
     Boot
  ------------------------------------------------------------------- */
  function boot() {
    const year = $("#yearLabel");
    if (year) year.textContent = String(new Date().getFullYear());

    treeParticles.build();
    treeParticles.resize();
    mountDragons();
    mountLandingDragons();
    resizeCanvases();
    bindEvents();
    updateWordUI();

    const token = getShareToken();
    if (token) {
      state.gateToken = token;
      state.gateBroken = !(token.startsWith("a.") || token.startsWith("x."));
      setView("gate");
      if (state.gateBroken) {
        setGateError("这份心愿链接不完整，请让朋友重新分享一次");
      } else {
        window.setTimeout(() => otpInputs[0]?.focus({ preventScroll: true }), 720);
      }
    } else {
      setView("landing");
    }

    requestAnimationFrame(animate);
  }

  boot();
})();
