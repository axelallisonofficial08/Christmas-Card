(() => {
  /* =========================================================
     1. FALLING SNOW CANVAS
  ========================================================= */
  const snowCanvas = document.getElementById('snowCanvas');
  const snowCtx = snowCanvas.getContext('2d');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let flakes = [];

  function resizeSnow() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    snowCanvas.width = Math.floor(window.innerWidth * dpr);
    snowCanvas.height = Math.floor(window.innerHeight * dpr);
    snowCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.min(80, Math.floor(window.innerWidth / 13));
    flakes = Array.from({ length: count }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: Math.random() * 2.1 + 0.7,
      vy: Math.random() * 0.65 + 0.2,
      vx: (Math.random() - 0.5) * 0.22,
      o: Math.random() * 0.5 + 0.22
    }));
  }

  function drawSnow() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    snowCtx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      snowCtx.beginPath();
      snowCtx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      snowCtx.fillStyle = `rgba(255, 250, 240, ${f.o})`;
      snowCtx.fill();
      if (!reducedMotion) {
        f.y += f.vy;
        f.x += f.vx + Math.sin(f.y * 0.012) * 0.12;
        if (f.y > h + 6) {
          f.y = -6;
          f.x = Math.random() * w;
        }
      }
    }
    if (!reducedMotion) requestAnimationFrame(drawSnow);
  }

  window.addEventListener('resize', () => {
    resizeSnow();
    if (reducedMotion) drawSnow();
  });
  resizeSnow();
  drawSnow();

  /* =========================================================
     2. PORTRAIT & SPREAD FLIP BOOK ENGINE
  ========================================================= */
  const bookWrapper = document.getElementById('bookWrapper');
  const sheets = Array.from(document.querySelectorAll('.sheet'));
  const prevBtn = document.getElementById('prevBtn');
  const nextBtn = document.getElementById('nextBtn');
  const openBtn = document.getElementById('openBtn');
  const homeBtn = document.getElementById('homeBtn');
  const dots = Array.from(document.querySelectorAll('.dot'));

  const maxPage = sheets.length - 1;
  let current = 0; // active visible page index (0..3)
  let animId = null;

  // Each sheet i has angle: 0deg (unturned on right) or -180deg (turned to left)
  const sheetAngles = sheets.map(() => 0);

  function applyTransforms(activeFlipIdx = -1) {
    sheets.forEach((sheet, i) => {
      const angle = sheetAngles[i];
      sheet.style.transform = `rotateY(${angle}deg)`;
      if (i === activeFlipIdx) {
        sheet.style.zIndex = 25;
      } else if (angle <= -90) {
        sheet.style.zIndex = 1 + i;
      } else {
        sheet.style.zIndex = 15 - i;
      }
    });
  }

  function updateNavUI() {
    prevBtn.disabled = current === 0;
    nextBtn.disabled = current === maxPage;
    dots.forEach((d, i) => d.classList.toggle('active', i === current));
    bookWrapper.classList.toggle('is-open', current > 0);
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function animateSheet(sheetIdx, targetAngle, duration = 520, onDone) {
    if (animId) cancelAnimationFrame(animId);
    const startAngle = sheetAngles[sheetIdx];
    const delta = targetAngle - startAngle;
    if (reducedMotion || Math.abs(delta) < 0.1) {
      sheetAngles[sheetIdx] = targetAngle;
      applyTransforms();
      if (onDone) onDone();
      return;
    }
    const startTime = performance.now();

    function step(now) {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = easeInOutCubic(t);
      sheetAngles[sheetIdx] = startAngle + delta * eased;
      applyTransforms(sheetIdx);
      if (t < 1) {
        animId = requestAnimationFrame(step);
      } else {
        animId = null;
        sheetAngles[sheetIdx] = targetAngle;
        applyTransforms();
        if (onDone) onDone();
      }
    }
    animId = requestAnimationFrame(step);
  }

  function goToPage(targetIdx) {
    const target = Math.max(0, Math.min(maxPage, targetIdx));
    if (target === current) return;
    if (target > 0) startMusicOnce();

    if (target > current) {
      if (target - current === 1) {
        const sheetToFlip = current;
        current = target;
        updateNavUI();
        animateSheet(sheetToFlip, -180, 520);
      } else {
        for (let i = current; i < target - 1; i++) sheetAngles[i] = -180;
        const lastSheet = target - 1;
        current = target;
        updateNavUI();
        applyTransforms(lastSheet);
        animateSheet(lastSheet, -180, 520);
      }
    } else {
      if (current - target === 1) {
        const sheetToFlip = current - 1;
        current = target;
        updateNavUI();
        animateSheet(sheetToFlip, 0, 520);
      } else {
        for (let i = current - 1; i > target; i--) sheetAngles[i] = 0;
        const lastSheet = target;
        current = target;
        updateNavUI();
        applyTransforms(lastSheet);
        animateSheet(lastSheet, 0, 520);
      }
    }
  }

  // Pointer Events: Clean separation of Drag (real-time rotateY) vs Tap (<= 12px)
  let isPointerDown = false;
  let isDragging = false;
  let dragDir = 0;
  let dragSheetIdx = -1;
  let startX = 0;
  let startY = 0;

  bookWrapper.addEventListener('pointerdown', (e) => {
    if (e.target.closest('input, button, select')) return;
    if (animId) {
      cancelAnimationFrame(animId);
      animId = null;
    }
    isPointerDown = true;
    isDragging = false;
    dragDir = 0;
    dragSheetIdx = -1;
    startX = e.clientX;
    startY = e.clientY;
  });

  window.addEventListener('pointermove', (e) => {
    if (!isPointerDown) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    if (!isDragging) {
      if (Math.hypot(dx, dy) <= 12) return;
      if (Math.abs(dy) > Math.abs(dx) * 1.2) {
        isPointerDown = false;
        return;
      }
      isDragging = true;
      if (dx < 0 && current < maxPage) {
        dragDir = 1;
        dragSheetIdx = current;
      } else if (dx > 0 && current > 0) {
        dragDir = -1;
        dragSheetIdx = current - 1;
      } else {
        isDragging = false;
        return;
      }
    }

    const w = bookWrapper.clientWidth || 340;
    if (dragDir === 1) {
      const progress = Math.max(0, Math.min(1, -dx / (w * 0.85)));
      sheetAngles[dragSheetIdx] = -180 * progress;
    } else if (dragDir === -1) {
      const progress = Math.max(0, Math.min(1, dx / (w * 0.85)));
      sheetAngles[dragSheetIdx] = -180 + 180 * progress;
    }
    applyTransforms(dragSheetIdx);
  });

  function finishPointer(e) {
    if (!isPointerDown) return;
    isPointerDown = false;

    if (!isDragging) {
      if (e.target.closest('input, button, select')) return;
      const rect = bookWrapper.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / rect.width;
      if (relX > 0.45) goToPage(current + 1);
      else goToPage(current - 1);
      return;
    }

    const angle = sheetAngles[dragSheetIdx];
    if (dragDir === 1) {
      if (angle < -50) {
        current = dragSheetIdx + 1;
        startMusicOnce();
        updateNavUI();
        animateSheet(dragSheetIdx, -180, 380);
      } else {
        animateSheet(dragSheetIdx, 0, 320);
      }
    } else if (dragDir === -1) {
      if (angle > -130) {
        current = dragSheetIdx;
        updateNavUI();
        animateSheet(dragSheetIdx, 0, 380);
      } else {
        animateSheet(dragSheetIdx, -180, 320);
      }
    }
  }

  window.addEventListener('pointerup', finishPointer);
  window.addEventListener('pointercancel', finishPointer);

  // Button & Keyboard Navigation
  prevBtn.addEventListener('click', () => goToPage(current - 1));
  nextBtn.addEventListener('click', () => goToPage(current + 1));
  openBtn.addEventListener('click', () => goToPage(1));
  homeBtn.addEventListener('click', () => goToPage(0));
  dots.forEach((d) => d.addEventListener('click', () => goToPage(Number(d.dataset.target))));

  window.addEventListener('keydown', (e) => {
    if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
    if (e.key === 'ArrowRight') goToPage(current + 1);
    if (e.key === 'ArrowLeft') goToPage(current - 1);
  });

  applyTransforms();
  updateNavUI();

  /* =========================================================
     3. COPY GREETING TO CLIPBOARD
  ========================================================= */
  const copyBtn = document.getElementById('copyBtn');
  const toast = document.getElementById('toast');
  let toastTimer = null;

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
  }

  async function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fallback below
      }
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } finally {
      document.body.removeChild(ta);
    }
    return ok;
  }

  copyBtn.addEventListener('click', async () => {
    const text = `Selamat Malam Natal 2026!\n\n"Sebab seorang anak telah lahir untuk kita, seorang putera telah diberikan untuk kita... dan namanya disebutkan orang: Penasihat Ajaib, Allah yang Perkasa, Bapa yang Kekal, Raja Damai."\n— Yesaya 9:5\n\nFrom Axel and Family`;
    const ok = await copyText(text);
    showToast(ok ? 'Ucapan berhasil disalin!' : 'Gagal menyalin ucapan');
  });

  /* =========================================================
     4. WEB AUDIO API POLYPHONIC CELESTA MUSIC BOX
  ========================================================= */
  const musicDrawer = document.getElementById('musicDrawer');
  const musicToggleTab = document.getElementById('musicToggleTab');
  const musicCloseBtn = document.getElementById('musicCloseBtn');
  const musicBtn = document.getElementById('musicBtn');
  const playIcon = document.getElementById('playIcon');
  const pauseIcon = document.getElementById('pauseIcon');
  const currentSongTitle = document.getElementById('currentSongTitle');
  const musicStatus = document.getElementById('musicStatus');
  const trackItems = Array.from(document.querySelectorAll('.track-item'));

  let currentSong = 'silent';
  let audioCtx = null;
  let masterGain = null;
  let isPlaying = false;
  let timerId = null;
  let noteIndex = 0;

  function setDrawerOpen(open) {
    musicDrawer.classList.toggle('is-open', open);
    musicToggleTab.setAttribute('aria-expanded', String(open));
  }

  musicToggleTab.addEventListener('click', () => {
    setDrawerOpen(!musicDrawer.classList.contains('is-open'));
  });

  musicCloseBtn.addEventListener('click', () => setDrawerOpen(false));

  document.addEventListener('click', (e) => {
    if (musicDrawer.classList.contains('is-open') && !musicDrawer.contains(e.target)) {
      setDrawerOpen(false);
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && musicDrawer.classList.contains('is-open')) {
      setDrawerOpen(false);
    }
  });

  const N = {
    C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94,
    C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
    C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99
  };

  const SONGS = {
    silent: {
      tempo: 0.48,
      notes: [
        [N.G4, 1.5, [N.C3, N.E3, N.G3]], [N.A4, 0.5], [N.G4, 1], [N.E4, 3],
        [N.G4, 1.5, [N.C3, N.E3, N.G3]], [N.A4, 0.5], [N.G4, 1], [N.E4, 3],
        [N.D5, 2, [N.G3, N.B3, N.D3]], [N.D5, 1], [N.B4, 3],
        [N.C5, 2, [N.C3, N.E3, N.G3]], [N.C5, 1], [N.G4, 3],
        [N.A4, 2, [N.F3, N.A3, N.C4]], [N.A4, 1], [N.C5, 1.5], [N.B4, 0.5], [N.A4, 1],
        [N.G4, 1.5, [N.C3, N.E3, N.G3]], [N.A4, 0.5], [N.G4, 1], [N.E4, 3],
        [N.D5, 2, [N.G3, N.B3, N.D3]], [N.D5, 1], [N.F5, 1.5], [N.D5, 0.5], [N.B4, 1],
        [N.C5, 3, [N.C3, N.E3, N.G3]], [N.E5, 3],
        [N.C5, 1.5, [N.C3, N.E3, N.G3]], [N.G4, 0.5], [N.E4, 1], [N.G4, 1.5, [N.G3, N.B3]], [N.F4, 0.5], [N.D4, 1],
        [N.C4, 4, [N.C3, N.E3, N.G3]]
      ]
    },
    jingle: {
      tempo: 0.28,
      notes: [
        [N.E5, 1, [N.C3, N.G3]], [N.E5, 1], [N.E5, 2],
        [N.E5, 1, [N.C3, N.G3]], [N.E5, 1], [N.E5, 2],
        [N.E5, 1, [N.C3, N.G3]], [N.G5, 1], [N.C5, 1.5], [N.D5, 0.5], [N.E5, 3.5], [0, 0.5],
        [N.F5, 1, [N.F3, N.A3]], [N.F5, 1], [N.F5, 1.5], [N.F5, 0.5],
        [N.F5, 1, [N.C3, N.E3]], [N.E5, 1], [N.E5, 1], [N.E5, 0.5], [N.E5, 0.5],
        [N.E5, 1, [N.G3, N.D3]], [N.D5, 1], [N.D5, 1], [N.E5, 1], [N.D5, 2], [N.G5, 2],
        [N.E5, 1, [N.C3, N.G3]], [N.E5, 1], [N.E5, 2],
        [N.E5, 1, [N.C3, N.G3]], [N.E5, 1], [N.E5, 2],
        [N.E5, 1, [N.C3, N.G3]], [N.G5, 1], [N.C5, 1.5], [N.D5, 0.5], [N.E5, 3.5], [0, 0.5],
        [N.F5, 1, [N.F3, N.A3]], [N.F5, 1], [N.F5, 1.5], [N.F5, 0.5],
        [N.F5, 1, [N.C3, N.G3]], [N.E5, 1], [N.E5, 1], [N.E5, 0.5], [N.E5, 0.5],
        [N.G5, 1, [N.G3, N.B3]], [N.G5, 1], [N.F5, 1], [N.D5, 1], [N.C5, 3.5, [N.C3, N.E3, N.G3]]
      ]
    },
    wish: {
      tempo: 0.34,
      notes: [
        [N.C4, 1], [N.F4, 1, [N.F3, N.A3]], [N.F4, 0.5], [N.G4, 0.5], [N.F4, 0.5], [N.E4, 0.5],
        [N.D4, 1, [N.D3, N.F3]], [N.D4, 1], [N.D4, 1],
        [N.G4, 1, [N.G3, N.B3]], [N.G4, 0.5], [N.A4, 0.5], [N.G4, 0.5], [N.F4, 0.5],
        [N.E4, 1, [N.C3, N.E3]], [N.C4, 1], [N.C4, 1],
        [N.A4, 1, [N.F3, N.A3]], [N.A4, 0.5], [N.A4, 0.5], [N.G4, 0.5], [N.F4, 0.5],
        [N.D4, 1, [N.D3, N.F3]], [N.C4, 0.5], [N.C4, 0.5],
        [N.D4, 1, [N.G3, N.D3]], [N.G4, 1], [N.E4, 1], [N.F4, 3, [N.F3, N.A3, N.C4]]
      ]
    }
  };

  function initAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AC();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.28;
      masterGain.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
  }

  function playTone(freq, dur, isChord) {
    if (!freq || !audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = isChord ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(isChord ? 0.07 : 0.18, audioCtx.currentTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur + (isChord ? 1.0 : 0.7));
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start();
    osc.stop(audioCtx.currentTime + dur + 1.1);
  }

  function scheduleNote() {
    if (!isPlaying) return;
    const song = SONGS[currentSong] || SONGS.silent;
    const [freq, beats, chord] = song.notes[noteIndex];
    const dur = beats * song.tempo;
    if (freq > 0) playTone(freq, dur, false);
    if (chord) chord.forEach((c) => playTone(c, dur * 1.4, true));
    noteIndex = (noteIndex + 1) % song.notes.length;
    timerId = setTimeout(scheduleNote, dur * 1000);
  }

  function updateMusicUI(playing) {
    playIcon.style.display = playing ? 'none' : 'block';
    pauseIcon.style.display = playing ? 'block' : 'none';
    musicBtn.classList.toggle('is-playing', playing);
    musicToggleTab.classList.toggle('is-playing', playing);
    musicStatus.textContent = playing ? 'Sedang diputar' : 'Dijeda';
  }

  function startMusicOnce() {
    if (isPlaying) return;
    initAudio();
    isPlaying = true;
    updateMusicUI(true);
    scheduleNote();
  }

  musicBtn.addEventListener('click', () => {
    initAudio();
    if (isPlaying) {
      isPlaying = false;
      clearTimeout(timerId);
      updateMusicUI(false);
    } else {
      isPlaying = true;
      updateMusicUI(true);
      scheduleNote();
    }
  });

  trackItems.forEach((item) => {
    item.addEventListener('click', () => {
      const nextSong = item.dataset.song;
      if (!nextSong || !SONGS[nextSong]) return;
      currentSong = nextSong;
      currentSongTitle.textContent = item.dataset.label || nextSong;
      trackItems.forEach((btn) => btn.classList.toggle('active', btn === item));
      clearTimeout(timerId);
      noteIndex = 0;
      initAudio();
      isPlaying = true;
      updateMusicUI(true);
      scheduleNote();
    });
  });
})();
