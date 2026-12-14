// Main game loop, state machine, iPhone 17 touch ergonomics & keyboard support
(function () {
  'use strict';

  const STORAGE_KEY = 'para_tochi_camino_progress_v1';

  const GameState = {
    Title: 'Title',
    Walking: 'Walking',
    Question: 'Question',
    MemoryView: 'MemoryView',
    FinaleLetter: 'FinaleLetter',
    FinaleForceYes: 'FinaleForceYes',
    FinalePass: 'FinalePass',
    FinaleSky: 'FinaleSky',
    FinaleGallery: 'FinaleGallery',
    FutureNote: 'FutureNote'
  };

  function moveToward(cur, target, maxDelta) {
    if (Math.abs(target - cur) <= maxDelta) return target;
    return cur + Math.sign(target - cur) * maxDelta;
  }

  function parseSeason(s, idx) {
    if (s) {
      const low = String(s).trim().toLowerCase();
      if (low.startsWith('ver')) return 'verano';
      if (low.startsWith('oto') || low.startsWith('aut')) return 'otono';
      if (low.startsWith('inv') || low.startsWith('win')) return 'invierno';
      if (low.startsWith('pri') || low.startsWith('spr')) return 'primavera';
    }
    if (idx <= 3) return 'verano';
    if (idx <= 6) return 'otono';
    if (idx <= 9) return 'invierno';
    return 'primavera';
  }

  function resolvePhotoUrl(fotoStr) {
    if (!fotoStr || !String(fotoStr).trim()) return null;
    const clean = String(fotoStr).trim().replace(/\\/g, '/').replace(/^\/+/, '');
    if (clean.startsWith('fotos/')) return './' + clean;
    return './fotos/' + clean;
  }

  function getDayCounterLine(config) {
    if (!config.fecha_inicio) return '';
    const parts = String(config.fecha_inicio).split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return '';
    const start = new Date(parts[0], parts[1] - 1, parts[2]);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const days = Math.max(0, Math.floor((today - start) / 86400000));
    return (config.texto_contador || '{0} días juntos.').replace('{0}', String(days));
  }

  function isStandaloneMode() {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    );
  }

  function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  class CaminoApp {
    constructor(config) {
      this.config = config;
      this.audio = new window.AudioManager(config.musica);
      this.canvas = document.getElementById('world-canvas');
      this.world = new window.WorldRenderer(this.canvas, config);

      this.state = GameState.Title;
      this.lastTime = 0;

      // Input state
      this.leftHeld = false;
      this.rightHeld = false;
      this.touchLeft = false;
      this.touchRight = false;
      this.keyLeft = false;
      this.keyRight = false;
      this.actionHeld = false;
      this.requireActionRelease = false;
      this.modalInputGuard = 0;

      // Physics / animation state
      this.jumpVelY = 0;
      this.partnerJumpVelY = 0;
      this.partnerJumpDelay = 0;
      this.kissTimer = 0;
      this.stepSoundAccum = 0;
      this.sparkPlayedThisHold = false;

      // Modal state
      this.activeMonthIndex = -1;
      this.selectedOptionIndex = 0;
      this.questionJustAnsweredCorrect = false;
      this.questionAutoAdvanceTimer = 0;
      this.photoZoomed = false;
      this.finaleVisibleParagraphs = 1;
      this.finaleChoiceIndex = 0;
      this.forceYesChoiceIndex = 0;
      this.passUnlocked = false;
      this.toastTimer = 0;
      this.whisperTimer = 0;
      this.lastMimoIndex = -1;

      this._bindDom();
      this._loadProgress();
      this._populateStaticContent();
      this._bindEvents();
      this._updateOverlayVisibility();
      this._preloadFirstPhotos();

      this._raf = requestAnimationFrame((ts) => this._frame(ts));
    }

    _bindDom() {
      this.el = {
        titleOverlay: document.getElementById('title-overlay'),
        titleHeading: document.getElementById('title-heading'),
        titleSubtitle: document.getElementById('title-subtitle'),
        titleNames: document.getElementById('title-names'),
        titleDayPill: document.getElementById('title-day-pill'),
        titleDayText: document.getElementById('title-day-text'),
        titlePromptText: document.getElementById('title-prompt-text'),
        btnStart: document.getElementById('btn-start'),
        btnRestartFresh: document.getElementById('btn-restart-fresh'),
        installTip: document.getElementById('install-tip'),

        hudOverlay: document.getElementById('hud-overlay'),
        hudDots: document.getElementById('hud-dots'),
        hudStatus: document.getElementById('hud-status'),
        hudToast: document.getElementById('hud-toast'),
        hudActionPill: document.getElementById('hud-action-pill'),
        hudActionFill: document.getElementById('hud-action-fill'),
        hudActionText: document.getElementById('hud-action-text'),

        walkPad: document.getElementById('walk-pad'),
        btnWalkLeft: document.getElementById('btn-walk-left'),
        btnWalkRight: document.getElementById('btn-walk-right'),
        btnKiss: document.getElementById('btn-kiss'),
        btnJump: document.getElementById('btn-jump'),
        btnMimo: document.getElementById('btn-mimo'),
        btnWish: document.getElementById('btn-wish'),
        btnMute: document.getElementById('btn-mute'),

        questionOverlay: document.getElementById('question-overlay'),
        qHeader: document.getElementById('q-header'),
        qBody: document.getElementById('q-body'),
        qOptions: document.getElementById('q-options'),
        qFeedback: document.getElementById('q-feedback'),
        btnQBack: document.getElementById('btn-q-back'),

        memoryOverlay: document.getElementById('memory-overlay'),
        memPhotoLayout: document.getElementById('mem-photo-layout'),
        polaroidCard: document.getElementById('polaroid-card'),
        polaroidImg: document.getElementById('polaroid-img'),
        polaroidCaption: document.getElementById('polaroid-caption'),
        memPhotoMeta: document.getElementById('mem-photo-meta'),
        memPhotoTitle: document.getElementById('mem-photo-title'),
        memPhotoScroll: document.getElementById('mem-photo-scroll'),
        memPhotoBody: document.getElementById('mem-photo-body'),
        btnMemZoom: document.getElementById('btn-mem-zoom'),
        btnMemClose: document.getElementById('btn-mem-close'),

        memLetterLayout: document.getElementById('mem-letter-layout'),
        memLetterEyebrow: document.getElementById('mem-letter-eyebrow'),
        memLetterMeta: document.getElementById('mem-letter-meta'),
        memLetterTitle: document.getElementById('mem-letter-title'),
        memLetterScroll: document.getElementById('mem-letter-scroll'),
        memLetterBody: document.getElementById('mem-letter-body'),
        btnLetterClose: document.getElementById('btn-letter-close'),

        memDualLayout: document.getElementById('mem-dual-layout'),
        dualMeta: document.getElementById('dual-meta'),
        dualTitle: document.getElementById('dual-title'),
        dualPol1: document.getElementById('dual-pol-1'),
        dualPol2: document.getElementById('dual-pol-2'),
        dualImg1: document.getElementById('dual-img-1'),
        dualImg2: document.getElementById('dual-img-2'),
        dualCap1: document.getElementById('dual-cap-1'),
        dualCap2: document.getElementById('dual-cap-2'),
        dualMessage: document.getElementById('dual-message'),
        btnDualClose: document.getElementById('btn-dual-close'),

        finaleOverlay: document.getElementById('finale-overlay'),
        finaleLetterCard: document.getElementById('finale-letter-card'),
        finaleMiradorTag: document.getElementById('finale-mirador-tag'),
        finaleSaludo: document.getElementById('finale-saludo'),
        finaleScroll: document.getElementById('finale-scroll'),
        finaleParagraphs: document.getElementById('finale-paragraphs'),
        finaleFirma: document.getElementById('finale-firma'),
        finaleClosing: document.getElementById('finale-closing'),
        finalePregunta: document.getElementById('finale-pregunta'),
        btnFinaleYes: document.getElementById('btn-finale-yes'),
        btnFinaleNo: document.getElementById('btn-finale-no'),
        finaleNextRow: document.getElementById('finale-next-row'),
        btnFinaleNext: document.getElementById('btn-finale-next'),

        finaleForceCard: document.getElementById('finale-force-card'),
        fyTitle: document.getElementById('fy-title'),
        fyBody: document.getElementById('fy-body'),
        btnFy1: document.getElementById('btn-fy-1'),
        btnFy2: document.getElementById('btn-fy-2'),

        finalePassCard: document.getElementById('finale-pass-card'),
        passEyebrow: document.getElementById('pass-eyebrow'),
        passTitle: document.getElementById('pass-title'),
        passBody: document.getElementById('pass-body'),
        passCode: document.getElementById('pass-code'),
        btnPassSky: document.getElementById('btn-pass-sky'),
        btnPassGallery: document.getElementById('btn-pass-gallery'),
        btnPassPath: document.getElementById('btn-pass-path'),

        finaleSkyUi: document.getElementById('finale-sky-ui'),
        skyTitle: document.getElementById('sky-title'),
        btnSkyMute: document.getElementById('btn-sky-mute'),
        btnSkyLetter: document.getElementById('btn-sky-letter'),
        btnSkyPass: document.getElementById('btn-sky-pass'),
        btnSkyGallery: document.getElementById('btn-sky-gallery'),
        btnSkyKiss: document.getElementById('btn-sky-kiss'),
        btnSkyMimo: document.getElementById('btn-sky-mimo'),
        btnSkyWish: document.getElementById('btn-sky-wish'),
        btnSkyPath: document.getElementById('btn-sky-path'),

        finaleGalleryOverlay: document.getElementById('finale-gallery-overlay'),
        galleryScroll: document.getElementById('gallery-scroll'),
        galleryGrid: document.getElementById('gallery-grid'),
        btnGalSky: document.getElementById('btn-gal-sky'),
        btnGalPath: document.getElementById('btn-gal-path'),

        futureOverlay: document.getElementById('future-overlay'),
        futureTitle: document.getElementById('future-title'),
        futureBody: document.getElementById('future-body'),
        btnFutureClose: document.getElementById('btn-future-close'),

        photoZoomOverlay: document.getElementById('photo-zoom-overlay'),
        btnZoomClose: document.getElementById('btn-zoom-close'),
        zoomImg: document.getElementById('zoom-img'),
        zoomCaption: document.getElementById('zoom-caption'),

        whisperCard: document.getElementById('whisper-card'),
        whisperLabel: document.getElementById('whisper-label'),
        whisperText: document.getElementById('whisper-text')
      };
      this.dotElements = [];
      this.qOptionElements = [];
    }

    _populateStaticContent() {
      const c = this.config;
      document.title = c.titulo || 'Para Tochi';
      this.el.titleHeading.textContent = c.titulo;
      this.el.titleSubtitle.textContent = c.subtitulo || '';
      this.el.titleNames.textContent = c.nombres ? `—  ${c.nombres}  —` : '';

      const dayLine = getDayCounterLine(c);
      if (dayLine) {
        this.el.titleDayText.textContent = `✦  ${dayLine}  ✦`;
        this.el.titleDayPill.classList.remove('hidden');
      }

      this._refreshTitleButtons();

      // Show Safari Add-to-Home-Screen tip only when opened in browser on iOS
      if (isIOS() && !isStandaloneMode()) {
        this.el.installTip.classList.remove('hidden');
      }

      // Build constellation progress dots
      this.el.hudDots.innerHTML = '';
      this.dotElements = [];
      for (let i = 0; i < c.meses.length; i++) {
        const dot = document.createElement('span');
        dot.className = 'hud-dot';
        this.el.hudDots.appendChild(dot);
        this.dotElements.push(dot);
      }

      // Finale static labels
      const f = c.final;
      this.el.finaleMiradorTag.textContent = `✦   ${f.titulo_mirador}   ✦`;
      this.el.finaleSaludo.textContent = f.saludo;
      this.el.finaleFirma.textContent = f.firma;
      this.el.finalePregunta.textContent = f.pregunta_cierre;
      this.el.btnFinaleYes.textContent = f.opcion_si;
      this.el.btnFinaleNo.textContent = f.opcion_no;

      this.el.fyTitle.textContent = f.titulo_no;
      this.el.fyBody.textContent = f.texto_no;
      this.el.btnFy1.textContent = f.opcion_forzada_1;
      this.el.btnFy2.textContent = f.opcion_forzada_2;

      this.el.passEyebrow.textContent = `✦   ${f.pase_etiqueta}   ✦`;
      this.el.passTitle.textContent = f.pase_titulo;
      this.el.passBody.textContent = f.pase_descripcion;
      this.el.passCode.textContent = f.pase_codigo;

      this.el.skyTitle.textContent = `${f.saludo}  ♥`;
      this.el.futureTitle.textContent = f.futuro_titulo;
      this.el.futureBody.textContent = f.futuro_mensaje;
    }

    _refreshTitleButtons() {
      const lit = this._countLitMonths();
      if (lit > 0) {
        this.el.titlePromptText.textContent = `Continuar caminando (${lit}/${this.config.meses.length} velas)`;
        this.el.btnRestartFresh.classList.remove('hidden');
      } else {
        this.el.titlePromptText.textContent = this.config.texto_inicio || 'Tocá para empezar a caminar juntos';
        this.el.btnRestartFresh.classList.add('hidden');
      }
    }

    _preloadFirstPhotos() {
      // Gently warm cache for the first few candles
      const urls = this.config.meses.slice(0, 4).map((m) => m.photoUrl).filter(Boolean);
      urls.forEach((u) => {
        const img = new Image();
        img.src = u;
      });
    }

    _saveProgress() {
      try {
        const data = {
          lit: this.config.meses.filter((m) => m.isLit).map((m) => m.numero),
          solved: this.config.meses.filter((m) => m.questionSolved).map((m) => m.numero),
          passUnlocked: this.passUnlocked,
          futureUnlocked: this.world.futureUnlocked,
          playerX: Math.round(this.world.playerX)
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      } catch (_) {}
    }

    _loadProgress() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const data = JSON.parse(raw);
        if (!data || !Array.isArray(data.lit)) return;

        const litSet = new Set(data.lit);
        const solvedSet = new Set(Array.isArray(data.solved) ? data.solved : []);
        for (const m of this.config.meses) {
          if (litSet.has(m.numero)) {
            m.isLit = true;
            m.lightProgress = 1.0;
          }
          if (solvedSet.has(m.numero)) {
            m.questionSolved = true;
          }
        }
        if (data.passUnlocked) this.passUnlocked = true;
        if (data.futureUnlocked) {
          this.world.futureUnlocked = true;
          this.world.maxWorldX = this.world.futureHouseX + 140.0;
        }
        if (typeof data.playerX === 'number' && !isNaN(data.playerX)) {
          this.world.playerX = Math.max(this.world.minWorldX, Math.min(this.world.maxWorldX, data.playerX));
          this.world.cameraX = this.world.playerX;
        }
        this.world.allLit = this._countLitMonths() >= this.config.meses.length;
      } catch (_) {}
    }

    _resetProgress() {
      try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
      for (const m of this.config.meses) {
        m.isLit = false;
        m.lightProgress = 0;
        m.questionSolved = false;
      }
      this.passUnlocked = false;
      this.world.futureUnlocked = false;
      this.world.allLit = false;
      this.world.maxWorldX = this.world.miradorX + 120.0;
      this.world.playerX = 180.0;
      this.world.cameraX = 180.0;
      this.world.playerFacing = 1.0;
      this._refreshTitleButtons();
    }

    _bindEvents() {
      // Resize & orientation changes (iPhone 17 rotation + Safari toolbar show/hide)
      const handleResize = () => {
        window.scrollTo(0, 0);
        this.world.resize();
      };
      window.addEventListener('resize', handleResize);
      if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', handleResize);
      }
      window.addEventListener('orientationchange', () => {
        setTimeout(handleResize, 80);
        setTimeout(handleResize, 260);
        setTimeout(handleResize, 520);
      });

      // Prevent Safari double-tap zoom and pinch gestures outside scrollable elements
      document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });

      // Title screen start
      this.el.btnStart.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.state === GameState.Title) this._startJourney();
      });
      this.el.titleOverlay.addEventListener('click', (e) => {
        if (e.target === this.el.btnRestartFresh) return;
        if (this.state === GameState.Title) this._startJourney();
      });
      this.el.btnRestartFresh.addEventListener('click', (e) => {
        e.stopPropagation();
        this._resetProgress();
        this._startJourney();
      });

      // Smooth slideable directional walk pad
      const walkPad = this.el.walkPad;
      let activeWalkPointer = null;

      const updateWalkFromX = (clientX) => {
        const rect = walkPad.getBoundingClientRect();
        const mid = rect.left + rect.width * 0.5;
        if (clientX < mid) {
          this.touchLeft = true;
          this.touchRight = false;
        } else {
          this.touchLeft = false;
          this.touchRight = true;
        }
        this._syncWalkButtons();
      };

      const stopWalkTouch = () => {
        activeWalkPointer = null;
        this.touchLeft = false;
        this.touchRight = false;
        this._syncWalkButtons();
      };

      walkPad.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        activeWalkPointer = e.pointerId;
        try { walkPad.setPointerCapture(e.pointerId); } catch (_) {}
        updateWalkFromX(e.clientX);
      });
      walkPad.addEventListener('pointermove', (e) => {
        if (e.pointerId !== activeWalkPointer) return;
        e.preventDefault();
        updateWalkFromX(e.clientX);
      });
      walkPad.addEventListener('pointerup', (e) => {
        if (e.pointerId === activeWalkPointer) stopWalkTouch();
      });
      walkPad.addEventListener('pointercancel', (e) => {
        if (e.pointerId === activeWalkPointer) stopWalkTouch();
      });
      walkPad.addEventListener('lostpointercapture', stopWalkTouch);

      // Jump & Kiss buttons
      this.el.btnJump.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.el.btnJump.classList.add('active');
        this._tryJump();
      });
      const clearJumpCls = () => this.el.btnJump.classList.remove('active');
      this.el.btnJump.addEventListener('pointerup', clearJumpCls);
      this.el.btnJump.addEventListener('pointercancel', clearJumpCls);

      this.el.btnKiss.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.el.btnKiss.classList.add('active');
        this._triggerKiss();
      });
      const clearKissCls = () => this.el.btnKiss.classList.remove('active');
      this.el.btnKiss.addEventListener('pointerup', clearKissCls);
      this.el.btnKiss.addEventListener('pointercancel', clearKissCls);

      // Top quick utility buttons
      this.el.btnMimo.addEventListener('click', () => this._triggerMimo());
      this.el.btnWish.addEventListener('click', () => this._triggerWish());
      const toggleMute = () => {
        const muted = this.audio.toggleMute();
        this._updateMuteIcons();
        this._showToast(muted ? 'Música silenciada' : 'Música activada');
      };
      this.el.btnMute.addEventListener('click', toggleMute);
      this.el.btnSkyMute.addEventListener('click', toggleMute);

      // Contextual Hold-to-Light / Interact Pill
      const pill = this.el.hudActionPill;
      pill.addEventListener('pointerdown', (e) => {
        if (this.state !== GameState.Walking) return;
        if (pill.classList.contains('passive')) return;
        e.preventDefault();
        try { pill.setPointerCapture(e.pointerId); } catch (_) {}
        this._handleContextActionDown();
      });
      const releaseAction = () => {
        this.actionHeld = false;
        this.requireActionRelease = false;
      };
      pill.addEventListener('pointerup', releaseAction);
      pill.addEventListener('pointercancel', releaseAction);
      pill.addEventListener('lostpointercapture', releaseAction);

      // Tapping/holding directly on a nearby candle or Mirador on the canvas also works!
      this.canvas.addEventListener('pointerdown', (e) => {
        if (this.state !== GameState.Walking) return;
        const wx = this.world.clientToWorldX(e.clientX);
        if (this.world.nearbyMonthIndex >= 0) {
          const m = this.config.meses[this.world.nearbyMonthIndex];
          if (Math.abs(wx - m.worldX) < 110) {
            e.preventDefault();
            this._handleContextActionDown();
            return;
          }
        }
        if (this.world.nearMirador && this.world.allLit && Math.abs(wx - this.world.miradorX) < 140) {
          e.preventDefault();
          this._enterFinale();
          return;
        }
        if (this.world.nearFutureHouse && Math.abs(wx - this.world.futureHouseX) < 180) {
          e.preventDefault();
          this._openFutureNote();
        }
      });
      this.canvas.addEventListener('pointerup', releaseAction);
      this.canvas.addEventListener('pointercancel', releaseAction);

      // Question modal back
      this.el.btnQBack.addEventListener('click', () => {
        if (this.modalInputGuard > 0) return;
        this.state = GameState.Walking;
        this._lockModalInput();
        this._updateOverlayVisibility();
      });

      // Memory view actions
      this.el.polaroidCard.addEventListener('click', () => { if (this.modalInputGuard <= 0) this._openZoomForActiveMonth(1); });
      this.el.btnMemZoom.addEventListener('click', () => { if (this.modalInputGuard <= 0) this._openZoomForActiveMonth(1); });
      this.el.dualPol1.addEventListener('click', () => { if (this.modalInputGuard <= 0) this._openZoomForActiveMonth(1); });
      this.el.dualPol2.addEventListener('click', () => { if (this.modalInputGuard <= 0) this._openZoomForActiveMonth(2); });

      const closeMemory = () => {
        if (this.modalInputGuard > 0) return;
        this.state = GameState.Walking;
        this.actionHeld = false;
        this.audio.playPaper();
        this._updateOverlayVisibility();
      };
      this.el.btnMemClose.addEventListener('click', closeMemory);
      this.el.btnLetterClose.addEventListener('click', closeMemory);
      this.el.btnDualClose.addEventListener('click', closeMemory);

      // Zoom Lightbox close
      const closeZoom = () => this._closePhotoZoom();
      this.el.photoZoomOverlay.addEventListener('click', closeZoom);
      this.el.btnZoomClose.addEventListener('click', (e) => {
        e.stopPropagation();
        closeZoom();
      });

      // Finale Letter buttons
      this.el.btnFinaleNext.addEventListener('click', () => {
        if (this.modalInputGuard > 0) return;
        if (this.finaleVisibleParagraphs < this.config.final.parrafos.length) {
          this.finaleVisibleParagraphs++;
          this.audio.playPaper();
          this._rebuildFinaleParagraphs();
          if (this.finaleVisibleParagraphs >= this.config.final.parrafos.length) {
            this.modalInputGuard = 0.25;
          }
        }
      });
      this.el.btnFinaleYes.addEventListener('click', () => {
        if (this.modalInputGuard > 0) return;
        this.finaleChoiceIndex = 0;
        this._submitFinaleChoice();
      });
      this.el.btnFinaleNo.addEventListener('click', () => {
        if (this.modalInputGuard > 0) return;
        this.finaleChoiceIndex = 1;
        this._submitFinaleChoice();
      });

      // Forced-Yes buttons
      this.el.btnFy1.addEventListener('click', () => { if (this.modalInputGuard <= 0) this._openFinalePass(); });
      this.el.btnFy2.addEventListener('click', () => { if (this.modalInputGuard <= 0) this._openFinalePass(); });

      // Pass buttons
      this.el.btnPassSky.addEventListener('click', () => {
        this.state = GameState.FinaleSky;
        this.audio.playPaper();
        this._updateOverlayVisibility();
      });
      this.el.btnPassGallery.addEventListener('click', () => this._openFinaleGallery());
      this.el.btnPassPath.addEventListener('click', () => this._returnFromFinaleToPath());

      // Sky contemplation bar
      this.el.btnSkyLetter.addEventListener('click', () => {
        this.state = GameState.FinaleLetter;
        this.finaleVisibleParagraphs = this.config.final.parrafos.length;
        this._rebuildFinaleParagraphs();
        this._updateOverlayVisibility();
      });
      this.el.btnSkyPass.addEventListener('click', () => {
        this.state = GameState.FinalePass;
        this.audio.playPaper();
        this._updateOverlayVisibility();
      });
      this.el.btnSkyGallery.addEventListener('click', () => this._openFinaleGallery());
      this.el.btnSkyKiss.addEventListener('click', () => this._triggerKiss());
      this.el.btnSkyMimo.addEventListener('click', () => this._triggerMimo());
      this.el.btnSkyWish.addEventListener('click', () => this._triggerWish());
      this.el.btnSkyPath.addEventListener('click', () => this._returnFromFinaleToPath());

      // Gallery buttons
      this.el.btnGalSky.addEventListener('click', () => {
        this.state = GameState.FinaleSky;
        this.audio.playPaper();
        this._updateOverlayVisibility();
      });
      this.el.btnGalPath.addEventListener('click', () => this._returnFromFinaleToPath());

      // Future note close
      this.el.btnFutureClose.addEventListener('click', () => {
        this.state = GameState.Walking;
        this.actionHeld = false;
        this.audio.playPaper();
        this._updateOverlayVisibility();
      });

      // Full Keyboard support (for desktop / iPad keyboard too!)
      window.addEventListener('keydown', (e) => this._onKeyDown(e));
      window.addEventListener('keyup', (e) => this._onKeyUp(e));
      window.addEventListener('blur', () => {
        this.keyLeft = false;
        this.keyRight = false;
        this.touchLeft = false;
        this.touchRight = false;
        this.actionHeld = false;
        this._syncWalkButtons();
      });
    }

    _syncWalkButtons() {
      this.leftHeld = this.touchLeft || this.keyLeft;
      this.rightHeld = this.touchRight || this.keyRight;
      this.el.btnWalkLeft.classList.toggle('active', this.leftHeld);
      this.el.btnWalkRight.classList.toggle('active', this.rightHeld);
    }

    _updateMuteIcons() {
      const icon = this.audio.isMuted ? '🔇' : '🔊';
      this.el.btnMute.textContent = icon;
      this.el.btnSkyMute.textContent = icon;
    }

    _handleContextActionDown() {
      if (this.world.nearbyMonthIndex >= 0) {
        const m = this.config.meses[this.world.nearbyMonthIndex];
        if (m.isLit) {
          this._igniteAndOpenMemory(this.world.nearbyMonthIndex);
          return;
        }
        // Unlit candle -> hold to charge!
        this.actionHeld = true;
        return;
      }
      if (this.world.nearMirador && this.world.allLit) {
        this._enterFinale();
        return;
      }
      if (this.world.nearFutureHouse) {
        this._openFutureNote();
      }
    }

    _openFutureNote() {
      this.state = GameState.FutureNote;
      this._lockModalInput();
      this.audio.playPaper();
      this.world.spawnKissHearts(this.world.futureHouseX);
      this._updateOverlayVisibility();
    }

    _frame(timestamp) {
      if (!this.lastTime) this.lastTime = timestamp;
      let dt = (timestamp - this.lastTime) / 1000;
      this.lastTime = timestamp;
      if (dt <= 0) dt = 0.016;
      if (dt > 0.05) dt = 0.05;

      this.audio.update(dt);
      this._updateGameplay(dt);
      this.world.update(dt);
      this.world.render();

      this._raf = requestAnimationFrame((ts) => this._frame(ts));
    }

    _isFinaleState(st) {
      return (
        st === GameState.FinaleLetter ||
        st === GameState.FinaleForceYes ||
        st === GameState.FinalePass ||
        st === GameState.FinaleSky ||
        st === GameState.FinaleGallery
      );
    }

    _updateGameplay(dt) {
      if (this.modalInputGuard > 0) {
        this.modalInputGuard = Math.max(0, this.modalInputGuard - dt);
      }

      // Toast fade
      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        this.el.hudToast.style.opacity = String(Math.min(1, Math.max(0, this.toastTimer * 1.5)));
      } else {
        this.el.hudToast.style.opacity = '0';
      }

      // Whisper card fade
      if (this.whisperTimer > 0) {
        this.whisperTimer -= dt;
        this.el.whisperCard.classList.add('visible');
      } else {
        this.el.whisperCard.classList.remove('visible');
      }

      // World dimming
      const targetDim =
        this.state === GameState.Question ||
        this.state === GameState.MemoryView ||
        this.state === GameState.FutureNote
          ? 1.0
          : 0.0;
      this.world.worldDim = moveToward(this.world.worldDim, targetDim, dt * 3.8);

      // Finale blend
      const isFinale = this._isFinaleState(this.state);
      this.world.finaleBlend = moveToward(this.world.finaleBlend, isFinale ? 1.0 : 0.0, dt * 0.65);

      // Smooth kiss animation envelope
      if (this.kissTimer > 0) {
        this.kissTimer = Math.max(0, this.kissTimer - dt);
        const elapsed = 1.25 - this.kissTimer;
        let k = 1.0;
        if (elapsed < 0.24) k = elapsed / 0.24;
        else if (this.kissTimer < 0.26) k = this.kissTimer / 0.26;
        this.world.kissProgress = k * k * (3.0 - 2.0 * k);
      } else {
        this.world.kissProgress = moveToward(this.world.kissProgress, 0.0, dt * 4.0);
      }

      // Question celebration auto-advance
      if (this.state === GameState.Question && this.questionJustAnsweredCorrect) {
        this.questionAutoAdvanceTimer -= dt;
        if (this.questionAutoAdvanceTimer <= 0) {
          this._completeQuestionAndRevealMemory();
        }
      }

      if (this.state !== GameState.Walking) {
        this.world.playerVelX = moveToward(this.world.playerVelX, 0, dt * 600.0);
        this.world.chargeProgress = 0;
        this.world.chargingMonthIndex = -1;
        if (isFinale) {
          this.world.cameraX += (this.world.miradorX - this.world.cameraX) * Math.min(1.0, dt * 2.4);
        }
        return;
      }

      // Horizontal walking physics
      let dir = 0.0;
      if (this.leftHeld) dir -= 1.0;
      if (this.rightHeld) dir += 1.0;

      if (Math.abs(dir) > 0.1 && this.kissTimer > 0.25) {
        this.kissTimer = 0.20;
      }

      const maxSpeed = 205.0;
      if (Math.abs(dir) > 0.1) {
        this.world.playerVelX = moveToward(this.world.playerVelX, dir * maxSpeed, dt * 780.0);
        this.world.playerFacing = dir > 0 ? 1.0 : -1.0;
        this.world.idleTimer = 0;
      } else {
        this.world.playerVelX = moveToward(this.world.playerVelX, 0.0, dt * 880.0);
        this.world.idleTimer += dt;
      }

      this.world.playerX += this.world.playerVelX * dt;
      if (this.world.playerX < this.world.minWorldX) {
        this.world.playerX = this.world.minWorldX;
        this.world.playerVelX = 0;
      }
      if (this.world.playerX > this.world.maxWorldX) {
        this.world.playerX = this.world.maxWorldX;
        this.world.playerVelX = 0;
      }

      // Playful couple jump physics
      const gravity = 1220.0;
      if (this.world.playerJumpY > 0 || this.jumpVelY > 0) {
        this.world.playerJumpY += this.jumpVelY * dt;
        this.jumpVelY -= gravity * dt;
        if (this.world.playerJumpY <= 0) {
          this.world.playerJumpY = 0;
          this.jumpVelY = 0;
          this.audio.playStep();
          this.world.spawnFootstepDust(this.world.playerX);
        }
      }
      if (this.partnerJumpDelay > 0) {
        this.partnerJumpDelay -= dt;
        if (this.partnerJumpDelay <= 0) {
          this.partnerJumpDelay = 0;
          this.partnerJumpVelY = 335.0;
        }
      }
      if (this.world.partnerJumpY > 0 || this.partnerJumpVelY > 0) {
        this.world.partnerJumpY += this.partnerJumpVelY * dt;
        this.partnerJumpVelY -= gravity * dt;
        if (this.world.partnerJumpY <= 0) {
          this.world.partnerJumpY = 0;
          this.partnerJumpVelY = 0;
        }
      }

      if (Math.abs(this.world.playerVelX) > 15.0 && this.world.playerJumpY < 1.0) {
        const stepRate = Math.abs(this.world.playerVelX) / 28.0;
        this.world.walkCycle += dt * stepRate;
        this.stepSoundAccum += dt * stepRate;
        if (this.stepSoundAccum >= Math.PI) {
          this.stepSoundAccum -= Math.PI;
          this.audio.playStep();
          this.world.spawnFootstepDust(this.world.playerX);
        }
      }

      // Smooth camera follow
      const targetCam = this.world.playerX + this.world.playerFacing * this.world.getLookahead();
      this.world.cameraX += (targetCam - this.world.cameraX) * Math.min(1.0, dt * 4.2);

      // Proximity detection
      let nearIdx = -1;
      let nearDist = 96.0;
      for (let i = 0; i < this.config.meses.length; i++) {
        const d = Math.abs(this.world.playerX - this.config.meses[i].worldX);
        if (d < nearDist) {
          nearDist = d;
          nearIdx = i;
        }
      }
      this.world.nearbyMonthIndex = nearIdx;
      this.world.nearMirador = Math.abs(this.world.playerX - this.world.miradorX) < 115.0;
      this.world.nearFutureHouse =
        this.world.futureUnlocked && Math.abs(this.world.playerX - this.world.futureHouseX) < 160.0;

      const litCount = this._countLitMonths();
      this.world.allLit = litCount >= this.config.meses.length;

      // Hold-to-light interaction on unlit candles
      if (nearIdx >= 0 && !this.config.meses[nearIdx].isLit && this.actionHeld && Math.abs(this.world.playerVelX) < 40.0) {
        this.world.chargingMonthIndex = nearIdx;
        if (!this.sparkPlayedThisHold) {
          this.sparkPlayedThisHold = true;
          this.audio.playSpark();
        }
        this.world.chargeProgress = Math.min(1.0, this.world.chargeProgress + dt / 0.92);
        if (this.world.chargeProgress >= 1.0) {
          this.actionHeld = false;
          this.sparkPlayedThisHold = false;
          this.world.chargeProgress = 0;
          this.world.chargingMonthIndex = -1;
          this._triggerMonthCandle(nearIdx);
        }
      } else {
        this.world.chargeProgress = moveToward(this.world.chargeProgress, 0.0, dt * 2.5);
        if (this.world.chargeProgress <= 0.01) {
          this.world.chargingMonthIndex = -1;
          this.sparkPlayedThisHold = false;
        }
      }

      this._updateHudPrompt(nearIdx, litCount);
    }

    _updateHudPrompt(nearIdx, litCount) {
      let prompt = '';
      let passive = false;
      let isCharging = false;

      if (nearIdx >= 0) {
        const m = this.config.meses[nearIdx];
        if (!m.isLit) {
          prompt = `🕯️ Mantené apretado para encender  ·  ${m.nombre}`;
          isCharging = this.world.chargeProgress > 0.01;
        } else {
          prompt = `✦ Volver a abrir  ·  ${m.nombre}`;
        }
      } else if (this.world.nearMirador) {
        if (this.world.allLit) {
          prompt = `✦ Sentarse en ${this.config.final.titulo_mirador}`;
        } else {
          const rem = this.config.meses.length - litCount;
          prompt = `Todavía faltan ${rem} ${rem === 1 ? 'vela' : 'velas'} por encender antes del mirador`;
          passive = true;
        }
      } else if (this.world.nearFutureHouse) {
        prompt = '✦ Mirar nuestro próximo capítulo';
      } else if (litCount === 0 && this.world.time < 12.0 && Math.abs(this.world.playerX - 180.0) < 95.0) {
        prompt = 'Usá ◀ ▶ para caminar juntos hacia la primera vela';
        passive = true;
      }

      const pill = this.el.hudActionPill;
      if (prompt) {
        this.el.hudActionText.textContent = prompt;
        pill.classList.remove('hidden');
        pill.classList.toggle('passive', passive);
        pill.classList.toggle('charging', isCharging);
        this.el.hudActionFill.style.width = `${Math.round(this.world.chargeProgress * 100)}%`;
      } else {
        pill.classList.add('hidden');
        pill.classList.remove('charging');
        this.el.hudActionFill.style.width = '0%';
      }

      // Refresh constellation dots
      for (let i = 0; i < this.dotElements.length && i < this.config.meses.length; i++) {
        const dot = this.dotElements[i];
        dot.classList.toggle('lit', this.config.meses[i].isLit);
        dot.classList.toggle('near', i === nearIdx);
      }

      if (this.world.futureUnlocked) {
        this.el.hudStatus.textContent = 'El camino sigue un poquito más allá del mirador →';
      } else if (this.world.allLit) {
        this.el.hudStatus.textContent = 'Todas las velas encendidas  ·  Caminá hacia el mirador →';
      } else {
        this.el.hudStatus.textContent = `${litCount} de ${this.config.meses.length} velas encendidas`;
      }
    }

    _startJourney() {
      this.state = GameState.Walking;
      this.actionHeld = false;
      this.modalInputGuard = 0.25;
      this.audio.startMusic();
      this.audio.playPaper();
      this._updateMuteIcons();
      this._updateOverlayVisibility();
    }

    _lockModalInput() {
      this.leftHeld = false;
      this.rightHeld = false;
      this.touchLeft = false;
      this.touchRight = false;
      this.keyLeft = false;
      this.keyRight = false;
      this.actionHeld = false;
      this._syncWalkButtons();
      this.world.playerJumpY = 0;
      this.world.partnerJumpY = 0;
      this.jumpVelY = 0;
      this.partnerJumpVelY = 0;
      this.partnerJumpDelay = 0;
      this.modalInputGuard = 0.32;
    }

    _triggerMonthCandle(index) {
      this.activeMonthIndex = index;
      const m = this.config.meses[index];
      if (m.pregunta && !m.questionSolved) {
        this._openQuestionModal(m);
      } else {
        this._igniteAndOpenMemory(index);
      }
    }

    _openQuestionModal(m) {
      this.state = GameState.Question;
      this._lockModalInput();
      this.selectedOptionIndex = 0;
      this.questionJustAnsweredCorrect = false;
      this.el.qHeader.textContent = `${m.nombre.toUpperCase()}  ·  ${m.fecha}`;
      this.el.qBody.textContent = m.pregunta.texto;
      this.el.qFeedback.textContent = '';

      this.el.qOptions.innerHTML = '';
      this.qOptionElements = [];

      m.pregunta.opciones.forEach((optText, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'q-option-btn';
        btn.textContent = `${idx + 1}.  ${optText}`;
        btn.addEventListener('click', () => {
          if (this.questionJustAnsweredCorrect || this.modalInputGuard > 0) return;
          this.selectedOptionIndex = idx;
          this._refreshQuestionHighlight();
          this._submitQuestionAnswer();
        });
        this.el.qOptions.appendChild(btn);
        this.qOptionElements.push(btn);
      });

      this._refreshQuestionHighlight();
      this.audio.playPaper();
      this._updateOverlayVisibility();
    }

    _refreshQuestionHighlight() {
      this.qOptionElements.forEach((btn, idx) => {
        btn.classList.toggle('selected', idx === this.selectedOptionIndex);
      });
    }

    _submitQuestionAnswer() {
      const m = this.config.meses[this.activeMonthIndex];
      if (!m || !m.pregunta) return;

      if (this.selectedOptionIndex === m.pregunta.indice_correcto) {
        m.questionSolved = true;
        this.questionJustAnsweredCorrect = true;
        this.questionAutoAdvanceTimer = 1.35;
        this.el.qFeedback.style.color = '#fcda8a';
        this.el.qFeedback.textContent = `✦  ${m.pregunta.respuesta_correcta}`;
        if (this.qOptionElements[this.selectedOptionIndex]) {
          this.qOptionElements[this.selectedOptionIndex].classList.add('correct');
        }
        this.audio.playIgnite(this.activeMonthIndex);
        this._saveProgress();
      } else {
        this.el.qFeedback.style.color = '#eab28e';
        this.el.qFeedback.textContent = m.pregunta.respuesta_otro;
        this.audio.playPaper();
      }
    }

    _completeQuestionAndRevealMemory() {
      this.questionJustAnsweredCorrect = false;
      this._igniteAndOpenMemory(this.activeMonthIndex);
    }

    _igniteAndOpenMemory(index) {
      this.activeMonthIndex = index;
      const m = this.config.meses[index];
      if (!m.isLit) {
        m.isLit = true;
        this.world.spawnIgniteBurst(m.worldX, 0.0);
        this.audio.playIgnite(index);
        this._saveProgress();
      } else {
        this.audio.playPaper();
      }

      this._closePhotoZoom(true);

      const metaLine = m.fecha ? `${m.nombre.toUpperCase()}   ·   ${m.fecha}` : m.nombre.toUpperCase();

      if (m.hasTwoPhotos) {
        this.el.memPhotoLayout.classList.add('hidden');
        this.el.memLetterLayout.classList.add('hidden');
        this.el.memDualLayout.classList.remove('hidden');

        this.el.dualMeta.textContent = `✦   ${metaLine}   ✦`;
        this.el.dualTitle.textContent = m.titulo;
        this.el.dualImg1.src = m.photoUrl;
        this.el.dualImg2.src = m.photoUrl2;
        this.el.dualCap1.textContent = m.nombre;
        this.el.dualCap2.textContent = m.fecha || '♥';
        this.el.dualMessage.textContent = m.mensaje;
      } else if (m.hasPhoto) {
        this.el.memPhotoLayout.classList.remove('hidden');
        this.el.memDualLayout.classList.add('hidden');
        this.el.memLetterLayout.classList.add('hidden');

        this.el.polaroidImg.src = m.photoUrl;
        const caption = m.fecha ? `${m.nombre} — ${m.fecha}` : m.nombre;
        this.el.polaroidCaption.textContent = caption;
        this.el.polaroidCard.style.transform = `rotate(${index % 2 === 0 ? -1.4 : 1.4}deg)`;

        this.el.memPhotoMeta.textContent = metaLine;
        this.el.memPhotoTitle.textContent = m.titulo;
        this.el.memPhotoBody.textContent = m.mensaje;
        this.el.memPhotoScroll.scrollTop = 0;
      } else {
        this.el.memPhotoLayout.classList.add('hidden');
        this.el.memDualLayout.classList.add('hidden');
        this.el.memLetterLayout.classList.remove('hidden');

        this.el.memLetterEyebrow.textContent = m.subtitulo_sin_foto;
        this.el.memLetterMeta.textContent = metaLine;
        this.el.memLetterTitle.textContent = m.titulo;
        this.el.memLetterBody.textContent = m.mensaje;
        this.el.memLetterScroll.scrollTop = 0;
      }

      // Preload next candle photo smoothly
      const nextMonth = this.config.meses[index + 1];
      if (nextMonth && nextMonth.photoUrl) {
        const pre = new Image();
        pre.src = nextMonth.photoUrl;
      }

      this.state = GameState.MemoryView;
      this._lockModalInput();
      this._updateOverlayVisibility();
    }

    _openZoomForActiveMonth(slot) {
      if (this.activeMonthIndex < 0) return;
      const m = this.config.meses[this.activeMonthIndex];
      const url = slot === 2 && m.photoUrl2 ? m.photoUrl2 : m.photoUrl;
      if (!url) return;
      const cap = m.fecha ? `${m.nombre} — ${m.fecha}` : m.nombre;
      this._openPhotoZoom(url, cap);
    }

    _openPhotoZoom(url, caption) {
      this.el.zoomImg.src = url;
      this.el.zoomCaption.textContent = caption || '';
      this.photoZoomed = true;
      this.el.photoZoomOverlay.classList.remove('hidden');
      this.audio.playPaper();
    }

    _closePhotoZoom(silent) {
      if (!this.photoZoomed) return;
      this.photoZoomed = false;
      this.el.photoZoomOverlay.classList.add('hidden');
      if (!silent) this.audio.playPaper();
    }

    _enterFinale() {
      this.state = GameState.FinaleLetter;
      this._lockModalInput();
      this.finaleVisibleParagraphs = 1;
      this.finaleChoiceIndex = 0;
      this.audio.enterFinale();
      this._rebuildFinaleParagraphs();
      this._updateOverlayVisibility();
    }

    _rebuildFinaleParagraphs() {
      const pars = this.config.final.parrafos;
      const total = pars.length;
      const shown = Math.min(total, Math.max(1, this.finaleVisibleParagraphs));

      this.el.finaleParagraphs.innerHTML = '';
      for (let i = 0; i < shown; i++) {
        const p = document.createElement('p');
        p.textContent = pars[i];
        this.el.finaleParagraphs.appendChild(p);
      }

      const allShown = shown >= total;
      this.el.finaleFirma.classList.toggle('hidden', !allShown);
      this.el.finaleClosing.classList.toggle('hidden', !allShown);
      this.el.finaleNextRow.classList.toggle('hidden', allShown);

      if (!allShown) {
        this.el.btnFinaleNext.textContent = `Seguir leyendo (${shown}/${total}) →`;
      } else {
        this._refreshFinaleChoiceHighlight();
      }

      requestAnimationFrame(() => {
        this.el.finaleScroll.scrollTop = this.el.finaleScroll.scrollHeight;
      });
    }

    _refreshFinaleChoiceHighlight() {
      this.el.btnFinaleYes.classList.toggle('selected', this.finaleChoiceIndex === 0);
      this.el.btnFinaleNo.classList.toggle('selected', this.finaleChoiceIndex === 1);
    }

    _refreshForceYesHighlight() {
      this.el.btnFy1.classList.toggle('selected', this.forceYesChoiceIndex === 0);
      this.el.btnFy2.classList.toggle('selected', this.forceYesChoiceIndex === 1);
    }

    _submitFinaleChoice() {
      if (this.finaleChoiceIndex === 0) {
        this._openFinalePass();
      } else {
        this._openFinaleForceYes();
      }
    }

    _openFinaleForceYes() {
      this.state = GameState.FinaleForceYes;
      this.forceYesChoiceIndex = 0;
      this._lockModalInput();
      this._refreshForceYesHighlight();
      this.audio.playPaper();
      this._updateOverlayVisibility();
    }

    _openFinalePass() {
      this.state = GameState.FinalePass;
      this.passUnlocked = true;
      this._lockModalInput();
      this.world.spawnButterflies(24);
      this.world.triggerShootingStar();
      this.audio.playLanternSwell();
      this._saveProgress();
      this._updateOverlayVisibility();
    }

    _openFinaleGallery() {
      const grid = this.el.galleryGrid;
      grid.innerHTML = '';
      let tileIdx = 0;

      const addTile = (url, caption) => {
        const card = document.createElement('div');
        card.className = `gal-polaroid ${tileIdx % 2 === 0 ? 'odd' : 'even'}`;
        card.setAttribute('role', 'button');
        card.setAttribute('tabindex', '0');

        const mat = document.createElement('div');
        mat.className = 'gal-mat';
        const img = document.createElement('img');
        img.src = url;
        img.alt = caption;
        img.loading = 'lazy';
        img.decoding = 'async';
        mat.appendChild(img);

        const cap = document.createElement('div');
        cap.className = 'gal-cap';
        cap.textContent = caption;

        card.appendChild(mat);
        card.appendChild(cap);
        card.addEventListener('click', () => this._openPhotoZoom(url, caption));
        grid.appendChild(card);
        tileIdx++;
      };

      for (const m of this.config.meses) {
        if (!m.photoUrl) continue;
        const cap = m.fecha ? `${m.nombre} · ${m.fecha}` : m.nombre;
        addTile(m.photoUrl, cap);
      }

      for (const ep of this.config.fotos_extra) {
        if (!ep.photoUrl) continue;
        addTile(ep.photoUrl, ep.leyenda);
      }

      this.state = GameState.FinaleGallery;
      this.el.galleryScroll.scrollTop = 0;
      this.audio.playPaper();
      this._updateOverlayVisibility();
    }

    _returnFromFinaleToPath() {
      this.state = GameState.Walking;
      this.audio.exitFinale();
      this.world.futureUnlocked = true;
      this.world.maxWorldX = this.world.futureHouseX + 140.0;
      this.world.playerX = this.world.miradorX + 125.0;
      this.world.playerFacing = 1.0;
      this._lockModalInput();
      this._saveProgress();
      this._updateOverlayVisibility();
    }

    _triggerMimo() {
      const mimos = this.config.mimos;
      if (!mimos || mimos.length === 0) return;
      let idx = Math.floor(Math.random() * mimos.length);
      if (mimos.length > 1 && idx === this.lastMimoIndex) {
        idx = (idx + 1) % mimos.length;
      }
      this.lastMimoIndex = idx;

      this.el.whisperLabel.textContent = '✦  MIMO DE EMERGENCIA  ✦';
      this.el.whisperText.textContent = mimos[idx];
      this.whisperTimer = 6.5;
      this.world.spawnButterflies(14);
      this.audio.playIgnite(idx);
    }

    _triggerWish() {
      this.world.triggerShootingStar();
      this.el.whisperLabel.textContent = '✦  ESTRELLA FUGAZ  ✦';
      this.el.whisperText.textContent = this.config.mensaje_deseo;
      this.whisperTimer = 7.5;
      this.audio.playLanternSwell();
    }

    _tryJump() {
      if (this.state !== GameState.Walking) return;
      if (this.world.playerJumpY > 0.5 || this.jumpVelY > 0) return;
      this.kissTimer = 0;
      this.jumpVelY = 355.0;
      this.partnerJumpDelay = 0.055;
      this.audio.playHop();
      this.world.spawnJumpSparkles(this.world.playerX + this.world.playerFacing * 20.0, 4.0);
    }

    _triggerKiss() {
      if (this.state === GameState.Walking && this.world.playerJumpY > 1.0) return;
      this.kissTimer = 1.25;
      this.audio.playKiss();
      const heartX = this.state === GameState.FinaleSky ? this.world.miradorX : this.world.playerX;
      this.world.spawnKissHearts(heartX);
    }

    _showToast(text) {
      this.el.hudToast.textContent = text;
      this.toastTimer = 1.8;
    }

    _countLitMonths() {
      let c = 0;
      for (const m of this.config.meses) {
        if (m.isLit) c++;
      }
      return c;
    }

    _hasAnyPhotos() {
      return (
        this.config.meses.some((m) => Boolean(m.photoUrl)) ||
        this.config.fotos_extra.some((e) => Boolean(e.photoUrl))
      );
    }

    _updateOverlayVisibility() {
      const st = this.state;
      this.el.titleOverlay.classList.toggle('hidden', st !== GameState.Title);
      this.el.hudOverlay.classList.toggle('hidden', st !== GameState.Walking);
      this.el.questionOverlay.classList.toggle('hidden', st !== GameState.Question);
      this.el.memoryOverlay.classList.toggle('hidden', st !== GameState.MemoryView);
      this.el.futureOverlay.classList.toggle('hidden', st !== GameState.FutureNote);

      const isFin = this._isFinaleState(st);
      this.el.finaleOverlay.classList.toggle('hidden', !isFin);
      this.el.finaleLetterCard.classList.toggle('hidden', st !== GameState.FinaleLetter);
      this.el.finaleForceCard.classList.toggle('hidden', st !== GameState.FinaleForceYes);
      this.el.finalePassCard.classList.toggle('hidden', st !== GameState.FinalePass);
      this.el.finaleSkyUi.classList.toggle('hidden', st !== GameState.FinaleSky);
      this.el.finaleGalleryOverlay.classList.toggle('hidden', st !== GameState.FinaleGallery);

      const hasPhotos = this._hasAnyPhotos();
      this.el.btnPassGallery.classList.toggle('hidden', !hasPhotos);
      this.el.btnSkyGallery.classList.toggle('hidden', !hasPhotos);
      this.el.btnSkyPass.classList.toggle('hidden', !this.passUnlocked);
    }

    _onKeyDown(e) {
      const key = e.key;
      const lower = key.toLowerCase();

      if (lower === 'm' && !e.repeat) {
        const muted = this.audio.toggleMute();
        this._updateMuteIcons();
        this._showToast(muted ? 'Música silenciada' : 'Música activada');
        return;
      }
      if (key === '+' || key === '=') {
        this.audio.adjustVolume(0.08);
        this._showToast(`Volumen: ${Math.round(this.audio.masterVolume * 100)}%`);
        return;
      }
      if (key === '-') {
        this.audio.adjustVolume(-0.08);
        this._showToast(`Volumen: ${Math.round(this.audio.masterVolume * 100)}%`);
        return;
      }

      if (this.photoZoomed && (key === 'Escape' || key === ' ' || key === 'Enter' || lower === 'f') && !e.repeat) {
        e.preventDefault();
        this._closePhotoZoom();
        return;
      }

      const isAction = key === ' ' || key === 'Enter';
      if (isAction && (this.requireActionRelease || (this.state !== GameState.Walking && e.repeat))) {
        e.preventDefault();
        return;
      }
      if (this.state !== GameState.Walking && this.state !== GameState.Title && this.modalInputGuard > 0 && (isAction || key === 'Escape')) {
        return;
      }

      if (this.state === GameState.Title) {
        if (isAction && !e.repeat) {
          e.preventDefault();
          this._startJourney();
        }
        return;
      }

      if (this.state === GameState.Walking) {
        if (key === 'ArrowLeft' || lower === 'a') { this.keyLeft = true; this._syncWalkButtons(); }
        if (key === 'ArrowRight' || lower === 'd') { this.keyRight = true; this._syncWalkButtons(); }
        if ((key === 'ArrowUp' || lower === 'w') && !e.repeat) { e.preventDefault(); this._tryJump(); return; }
        if (lower === 'b' && !e.repeat) { this._triggerKiss(); return; }
        if (lower === 'c' && !e.repeat) { this._triggerMimo(); return; }
        if (lower === 'e' && !e.repeat) { this._triggerWish(); return; }
        if (isAction) {
          e.preventDefault();
          if (!e.repeat) {
            if (this.world.nearbyMonthIndex >= 0 && this.config.meses[this.world.nearbyMonthIndex].isLit) {
              this._igniteAndOpenMemory(this.world.nearbyMonthIndex);
              return;
            }
            if (this.world.nearMirador && this.world.allLit) {
              this._enterFinale();
              return;
            }
            if (this.world.nearFutureHouse) {
              this._openFutureNote();
              return;
            }
            if (key === ' ' && this.world.nearbyMonthIndex < 0 && !this.world.nearMirador && !this.world.nearFutureHouse) {
              this._tryJump();
              return;
            }
          }
          this.actionHeld = true;
        }
        return;
      }

      if (this.state === GameState.Question) {
        if (this.questionJustAnsweredCorrect) {
          if (isAction && !e.repeat) this._completeQuestionAndRevealMemory();
          return;
        }
        const n = this.qOptionElements.length;
        if (key === 'ArrowUp' || lower === 'w') {
          this.selectedOptionIndex = (this.selectedOptionIndex - 1 + n) % n;
          this._refreshQuestionHighlight();
        } else if (key === 'ArrowDown' || lower === 's') {
          this.selectedOptionIndex = (this.selectedOptionIndex + 1) % n;
          this._refreshQuestionHighlight();
        } else if (isAction && !e.repeat) {
          e.preventDefault();
          this._submitQuestionAnswer();
        } else if (key === 'Escape' && !e.repeat) {
          this.state = GameState.Walking;
          this._lockModalInput();
          this._updateOverlayVisibility();
        }
        return;
      }

      if (this.state === GameState.MemoryView) {
        if (lower === 'f' && !e.repeat) {
          this._openZoomForActiveMonth(1);
        } else if ((isAction || key === 'Escape') && !e.repeat) {
          e.preventDefault();
          this.state = GameState.Walking;
          this.actionHeld = false;
          this.requireActionRelease = true;
          this.audio.playPaper();
          this._updateOverlayVisibility();
        }
        return;
      }

      if (this.state === GameState.FutureNote) {
        if ((isAction || key === 'Escape') && !e.repeat) {
          e.preventDefault();
          this.state = GameState.Walking;
          this.actionHeld = false;
          this.audio.playPaper();
          this._updateOverlayVisibility();
        }
        return;
      }

      if (this.state === GameState.FinaleLetter) {
        const allShown = this.finaleVisibleParagraphs >= this.config.final.parrafos.length;
        if (allShown && (key === 'ArrowLeft' || lower === 'a')) {
          this.finaleChoiceIndex = 0;
          this._refreshFinaleChoiceHighlight();
        } else if (allShown && (key === 'ArrowRight' || lower === 'd')) {
          this.finaleChoiceIndex = 1;
          this._refreshFinaleChoiceHighlight();
        } else if (isAction && !e.repeat) {
          e.preventDefault();
          if (!allShown) {
            this.finaleVisibleParagraphs++;
            this.audio.playPaper();
            this._rebuildFinaleParagraphs();
          } else {
            this._submitFinaleChoice();
          }
        } else if (lower === 'g' && !e.repeat && this._hasAnyPhotos()) {
          this._openFinaleGallery();
        } else if (lower === 'r' && !e.repeat) {
          this._returnFromFinaleToPath();
        }
        return;
      }

      if (this.state === GameState.FinaleForceYes) {
        if (key === 'ArrowLeft' || lower === 'a') {
          this.forceYesChoiceIndex = 0;
          this._refreshForceYesHighlight();
        } else if (key === 'ArrowRight' || lower === 'd') {
          this.forceYesChoiceIndex = 1;
          this._refreshForceYesHighlight();
        } else if ((isAction || key === 'Escape') && !e.repeat) {
          e.preventDefault();
          this._openFinalePass();
        }
        return;
      }

      if (this.state === GameState.FinalePass) {
        if (isAction && !e.repeat) {
          e.preventDefault();
          this.state = GameState.FinaleSky;
          this.audio.playPaper();
          this._updateOverlayVisibility();
        } else if (lower === 'g' && !e.repeat && this._hasAnyPhotos()) {
          this._openFinaleGallery();
        } else if (lower === 'r' && !e.repeat) {
          this._returnFromFinaleToPath();
        }
        return;
      }

      if (this.state === GameState.FinaleSky) {
        if (lower === 'b' && !e.repeat) this._triggerKiss();
        else if (lower === 'c' && !e.repeat) this._triggerMimo();
        else if (lower === 'e' && !e.repeat) this._triggerWish();
        else if (lower === 'p' && !e.repeat && this.passUnlocked) {
          this.state = GameState.FinalePass;
          this.audio.playPaper();
          this._updateOverlayVisibility();
        } else if (isAction && !e.repeat) {
          e.preventDefault();
          this.state = GameState.FinaleLetter;
          this.finaleVisibleParagraphs = this.config.final.parrafos.length;
          this._rebuildFinaleParagraphs();
          this._updateOverlayVisibility();
        } else if (lower === 'g' && !e.repeat && this._hasAnyPhotos()) {
          this._openFinaleGallery();
        } else if (lower === 'r' && !e.repeat) {
          this._returnFromFinaleToPath();
        }
        return;
      }

      if (this.state === GameState.FinaleGallery) {
        if ((isAction || lower === 'g' || key === 'Escape') && !e.repeat) {
          e.preventDefault();
          this.state = GameState.FinaleSky;
          this.audio.playPaper();
          this._updateOverlayVisibility();
        } else if (lower === 'r' && !e.repeat) {
          this._returnFromFinaleToPath();
        }
      }
    }

    _onKeyUp(e) {
      const key = e.key;
      const lower = key.toLowerCase();
      if (key === 'ArrowLeft' || lower === 'a') { this.keyLeft = false; this._syncWalkButtons(); }
      if (key === 'ArrowRight' || lower === 'd') { this.keyRight = false; this._syncWalkButtons(); }
      if (key === ' ' || key === 'Enter') {
        this.actionHeld = false;
        this.requireActionRelease = false;
      }
    }
  }

  function normalizeConfig(raw) {
    const startX = 460.0;
    const spacing = 520.0;

    const meses = (raw.meses || []).map((m, i) => {
      const photoUrl = resolvePhotoUrl(m.foto);
      const photoUrl2 = resolvePhotoUrl(m.foto_2);
      return {
        numero: m.numero || i + 1,
        nombre: m.nombre || `Mes ${i + 1}`,
        fecha: m.fecha || '',
        titulo: m.titulo || m.nombre || `Mes ${i + 1}`,
        mensaje: m.mensaje || '',
        subtitulo_sin_foto: m.subtitulo_sin_foto || 'Guardado en la memoria',
        estacion: parseSeason(m.estacion, i + 1),
        pregunta: m.pregunta && m.pregunta.texto && Array.isArray(m.pregunta.opciones) && m.pregunta.opciones.length >= 2
          ? m.pregunta
          : null,
        photoUrl,
        photoUrl2,
        hasPhoto: Boolean(photoUrl),
        hasTwoPhotos: Boolean(photoUrl && photoUrl2),
        isLit: false,
        questionSolved: false,
        worldX: startX + i * spacing,
        lightProgress: 0
      };
    });

    const fotosExtra = (raw.fotos_extra || [])
      .map((ep) => ({
        archivo: ep.archivo || '',
        leyenda: ep.leyenda || '',
        photoUrl: resolvePhotoUrl(ep.archivo)
      }))
      .filter((ep) => Boolean(ep.photoUrl));

    return {
      titulo: raw.titulo || 'Para Tochi',
      subtitulo: raw.subtitulo || '',
      nombres: raw.nombres || 'Tochi y Nico',
      fecha_inicio: raw.fecha_inicio || '',
      texto_contador: raw.texto_contador || '{0} días juntos.',
      texto_inicio: raw.texto_inicio || 'Tocá para empezar a caminar juntos',
      mensaje_deseo: raw.mensaje_deseo || '',
      musica: raw.musica || { archivo: '', archivo_final: '', volumen: 0.45 },
      mimos: Array.isArray(raw.mimos) ? raw.mimos : [],
      fotos_extra: fotosExtra,
      meses,
      final: raw.final || {
        titulo_mirador: 'El Mirador de las Linternas',
        saludo: 'Feliz aniversario',
        parrafos: ['Gracias por cada paso de este año juntos.'],
        firma: 'Nico',
        pregunta_cierre: '¿Seguimos caminando toda la vida juntos?',
        opcion_si: '♥  Sí, obvio',
        opcion_no: 'No',
        titulo_no: '¡Opción no válida según nuestro contrato!',
        texto_no: 'Estamos condenados a caminar toda la vida juntos.',
        opcion_forzada_1: '♥  Sí, para siempre',
        opcion_forzada_2: '♥  Sí, obvio que sí',
        pase_etiqueta: 'VALE OFICIAL DE PRIMER ANIVERSARIO',
        pase_titulo: 'Pase Libre',
        pase_descripcion: 'Válido por lo que vos quieras.',
        pase_codigo: '12-12-2026',
        futuro_cartel: 'Continuará...',
        futuro_titulo: 'Continuará...',
        futuro_mensaje: 'Lo mejor todavía está por venir.'
      }
    };
  }

  async function boot() {
    try {
      const resp = await fetch('./recuerdos.json', { cache: 'no-cache' });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const raw = await resp.json();
      const config = normalizeConfig(raw);
      window._caminoApp = new CaminoApp(config);
    } catch (err) {
      const heading = document.getElementById('title-heading');
      const sub = document.getElementById('title-subtitle');
      if (heading) heading.textContent = 'Para Tochi';
      if (sub) {
        sub.textContent =
          'Abrí esta aplicación desde GitHub Pages o un servidor web local (no con doble clic en el archivo).';
      }
      console.error('Error cargando recuerdos.json:', err);
    }

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
