import { animate } from 'motion/mini';
import { spring } from 'motion-dom';
export { animate, spring };
export type MotionPreference = 'system' | 'full' | 'compact';
export type MotionLevel = 'full' | 'compact' | 'off';
// The preference lives on <html data-motion-preference> (written by appearance.ts),
// so this module stays decoupled from settings persistence.
function motionPreference(): MotionPreference {
    const value = document.documentElement.dataset.motionPreference;
    return value === 'full' || value === 'compact' ? value : 'system';
}
// full: choreographed motion. compact: fades only (grid/tab skip transform work).
// off: no animation. 'system' follows the OS reduced-motion setting; an explicit
// 'full' choice by the user overrides it.
export function motionLevel(): MotionLevel {
    if (document.hidden) return 'off';
    const preference = motionPreference();
    if (preference === 'compact') return 'compact';
    if (preference === 'full') return 'full';
    const reduced = document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    return reduced ? 'off' : 'full';
}
export function motionEnabled() { return motionLevel() === 'full'; }
export const feedbackSpring={type:spring,duration:.35,bounce:.3};
export const feedbackEase=[.23,1,.32,1] as const;
export function watchMotionPreference(cancel:()=>void){
    const media=matchMedia('(prefers-reduced-motion: reduce)');
    const update=()=>{cancel();};
    media.addEventListener('change',update);
    new MutationObserver(update).observe(document.documentElement,{attributes:true,attributeFilter:['data-motion','data-motion-preference']});
}
export function mountDiscoveryFeedback(root:HTMLElement){
    const active=new Map<HTMLElement,ReturnType<typeof animate>>();let pointer=false;
    const clear=()=>{for(const [element,control] of active){try{control.cancel();}catch{}element.style.removeProperty('transform');}active.clear();};
    root.addEventListener('pointerdown',event=>{pointer=event.button===0;});
    root.addEventListener('keydown',()=>{pointer=false;});
    root.addEventListener('change',event=>{
        const input=event.target;if(!(input instanceof HTMLInputElement)||!input.checked||!pointer||!motionEnabled())return;
        pointer=false;const chip=input.nextElementSibling as HTMLElement|null;if(!chip)return;
        clear();try{const control=animate(chip,{transform:['scale(.94)','scale(1)']},{...feedbackSpring,duration:.26,bounce:.2});active.set(chip,control);
        void control.then(()=>{if(active.get(chip)===control){active.delete(chip);chip.style.removeProperty('transform');}}).catch(clear);}catch{clear();}
    });
    root.closest('dialog')?.addEventListener('close',clear);
    watchMotionPreference(clear);
    document.addEventListener('visibilitychange',()=>{pointer=false;if(document.hidden)clear();});
}
