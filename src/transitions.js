import {gsap} from 'gsap';

/** Two opaque passes give each scene a deliberate cut, with no flashing. */
export class SceneTransition {
  constructor() {
    this.root = document.createElement('div');
    this.root.className = 'scene-cut';
    this.root.setAttribute('aria-hidden', 'true');
    this.root.innerHTML = '<div class="cut-plane cut-black"></div><div class="cut-plane cut-red"></div><div class="cut-line"></div><div class="cyber-veil"></div>';
    document.body.append(this.root);
    this.planes = [...this.root.querySelectorAll('.cut-plane')];
    this.line = this.root.querySelector('.cut-line');
    this.veil = this.root.querySelector('.cyber-veil');
    this.fadeTargets = [];
    this.field = null;
    this.fieldState = { focus: 0 };
    this.timeline = null;
    this.pendingSwap = null;
    this.pendingComplete = null;
    this.busy = false;
    this.root.dataset.phase = 'idle';
    this.reset();
  }
  reset() {
    gsap.set(this.planes, {xPercent:-130, skewX:-12});
    gsap.set(this.line, {scaleY:0, autoAlpha:0});
    gsap.set(this.veil, {opacity:0});
    if(this.fadeTargets.length)gsap.set(this.fadeTargets,{clearProps:'opacity'});
    this.fadeTargets=[];
    this.fieldState.focus=0;
    this.field?.(0);
    this.field=null;
    this.root.classList.remove('is-cutting');
    this.root.dataset.phase = 'idle';
  }
  run(direction, swap, complete, options={}) {
    this.finish();
    this.busy = true;
    this.pendingSwap = swap;
    this.pendingComplete = complete;
    this.root.classList.add('is-cutting');
    this.root.dataset.phase = 'closing';
    this.root.dataset.style=options.style||'cut';
    if(options.style==='cyber'){
      this.runCyber(options);
      return;
    }
    const sign = direction >= 0 ? 1 : -1;
    gsap.set(this.planes, {xPercent:-130*sign,skewX:-12*sign});
    this.timeline = gsap.timeline({onComplete:()=>{
      this.timeline = null;
      this.busy = false;
      this.reset();
      const callback=this.pendingComplete;
      this.pendingComplete=null;
      callback?.();
    }});
    this.timeline
      .to(this.planes[0],{xPercent:0,duration:.28,ease:'power3.inOut'},0)
      .to(this.planes[1],{xPercent:0,duration:.3,ease:'power3.inOut'},.035)
      .set(this.line,{autoAlpha:.55},.22)
      .to(this.line,{scaleY:1,duration:.22,ease:'power3.out'},.22)
      .call(()=>{
        this.root.dataset.phase='opening';
        const callback=this.pendingSwap;
        this.pendingSwap=null;
        callback?.();
      },[],.34)
      .to(this.line,{autoAlpha:0,duration:.16},.38)
      .to(this.planes[0],{xPercent:130*sign,duration:.43,ease:'power3.inOut'},.38)
      .to(this.planes[1],{xPercent:130*sign,duration:.49,ease:'power3.inOut'},.42);
  }
  runCyber({from,to,field}){
    this.field=field;
    this.fadeTargets=[...new Set([from,to].filter(Boolean))];
    this.timeline=gsap.timeline({onComplete:()=>{
      this.timeline=null;
      this.busy=false;
      this.reset();
      const callback=this.pendingComplete;
      this.pendingComplete=null;
      callback?.();
    }});
    if(from)this.timeline.to(from,{opacity:0,duration:.42,ease:'sine.inOut'},0);
    this.timeline
      .to(this.fieldState,{focus:1,duration:.68,ease:'sine.inOut',onUpdate:()=>this.field?.(this.fieldState.focus)},0)
      .to(this.veil,{opacity:1,duration:.5,ease:'sine.inOut'},.18)
      .call(()=>{
        this.root.dataset.phase='opening';
        const callback=this.pendingSwap;
        this.pendingSwap=null;
        callback?.();
        if(to)gsap.set(to,{opacity:0});
      },[],.69)
      .to(this.veil,{opacity:0,duration:.9,ease:'sine.inOut'},.72)
      .to(this.fieldState,{focus:0,duration:1,ease:'power2.out',onUpdate:()=>this.field?.(this.fieldState.focus)},.72);
    if(to)this.timeline.to(to,{opacity:1,duration:.65,ease:'sine.out'},.77);
  }
  finish() {
    this.timeline?.kill();
    this.timeline=null;
    const swap=this.pendingSwap;
    const complete=this.pendingComplete;
    this.pendingSwap=null;
    this.pendingComplete=null;
    this.busy=false;
    this.reset();
    swap?.();
    complete?.();
  }
  dispose() {
    this.finish();
    this.root.remove();
  }
}
