export type PhotoInfo = {camera?:string|null; location?:string|null; focalLength?:number|null; aperture?:number|null; exposureTime?:string|null; iso?:number|null};
export function photoInfoRows(info: PhotoInfo): [string,string][] {
    const rows: [string,string][] = [];
    const number = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
    const format = (value: number) => new Intl.NumberFormat('en-US',{maximumFractionDigits:2,useGrouping:false}).format(value);
    if (info.camera?.trim()) rows.push(['相机',info.camera]);
    if (number(info.focalLength)) rows.push(['焦距',`${format(info.focalLength)} mm`]);
    if (number(info.aperture)) rows.push(['光圈',`f/${format(info.aperture)}`]);
    const match = info.exposureTime?.trim().match(/^(\d+(?:\.\d+)?)(?:\/(\d+(?:\.\d+)?))?$/);
    if (match) {
        const numerator=Number(match[1]),denominator=match[2]===undefined?1:Number(match[2]),seconds=numerator/denominator;
        if (number(numerator) && number(denominator) && number(seconds)) {
            if (match[2]!==undefined) rows.push(['快门',`${match[1]}/${match[2]} s`]);
            else if (seconds>=1) rows.push(['快门',`${format(seconds)} s`]);
            else { const inverse=1/seconds,rounded=Math.round(inverse); if(number(inverse)) rows.push(['快门',`${Math.abs(inverse-rounded)<.000001?'':'≈ '}1/${rounded} s`]); }
        }
    }
    if (number(info.iso) && Number.isInteger(info.iso)) rows.push(['ISO',String(info.iso)]);
    if (info.location?.trim()) rows.push(['拍摄地',info.location]);
    return rows;
}

export function mountPhotoInfo(root: HTMLDetailsElement, read: (id:string)=>Promise<PhotoInfo>, layout:()=>void) {
    const body=root.querySelector<HTMLElement>('#photo-info-body')!;
    const summary=root.querySelector<HTMLElement>('#photo-info-summary')!;
    let current:string|undefined,generation=0,busy=false,loaded=false;
    const active=(token:number)=>token===generation && !!root.closest<HTMLDialogElement>('dialog')?.open;
    async function load() {
        if (!root.open || !current || busy || loaded) return;
        const token=generation;busy=true;body.replaceChildren();
        const status=document.createElement('p');status.setAttribute('role','status');status.textContent='正在读取拍摄信息…';body.append(status);
        try {
            const info=await read(current);
            if (!active(token)) return;
            loaded=true;body.replaceChildren();const rows=photoInfoRows(info);
            summary.textContent=info.camera || (rows.length?'公开拍摄信息':'暂无公开参数');
            if (rows.length) {
                const list=document.createElement('dl');list.className='photo-info-list';
                for(const [name,value] of rows){const item=document.createElement('div'),term=document.createElement('dt'),definition=document.createElement('dd');term.textContent=name;definition.textContent=value;definition.title=value;item.append(term,definition);list.append(item);}
                body.append(list);const note=document.createElement('p');note.className='photo-info-note';note.textContent='来自摄影师在 Unsplash 公开的资料，仅作拍摄参考。';body.append(note);
            } else {status.textContent='摄影师未公开这张照片的拍摄参数。';body.append(status);}
        } catch {
            if (!active(token)) return;
            status.textContent='拍摄信息暂时无法读取，照片仍可正常浏览。';
            const retry=document.createElement('button');retry.type='button';retry.className='text photo-info-retry';retry.textContent='重试';retry.onclick=()=>{void load();};body.append(retry);
        } finally {if(token===generation)busy=false;}
    }
    root.ontoggle=()=>{layout();if(root.open)void load();};
    return (id:string,local:boolean)=>{
        generation++;current=local?undefined:id;busy=false;loaded=false;root.open=false;root.classList.toggle('hidden',local);body.replaceChildren();summary.textContent='相机与曝光参数';
    };
}
