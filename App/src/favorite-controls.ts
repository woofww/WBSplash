import {createFavorites,heart} from './favorites';
import {favoriteFeedback,stopFavoriteFeedback} from './favorite-feedback';
import type {Photo} from './types';
import {watchMotionPreference} from './ui-motion';
type Context={api:Window['desktop'];currentPhoto:()=>Photo|undefined;isPreviewOpen:()=>boolean;status:(message:string,error?:boolean)=>void;onChanged:()=>void};
export function mountFavoriteControls(context:Context){
    const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
    const errorText=(error:unknown)=>String(error instanceof Error?error.message:error);
    document.querySelector('nav')!.insertAdjacentHTML('beforeend','<button id="favorites" class="tab">收藏</button>');
    document.querySelector('.photo-actions')!.insertAdjacentHTML('afterbegin',`<button id="favorite-photo" class="quiet" aria-pressed="false">${heart}<span>收藏</span></button>`);
    const store=createFavorites(context.api,refreshButtons);
    const stopEffects=()=>{for(const button of document.querySelectorAll<HTMLElement>('.favorite-toggle,#favorite-photo'))stopFavoriteFeedback(button);};
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stopEffects();});
    document.getElementById('preview')!.addEventListener('close',stopEffects);
    watchMotionPreference(stopEffects);
    void store.ready.catch(error=>context.status(errorText(error),true));
    function refreshButtons(){
        for(const button of document.querySelectorAll<HTMLButtonElement>('[data-favorite-id]')){const id=button.dataset.favoriteId!;const enabled=store.has(id);button.setAttribute('aria-pressed',String(enabled));button.setAttribute('aria-label',enabled?'取消收藏':'收藏照片');button.title=enabled?'取消收藏':'收藏照片';button.disabled=store.busy(id);}
        const button=$<HTMLButtonElement>('favorite-photo'),photo=context.currentPhoto();
        if(button){if(button.dataset.photoId!==photo?.id){stopFavoriteFeedback(button);button.dataset.photoId=photo?.id||'';}const enabled=!!photo&&store.has(photo.id);button.disabled=!photo||store.busy(photo.id);button.setAttribute('aria-pressed',String(enabled));button.querySelector('span')!.textContent=enabled?'已收藏':'收藏';button.setAttribute('aria-label',enabled?'取消收藏':'收藏照片');}
    }
    async function toggle(photo:Photo,animate=true){
        const buttons=()=>[...document.querySelectorAll<HTMLElement>('[data-favorite-id]')].filter(button=>button.dataset.favoriteId===photo.id).concat(context.isPreviewOpen()&&context.currentPhoto()?.id===photo.id?[$('favorite-photo')]:[]);
        for(const button of buttons())stopFavoriteFeedback(button);
        try {
            const enabled=await store.toggle(photo);if(enabled===undefined)return;
            if(animate)for(const button of buttons())favoriteFeedback(button,enabled);
            const message=enabled?'已加入收藏':'已取消收藏';context.status(message);
            if(context.isPreviewOpen()&&context.currentPhoto()?.id===photo.id)$('save-status').textContent=message;
            context.onChanged();
        }catch(error){if(context.isPreviewOpen()&&context.currentPhoto()?.id===photo.id)$('save-status').textContent=errorText(error);else context.status(errorText(error),true);}
    }
    $('favorite-photo').onclick=event=>{const photo=context.currentPhoto();if(photo)void toggle(photo,event.detail!==0);};
    return {store,refreshButtons,toggle};
}
