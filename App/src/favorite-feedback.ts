import { animate,feedbackSpring,feedbackEase,motionEnabled } from './ui-motion.ts';
type Effect={controls:ReturnType<typeof animate>[];layer?:HTMLElement};
const effects=new WeakMap<SVGElement,Effect>();
export function stopFavoriteFeedback(button:HTMLElement){
    const icon=button.querySelector<SVGElement>('svg');if(!icon)return;
    const effect=effects.get(icon);if(effect){for(const control of effect.controls){try{control.cancel();}catch{}}effect.layer?.remove();effects.delete(icon);}delete icon.dataset.favoriteFeedback;icon.style.removeProperty('transform');
}
export function favoriteFeedback(button:HTMLElement,enabled:boolean,run=animate){
    try {
    const icon=button.querySelector<SVGElement>('svg');if(!icon)return;
    const current=getComputedStyle(icon).transform;stopFavoriteFeedback(button);
    if(!motionEnabled())return;
    const effect:Effect={controls:[]};effects.set(icon,effect);icon.dataset.favoriteFeedback=enabled?'added':'removed';
    effect.controls.push(run(icon,{transform:[current==='none'?(enabled?'scale(.65) rotate(-18deg)':'scale(.88)'):current,'scale(1) rotate(0deg)']},enabled?feedbackSpring:{duration:.18,ease:feedbackEase}));
    if(enabled){
        const layer=document.createElement('span');layer.className='favorite-burst';layer.setAttribute('aria-hidden','true');
        const rect=icon.getBoundingClientRect(),parent=button.getBoundingClientRect();layer.style.left=`${rect.left-parent.left+rect.width/2}px`;layer.style.top=`${rect.top-parent.top+rect.height/2}px`;
        const ring=document.createElement('span');ring.className='favorite-burst-ring';layer.append(ring);button.append(layer);effect.layer=layer;
        effect.controls.push(run(ring,{transform:['scale(.65)','scale(1.8)'],opacity:[.85,0]},{duration:.38,ease:feedbackEase}));
        for(const [x,y] of [[0,-24],[21,-12],[21,12],[0,24],[-21,12],[-21,-12]]){
            const spark=document.createElement('i');spark.className='favorite-spark';const angle=Math.atan2(y,x)*180/Math.PI;layer.append(spark);
            effect.controls.push(run(spark,{transform:[`rotate(${angle}deg) scale(.4)`,`translate(${x}px,${y}px) rotate(${angle}deg) scale(.6)`],opacity:[1,0]},{duration:.38,ease:feedbackEase}));
        }
    }
    void Promise.all(effect.controls.map(control=>Promise.resolve(control))).then(()=>{if(effects.get(icon)!==effect)return;effect.layer?.remove();icon.style.removeProperty('transform');delete icon.dataset.favoriteFeedback;effects.delete(icon);}).catch(()=>stopFavoriteFeedback(button));
    }catch{stopFavoriteFeedback(button);}
}
