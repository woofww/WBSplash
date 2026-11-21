// Only legacy collections without a saved cover need a metadata request.
export function mountCollectionCovers(root:HTMLElement, resolve:(id:string)=>Promise<string>, ready:(card:HTMLElement,url:string)=>void) {
    let disposed=false, active=0;
    const queue:HTMLElement[]=[];
    const observer=new IntersectionObserver(entries=>{
        for (const entry of entries) {
            const card=entry.target as HTMLElement;
            if (entry.isIntersecting && !card.dataset.coverPending) {
                card.dataset.coverPending='true';queue.push(card);observer.unobserve(card);
            }
        }
        pump();
    },{root,rootMargin:'80px 0px'});
    function pump() {
        while(!disposed && active<3 && queue.length) {
            const card=queue.shift()!;
            if(!root.contains(card))continue;
            active++;
            void resolve(card.dataset.group!).then(url=>{if(!disposed && root.contains(card))ready(card,url);})
                .catch(()=>{if(!disposed) card.dataset.coverError='true';})
                .finally(()=>{active--;pump();});
        }
    }
    for(const card of root.querySelectorAll<HTMLElement>('[data-needs-cover]'))observer.observe(card);
    return ()=>{disposed=true;observer.disconnect();queue.length=0;};
}
