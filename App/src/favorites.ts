export function createFavorites<T extends {id:string}>(api:{favoriteIds():Promise<string[]>;setFavorite(photo:T,enabled:boolean):Promise<string[]>},changed:()=>void) {
    let ids=new Set<string>(),available=false,revision=0,readGeneration=0;
    const pending=new Set<string>();
    let queue=Promise.resolve();
    async function read(){const generation=++readGeneration,token=revision;try{const values=await api.favoriteIds();if(generation===readGeneration&&token===revision){ids=new Set(values);available=true;changed();}}catch(error){if(generation===readGeneration)throw error;}}
    const ready=read();
    // The caller reports an unreadable collection; do not turn it into an empty writable one.
    void ready.catch(()=>changed());
    return {
        ready,
        has:(id:string)=>ids.has(id),
        busy:(id:string)=>!available||pending.has(id),
        async toggle(photo:T) {
            if(!available)await ready;
            if(!available)throw Error('收藏尚未读取，请在收藏页重试');
            if(pending.has(photo.id))return;
            pending.add(photo.id);changed();
            const operation=queue.then(async()=>{const enabled=!ids.has(photo.id);ids=new Set(await api.setFavorite(photo,enabled));revision++;return enabled;});
            queue=operation.then(()=>{},()=>{});
            try{return await operation;}finally{pending.delete(photo.id);changed();}
        },
        async refresh(){await queue;await read();}
    };
}
export const heart='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20 3.8 12a5.1 5.1 0 0 1 7.2-7.2L12 6l1-1.2a5.1 5.1 0 0 1 7.2 7.2Z"/></svg>';
