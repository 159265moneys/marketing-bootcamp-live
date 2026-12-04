import { gsap } from 'gsap';
import './kinetic.css';

const HEADINGS = '.hero-title,.chapter-title,.title:not(.sr-only),.finish-title,.why-heading h2,.decision-halves h3';
const DISPLAY = '.chapter-english,.big-acronym';
const NUMBERS = '.number-stage strong,.number-stage aside b,.hundred-number,.reading-number';
const BODY = [
  '.group>h3', '.group>p', '.group>small', '.group li', '.quiet-lines>li',
  '.inline-tools>li', '.brand-list>li', '.channel-label', '.economic-terms>div',
  '.planning-sheet>div', '.why-steps>div', '.literacy-tools>li', '.decision-halves li',
  '.motive-lines>div', '.rule-types>li', '.web-stack>div', '.git-compare>section',
  '.repo-files>span', '.repo-history>span', '.command-list>div', '.security-terms>li',
  '.sequence>li', '.chapter-links>button', '.hundred-layout li', '.finish-points>li',
  '.chapter-topics>span', '.making-network>span', '.service-route>div:not(.service-progress)',
  '.video-strip>div', '.git-locations>div:not(.git-road)', '.git-actions>button',
].join(',');
const graphemes = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('ja', { granularity: 'grapheme' }) : null;
const letters = text => graphemes ? [...graphemes.segment(text)].map(item => item.segment) : Array.from(text);
const elements = (root, selector) => [...root.querySelectorAll(selector)];
const span = (className, text) => {
  const element = document.createElement('span');
  element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
};

/** One live GSAP context; native text is restored on exit, OFF and disposal. */
export class KineticDirector {
  constructor(options = {}) {
    const config = options && Symbol.iterator in Object(options) ? { sections: options } : options;
    this.sections = Array.from(config.sections || []);
    this.motion = config.motion !== false;
    this.suspended = false;
    this.section = null;
    this.index = -1;
    this.disposed = false;
    this._context = null;
    this._intro = null;
    this._loops = [];
    this._restores = [];
    this._introComplete = false;
    this._offscreen = false;
    this._reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    this._visibility = () => this._syncPlay();
    this._preference = () => this.section && this.activate(this.section, this.index);
    document.addEventListener('visibilitychange', this._visibility);
    this._reduce.addEventListener('change', this._preference);
    this.sections.forEach(section => section.classList.add('kinetic-ready'));
    if ('IntersectionObserver' in window) {
      this._observer = new IntersectionObserver(entries => {
        const entry = entries.find(item => item.target === this.section);
        if (!entry) return;
        this._offscreen = !entry.isIntersecting;
        this._syncPlay();
      }, { threshold: 0 });
    }
  }

  // main.js applies the OS preference initially; an explicit button choice wins.
  get enabled() { return this.motion; }
  get status() {
    return { active: this.section?.id || null, enabled: this.enabled,
      paused: this.suspended || document.hidden || this._offscreen,
      loops: this._loops.length, phase: this.section?.dataset.kineticPhase || 'idle' };
  }

  activate(section, index = 0) {
    if (this.disposed) return;
    if (typeof section === 'number') index = section;
    const target = typeof section === 'number' ? this.sections[section] : section;
    if (!target) return;
    this._release();
    this.section = target;
    this.index = index;
    target.classList.add('kinetic-ready');
    this._offscreen = false;
    this._observer?.observe(target);
    // The reading-order demonstration is intentionally simultaneous and still.
    if (!this.enabled || target.id === 'design' || target.classList.contains('s-design')) {
      target.dataset.kineticPhase = 'static';
      this._syncPlay();
      return;
    }

    target.classList.add('kinetic-active');
    target.dataset.kineticPhase = 'intro';
    const headingGroups = elements(target, HEADINGS).map(element => this._split(element));
    const displayGroups = elements(target, DISPLAY).map(element => this._split(element));
    const numberGroups = elements(target, NUMBERS).map(element => this._number(element));
    const body = [...new Set(elements(target, BODY))].filter(element =>
      !element.closest('.sr-only') && !element.matches(HEADINGS) && !element.matches(':disabled'));

    this._context = gsap.context(() => {
      const intro = this._intro = gsap.timeline({ paused: true });
      // Own .reveal rather than combining CSS and GSAP transforms on ancestors.
      const reveals = elements(target, '.reveal');
      if (reveals.length) intro.set(reveals, { opacity: 1, visibility: 'visible', x: 0, y: 0, rotation: 0 });
      headingGroups.forEach(({ glyphs }, group) => {
        intro.fromTo(glyphs, {
          yPercent: 118, rotationX: -78, rotationZ: -9, scale: 0.62, opacity: 0,
          transformPerspective: 700, transformOrigin: '50% 100%',
        }, {
          yPercent: 0, rotationX: 0, rotationZ: 0, scale: 1, opacity: 1,
          duration: 1.12, stagger: { amount: Math.min(0.62, glyphs.length * 0.029) }, ease: 'expo.out',
        }, 0.1 + group * 0.12);
      });
      displayGroups.forEach(({ glyphs }, group) => {
        intro.fromTo(glyphs, {
          yPercent: -128, rotationX: 105, rotationZ: 14, scale: 1.35, opacity: 0,
          transformPerspective: 900, transformOrigin: '50% 55%',
        }, {
          yPercent: 0, rotationX: 0, rotationZ: 0, scale: 1, opacity: 1,
          duration: 1.45, stagger: { amount: 0.5 }, ease: 'back.out(1.15)',
        }, 0.2 + group * 0.1);
      });
      if (body.length) intro.fromTo(body, {
        y: 54, x: (i) => i % 2 ? 24 : -24, rotationX: -38, opacity: 0,
        transformPerspective: 1000, transformOrigin: '50% 100%',
      }, {
        y: 0, x: 0, rotationX: 0, opacity: 1, duration: 0.86,
        stagger: { amount: Math.min(0.9, body.length * 0.075) }, ease: 'power3.out',
      }, 0.48);
      const secondary = elements(target, '.section-label,.chapter-kicker,.overline,.takeaway,.subline,.hero-baseline,.lesson-label');
      if (secondary.length) intro.fromTo(secondary, { y: 22, opacity: 0 }, {
        y: 0, opacity: 1, duration: 0.7, stagger: 0.07, ease: 'power2.out',
      }, 0.18);
      numberGroups.forEach(group => this._rollNumbers(intro, group));
      const offers = elements(target, '.offer-type>span');
      if (offers.length) intro.fromTo(offers, {
        y: 100, rotationY: -70, rotationZ: -8, opacity: 0, transformPerspective: 900,
      }, { y: 0, rotationY: 0, rotationZ: 0, opacity: 1, duration: 1.2, stagger: 0.18, ease: 'back.out(1.3)' }, 0.35);
      this._typeLoops(displayGroups, target, offers);
      this._diagramLoops(target);
      this._ambientLoops(target, headingGroups, body);
      intro.call(() => {
        if (this.section !== target) return;
        this._introComplete = true;
        target.dataset.kineticPhase = 'live';
        this._syncPlay();
      }, [], Math.max(2.35, intro.duration()));
    }, target);
    target.dataset.kineticLoops = String(this._loops.length);
    this._syncPlay();
  }

  _remember(element) {
    const html = element.innerHTML;
    this._restores.push(() => {
      element.innerHTML = html;
      element.classList.remove('kinetic-split', 'kinetic-number');
    });
    const readable = element.innerText || element.textContent || '';
    const visual = span('kinetic-visual');
    visual.setAttribute('aria-hidden', 'true');
    while (element.firstChild) visual.append(element.firstChild);
    element.append(visual);
    // One accessible text node; animated faces are never read repeatedly.
    const accessible = span('kinetic-a11y', readable);
    element.append(accessible);
    return visual;
  }

  _split(element) {
    const visual = this._remember(element);
    element.classList.add('kinetic-split');
    const walker = document.createTreeWalker(visual, NodeFilter.SHOW_TEXT, {
      acceptNode: node => node.parentElement.closest('.sr-only') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    const textNodes = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode);
    const glyphs = [];
    for (const node of textNodes) {
      const fragment = document.createDocumentFragment();
      for (const token of node.textContent.match(/[A-Za-z0-9][A-Za-z0-9'’.-]*|\s+|[^A-Za-z0-9\s]+/gu) || []) {
        if (/^\s+$/u.test(token)) { fragment.append(document.createTextNode(token)); continue; }
        const word = /^[A-Za-z0-9]/.test(token) ? span('kinetic-word') : null;
        const parent = word || fragment;
        for (const character of letters(token)) {
          const mask = span('kinetic-mask');
          const glyph = span('kinetic-glyph', character);
          mask.append(glyph); parent.append(mask); glyphs.push(glyph);
        }
        if (word) fragment.append(word);
      }
      node.replaceWith(fragment);
    }
    return { element, glyphs };
  }

  _number(element) {
    const finalText = element.dataset.counter !== undefined
      ? Number(element.dataset.counter).toFixed(Number(element.dataset.decimals || 0))
      : element.textContent;
    const visual = this._remember(element);
    element.classList.add('kinetic-number');
    visual.replaceChildren();
    const wheels = [];
    for (const character of letters(finalText)) {
      if (!/\d/.test(character)) { visual.append(document.createTextNode(character)); continue; }
      const digit = span('kinetic-digit');
      const value = span('kinetic-digit-value', character);
      const reel = span('kinetic-reel');
      const wheel = span('kinetic-wheel');
      const number = Number(character);
      for (const value of [(number + 3) % 10, (number + 7) % 10, (number + 1) % 10, number]) {
        wheel.append(span('kinetic-digit-face', String(value)));
      }
      reel.append(wheel); digit.append(value, reel); visual.append(digit);
      wheels.push({ value, reel, wheel });
    }
    return { element, wheels };
  }

  _rollNumbers(intro, { element, wheels }) {
    intro.fromTo(element, { rotationX: -12, scale: 0.9 }, {
      rotationX: 0, scale: 1, duration: 1.3, ease: 'back.out(1.15)',
    }, 0.18);
    wheels.forEach(({ value, reel, wheel }, i) => {
      const start = 0.24 + i * 0.095;
      const duration = 1.12 + i * 0.09;
      intro.set(value, { opacity: 0 }, 0);
      intro.set(reel, { visibility: 'visible', opacity: 1 }, 0);
      intro.fromTo(wheel, { yPercent: 0 }, { yPercent: -75, duration, ease: 'power3.out' }, start);
      intro.set(value, { opacity: 1 }, start + duration);
      intro.set(reel, { visibility: 'hidden', opacity: 0 }, start + duration);
    });
  }

  _loop(options = {}) {
    const timeline = gsap.timeline({ paused: true, repeat: -1, repeatDelay: 1.4, ...options });
    this._loops.push(timeline);
    return timeline;
  }

  _typeLoops(groups, section, offers) {
    groups.forEach(({ glyphs }, i) => {
      this._loop({ repeatDelay: 2.2 + i * 0.3 })
        .to(glyphs, { yPercent: -19, rotationX: 28, rotationZ: -3, scaleY: 1.08,
          duration: 0.46, stagger: { each: 0.055, yoyo: true, repeat: 1 }, ease: 'power2.inOut' })
        .set(glyphs, { yPercent: 0, rotationX: 0, rotationZ: 0, scaleY: 1 });
    });
    for (const element of elements(section, '.reading-number,.hundred-number')) {
      this._loop({ repeatDelay: 2.3 })
        .to(element, { y: -15, rotationZ: -2.5, scale: 1.035, duration: 0.55, ease: 'power2.inOut' })
        .to(element, { y: 0, rotationZ: 0, scale: 1, duration: 0.75, ease: 'elastic.out(1,.48)' });
    }
    if (offers.length) this._loop({ repeatDelay: 1.7 })
      .to(offers, { y: -22, rotationY: 28, rotationZ: -3, duration: 0.6,
        stagger: { each: 0.18, yoyo: true, repeat: 1 }, ease: 'sine.inOut' })
      .set(offers, { y: 0, rotationY: 0, rotationZ: 0 });
  }

  _ambientLoops(section, headings, body) {
    const accent = getComputedStyle(section).getPropertyValue('--accent').trim() || '#bcbcbc';
    // Letters stay in their resting positions: the moving layer is color and a trace.
    headings.forEach(({ element, glyphs }, index) => {
      this._mark([element], 'kinetic-diagram-node');
      this._mark([element], 'kinetic-heading');
      this._loop({ repeatDelay: 4.8 + index * 0.5 })
        .to(element, { '--kinetic-hot': 0.8, duration: 0.6, ease: 'sine.inOut' })
        .to(element, { '--kinetic-scan': '100%', duration: 2.8, ease: 'sine.inOut' })
        .to(glyphs, { color: accent, duration: 0.7,
          stagger: { amount: Math.min(1.4, glyphs.length * 0.07), yoyo: true, repeat: 1 }, ease: 'sine.inOut' }, '<')
        .set(glyphs, { clearProps: 'color' })
        .to(element, { '--kinetic-hot': 0, duration: 0.8, ease: 'sine.inOut' })
        .set(element, { '--kinetic-scan': '0%' });
    });
    const ordinary = body.filter(node => !node.classList.contains('kinetic-diagram-node')
      && !node.querySelector('.kinetic-diagram-node'));
    // Sequential emphasis follows the actual reading order and leaves the letters still.
    this._cycle(ordinary, { duration: 0.4, rest: 0.9 });
    if (!ordinary.length && !headings.length) {
      this._cycle(elements(section, '.takeaway,.subline,.hero-baseline>p'), { duration: 0.7, rest: 1.1 });
    }
  }

  _mark(nodes, className) {
    nodes.forEach(node => node.classList.add(className));
    this._restores.push(() => nodes.forEach(node => node.classList.remove(className)));
  }

  _cycle(nodes, options = {}) {
    if (!nodes.length) return;
    this._mark(nodes, 'kinetic-diagram-node');
    const loop = this._loop({ repeatDelay: (options.rest ?? 0.6) * 2.4 });
    nodes.forEach(node => {
      loop.to(node, { '--kinetic-hot': 1, duration: 0.6, ease: 'sine.inOut' })
        .to(node, { '--kinetic-scan': '100%', duration: (options.duration || 0.55) * 2.4, ease: 'sine.inOut' })
        .to(node, { '--kinetic-hot': 0, duration: 0.65, ease: 'sine.inOut' });
      const number = node.querySelector('.step-number');
      if (number) loop.fromTo(number, { scale: 1 }, { scale: 1.22, rotation: -5, duration: 0.23, yoyo: true, repeat: 1 }, '<');
      loop.set(node, { '--kinetic-scan': '0%' });
    });
  }

  _diagramLoops(section) {
    this._cycle(elements(section, '.funnel-band'), { duration: 0.44, rest: 0.5 });
    this._cycle(elements(section, '.lp-flow>li'), { duration: 0.55 });
    this._cycle(elements(section, '.metric-columns li'), { duration: 0.38, rest: 0.7 });
    this._cycle(elements(section, '.video-strip>div'), { duration: 0.8 });
    this._cycle(elements(section, '.service-route>div:not(.service-progress)'), { duration: 0.8 });
    if (section.classList.contains('s-crm')) {
      const contact = elements(section, '.crm-loop>span').filter(node => node.getClientRects().length);
      this._cycle(contact.length ? contact : elements(section, '.inline-tools>li'), { duration: 0.75 });
    }
    const network = section.querySelector('.making-network');
    if (network) {
      const nodes = elements(network, ':scope>span');
      this._cycle(nodes, { duration: 0.5, rest: 0.4 });
      this._connect(network, nodes);
    }
  }

  _connect(network, nodes) {
    const bounds = network.getBoundingClientRect();
    if (nodes.length < 2 || !bounds.width || !bounds.height) return;
    network.classList.add('kinetic-network');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('kinetic-connections');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('viewBox', `0 0 ${bounds.width} ${bounds.height}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    // offset positions ignore the introductory transforms already applied to nodes.
    const paths = [];
    for (let i = 1; i < nodes.length; i += 1) {
      const path = document.createElementNS(svg.namespaceURI, 'path');
      svg.append(path); paths.push(path);
    }
    network.prepend(svg);
    const updateGeometry = () => {
      const box = network.getBoundingClientRect();
      if (!box.width || !box.height) return;
      svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
      const points = nodes.map(node => ({
        x: node.offsetLeft + node.offsetWidth * 0.5,
        y: node.offsetTop + node.offsetHeight - 6,
      }));
      paths.forEach((path, i) => {
        const a = points[i], b = points[i + 1];
        path.setAttribute('d', `M${a.x},${a.y} L${b.x},${a.y} L${b.x},${b.y}`);
      });
    };
    updateGeometry();
    const loop = this._loop({ repeatDelay: 0.9 });
    paths.forEach(path => {
      const length = path.getTotalLength();
      gsap.set(path, { strokeDasharray: length, strokeDashoffset: length, opacity: 0 });
      loop.to(path, { opacity: 0.85, strokeDashoffset: 0, duration: 0.48, ease: 'power1.inOut' });
    });
    loop.to(paths, { opacity: 0, duration: 0.5 }, '+=0.65')
      .set(paths, { strokeDashoffset: (_, path) => path.getTotalLength() });
    let resize;
    if ('ResizeObserver' in window) {
      let size = `${bounds.width}:${bounds.height}`;
      resize = new ResizeObserver(() => {
        const box = network.getBoundingClientRect();
        const next = `${box.width}:${box.height}`;
        if (next === size || this.section?.contains(network) !== true) return;
        size = next;
        loop.pause(0);
        updateGeometry();
        paths.forEach(path => {
          path.style.strokeDasharray = String(path.getTotalLength());
          path.style.strokeDashoffset = String(path.getTotalLength());
          path.style.opacity = '0';
        });
        loop.invalidate();
        this._syncPlay();
      });
      resize.observe(network);
    }
    this._restores.push(() => { resize?.disconnect(); svg.remove(); network.classList.remove('kinetic-network'); });
  }

  _syncPlay() {
    if (!this.section) return;
    const paused = !this.enabled || this.suspended || document.hidden || this._offscreen;
    this.section.classList.toggle('kinetic-paused', paused);
    this._intro?.paused(paused);
    this._loops.forEach(loop => loop.paused(paused || !this._introComplete));
  }

  setMotion(enabled) {
    if (this.disposed) return;
    const next = Boolean(enabled);
    if (next === this.motion) { this._syncPlay(); return; }
    this.motion = next;
    if (this.section) this.activate(this.section, this.index);
  }

  setSuspended(suspended) {
    this.suspended = Boolean(suspended);
    this._syncPlay();
  }

  _release() {
    if (this.section) this._observer?.unobserve(this.section);
    this._context?.revert();
    this._context = null;
    this._intro = null;
    this._loops = [];
    this._introComplete = false;
    for (const restore of this._restores.reverse()) restore();
    this._restores = [];
    if (this.section) {
      this.section.classList.remove('kinetic-active', 'kinetic-paused');
      delete this.section.dataset.kineticLoops;
      this.section.dataset.kineticPhase = 'idle';
    }
  }

  dispose() {
    if (this.disposed) return;
    this._release();
    this._observer?.disconnect();
    document.removeEventListener('visibilitychange', this._visibility);
    this._reduce.removeEventListener('change', this._preference);
    this.sections.forEach(section => {
      section.classList.remove('kinetic-ready');
      delete section.dataset.kineticPhase;
    });
    this.section = null;
    this.disposed = true;
  }
}
