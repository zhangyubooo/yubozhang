/* ============================================================
   Yubo Zhang — Portfolio
   script.js

   Three features:
   ① the nav appears once you scroll past the intro
   ② multi-image carousels on the project covers
   ③ videos only play once they scroll into the viewport

   All three are built on the same API: IntersectionObserver.
   It has the browser watch "has this element entered the viewport" for us,
   far more efficiently than listening to scroll events ourselves — see the note at the bottom of this file.

   AI disclosure: the implementation approach for all three, and the comments, were proposed and explained by Claude;
   the timing values (carousel interval, trigger thresholds) I settled myself after trying them out in the browser.
   See prompt-log.md
   ============================================================ */


/* ---- Tunable parameters. Change the pacing here, no need to dig through the code ---- */
const CAROUSEL_INTERVAL = 3200;   // milliseconds each carousel slide stays up
const NAV_THRESHOLD     = 0.4;    // the nav appears once under 40% of the intro is visible
const MEDIA_THRESHOLD   = 0.3;    // start playing once 30% of the cover is showing
const PAGE_LOCK         = 900;    // ms: after a page turn, ignore input until the move has finished
const WHEEL_MIN         = 4;      // px: ignore trackpad jitter smaller than this
const WHEEL_QUIET       = 200;    // ms: a pause this long between wheel events starts a new gesture
const SWIPE_MIN         = 40;     // px: how far a finger must travel to count as a swipe

/* Has the user switched on "reduce motion" in their system settings?
   If so, neither the carousel nor the videos autoplay — a WCAG requirement, not optional politeness. */
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;


/* ① NAV REVEAL ----------------------------------------------
   Once most of the intro (#intro) has left the viewport, add .is-visible to the nav.
   CSS handles the fade and slide animation, JS only toggles this class —
   animation to CSS, state to JS, the usual division of labour.
   ------------------------------------------------------------ */
const nav = document.querySelector('[data-nav]');
const intro = document.querySelector('#intro');

if (nav && intro) {
  const navObserver = new IntersectionObserver(
    (entries) => {
      const introIsVisible = entries[0].isIntersecting;
      // intro visible → hide the nav; intro scrolled away → show the nav
      nav.classList.toggle('is-visible', !introIsVisible);
    },
    { threshold: NAV_THRESHOLD }
  );

  navObserver.observe(intro);
}

/* ①b FULL-SCREEN PAGER ---------------------------------------
   Design intent: the home page is a deck of full screens. One flick of the wheel, one
   swipe, or one key press moves exactly one screen — the page never scrolls freely and
   never rests between two screens, because it never gets the chance to.

   Earlier versions let the page scroll and then pulled it onto the nearest screen
   afterwards ("snapping"). That always produced a moment of drift followed by a
   correction. Intercepting the gesture itself removes the drift entirely: there is no
   half-way state to correct, so there is nothing to snap.

   Not CSS scroll-snap either — `mandatory` insists the page always rest on a snap point,
   and the short tail at the bottom of this page has none, which is the bug that threw
   the page back up to the projects the first time round.
   ------------------------------------------------------------ */
const pages = [...document.querySelectorAll('[data-page]')];

if (pages.length > 1 && !reduceMotion) {
  let index = 0;
  let locked = false;
  let unlockTimer = null;
  let tops = [];

  /* Measured once, not inside the input handlers: reading offsetTop and scrollHeight
     forces a layout recalculation, and doing that per event is layout thrashing. */
  function measure() {
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    // A page is only reachable if the document can scroll far enough to bring its top
    // to the top of the viewport. The short tail clamps to the very bottom instead.
    tops = pages.map((el) => Math.min(el.offsetTop, maxScroll));
  }

  function go(i) {
    const next = Math.max(0, Math.min(pages.length - 1, i));
    if (next === index) return;
    index = next;
    locked = true;
    window.scrollTo({ top: tops[index], behavior: 'smooth' });
    clearTimeout(unlockTimer);
    unlockTimer = setTimeout(() => { locked = false; }, PAGE_LOCK);
  }

  /* Places the pager must stay out of: the Ask Yubo chat (it has its own scrolling log),
     the chat's full-screen mode on phones, and any other box that scrolls on its own.
     The chat is not loaded on the home page today; the guard stays so that adding it
     back later cannot break either one. */
  function inScrollable(el) {
    for (; el && el !== document.body; el = el.parentElement) {
      if (el.scrollHeight > el.clientHeight + 1) {
        const oy = getComputedStyle(el).overflowY;
        if (oy === 'auto' || oy === 'scroll') return true;
      }
    }
    return false;
  }
  function standAside(target) {
    return document.documentElement.classList.contains('ask-lock')
        || (target && target.closest && target.closest('.ask'))
        || inScrollable(target);
  }

  measure();
  // Start on whichever page the browser restored (a reload mid-page, or a #hash in the URL)
  index = tops.reduce((best, t, i) =>
    Math.abs(t - window.scrollY) < Math.abs(tops[best] - window.scrollY) ? i : best, 0);

  window.addEventListener('load', measure);   // images settling can change the page height
  window.addEventListener('resize', () => {
    measure();
    window.scrollTo({ top: tops[index], behavior: 'instant' });   // stay on the same page
  });

  /* Wheel and trackpad. passive:false is required for preventDefault — that is what
     stops the native scroll.

     A trackpad flick does not send one event: it sends a stream that keeps decelerating
     for a second or more after the fingers leave the pad. A fixed time lock is not enough,
     because a long enough tail outlasts it and turns a second page. So a "gesture" is
     defined by its gaps instead: any run of wheel events without a WHEEL_QUIET pause in it
     is one gesture, and one gesture may turn one page — however long its momentum runs. */
  let lastWheel = 0;
  let gestureUsed = false;

  window.addEventListener('wheel', (e) => {
    if (standAside(e.target)) return;
    e.preventDefault();

    const now = performance.now();
    if (now - lastWheel > WHEEL_QUIET) gestureUsed = false;   // a pause means a new gesture
    lastWheel = now;

    if (gestureUsed || locked || Math.abs(e.deltaY) < WHEEL_MIN) return;
    gestureUsed = true;
    go(index + Math.sign(e.deltaY));
  }, { passive: false });

  /* Touch. The finger's travel is measured from start to end and decides the direction;
     touchmove is cancelled so the page does not scroll natively under the finger.
     Because nothing scrolls until the swipe is over, there is no momentum to fight. */
  let touchY = null;
  window.addEventListener('touchstart', (e) => {
    touchY = standAside(e.target) ? null : e.touches[0].clientY;
  }, { passive: true });
  window.addEventListener('touchmove', (e) => {
    if (touchY !== null) e.preventDefault();
  }, { passive: false });
  window.addEventListener('touchend', (e) => {
    if (touchY === null) return;
    const dy = touchY - e.changedTouches[0].clientY;
    touchY = null;
    if (!locked && Math.abs(dy) > SWIPE_MIN) go(index + Math.sign(dy));
  });

  /* Keyboard. Killing native scroll would otherwise strand keyboard users, so the keys
     that normally scroll a page now turn it instead. Typing in a field is left alone. */
  window.addEventListener('keydown', (e) => {
    const t = e.target;
    if (standAside(t) || t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    const step = { ArrowDown: 1, PageDown: 1, ' ': e.shiftKey ? -1 : 1,
                   ArrowUp: -1, PageUp: -1 }[e.key];
    if (step)                 { e.preventDefault(); if (!locked) go(index + step); }
    else if (e.key === 'Home'){ e.preventDefault(); go(0); }
    else if (e.key === 'End') { e.preventDefault(); go(pages.length - 1); }
  });

  /* In-page links (the ↓ cue, the name in the nav) go through the same pager, so the
     page index always matches what is on screen. */
  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[href^="#"]');
    if (!link) return;
    const i = pages.findIndex((p) => '#' + p.id === link.getAttribute('href'));
    if (i === -1) return;
    e.preventDefault();
    go(i);
  });
}
// Without JavaScript, or with "reduce motion" switched on, none of the above runs and the
// home page is simply a long page that scrolls normally — every screen is still reachable.
// work.html, about.html and the detail pages have no [data-page] sections, so this is skipped there.


/* ② COVER CAROUSEL ------------------------------------------
   In the HTML every image is stacked on the others, and only the one carrying .is-active is opaque (CSS does that).
   All this does is move .is-active from one image to the next, in turn.
   ------------------------------------------------------------ */
const carousels = document.querySelectorAll('[data-carousel]');

carousels.forEach((carousel) => {
  const slides = carousel.querySelectorAll('img');

  // with only one image there is nothing to rotate, so skip it
  if (slides.length < 2) return;

  let index = 0;
  let timer = null;

  function advance() {
    slides[index].classList.remove('is-active');
    // % modulo: after the last slide it wraps back to 0, forming a loop
    index = (index + 1) % slides.length;
    slides[index].classList.add('is-active');
  }

  function start() {
    if (timer === null) {
      timer = setInterval(advance, CAROUSEL_INTERVAL);
    }
  }

  function stop() {
    clearInterval(timer);
    timer = null;
  }

  if (reduceMotion) return;   // with reduced motion, only ever show the first image

  // Only run the timer once it has scrolled into view. No point spending performance where nothing is visible.
  const carouselObserver = new IntersectionObserver(
    (entries) => {
      entries[0].isIntersecting ? start() : stop();
    },
    { threshold: MEDIA_THRESHOLD }
  );

  carouselObserver.observe(carousel);
});


/* ③ VIDEO ON DEMAND ------------------------------------------
   If all four cover videos autoplayed at once, laptop fans would spin up and phones would get hot and lose charge.
   So only the one the user is actually looking at plays.
   ------------------------------------------------------------ */
/* data-autoplay is the hook: any video on any page that should "only play once in view" just gets this attribute.
   A data attribute rather than a class, because classes belong to CSS, and restyling shouldn't accidentally break behaviour. */
const videos = document.querySelectorAll('video[data-autoplay]');

videos.forEach((video) => {
  if (reduceMotion) return;   // with reduced motion, show only the poster still frame

  const videoObserver = new IntersectionObserver(
    (entries) => {
      if (entries[0].isIntersecting) {
        // play() returns a Promise, which the browser may reject
        // (an iPhone in low power mode, for instance). Uncaught, it throws an error in the console.
        video.play().catch(() => { /* if it can't play, keep the poster; that's not an error */ });
      } else {
        video.pause();
      }
    },
    { threshold: MEDIA_THRESHOLD }
  );

  videoObserver.observe(video);
});


/* ④ PAUSE WHEN THE TAB IS HIDDEN -----------------------------
   IntersectionObserver only knows "is it in the viewport", not "has the user switched tabs".
   Left unhandled, a video keeps playing in a background tab, wasting battery.
   ------------------------------------------------------------ */
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    videos.forEach((video) => video.pause());
  }
  // Coming back does not actively resume playback — that call is left to IntersectionObserver,
  // because the user may no longer be at the same position when they switch back.
});


/* ============================================================
   Appendix: why IntersectionObserver rather than scroll events

   The traditional way is to listen to window's scroll event and work out the element's position by hand on every fire:

     window.addEventListener('scroll', () => {
       const rect = el.getBoundingClientRect();
       if (rect.top < window.innerHeight) { ... }
     });

   Two problems:
   1. The scroll event fires extremely often — one flick can be dozens or hundreds of times. Running
      JS calculations on each of them drops frames easily.
   2. getBoundingClientRect() forces the browser to recalculate layout
      (this is called layout thrashing), which is a performance killer.

   IntersectionObserver hands the job down to the browser internals, deciding asynchronously on
   the compositor thread, never blocking the main thread, notifying you once and only when the state really changes.

   This has been the standard approach since 2019, but a great many tutorials online are still stuck on scroll events.
   ============================================================ */