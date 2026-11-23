type PhotoDetails = { title:string; author:string; authorUrl?:string; sourceUrl?:string; width:number; height:number; local:boolean };

export function mountPhotoDetails(root: HTMLElement) {
    const title = root.querySelector<HTMLElement>('#photo-title')!;
    const author = root.querySelector<HTMLButtonElement>('#author')!;
    const source = root.querySelector<HTMLButtonElement>('#source')!;
    const local = root.querySelector<HTMLElement>('#local-origin')!;
    const label = root.querySelector<HTMLElement>('#credit-label')!;
    const separator = root.querySelector<HTMLElement>('#source-separator')!;
    const dimensions = root.querySelector<HTMLElement>('#dimensions')!;
    return (photo: PhotoDetails) => {
        title.textContent = photo.title.trim() || (photo.local ? '未命名文件' : '未命名作品');
        title.title = photo.title;
        label.textContent = photo.local ? '文件夹' : '摄影';
        author.textContent = photo.author;
        author.title = photo.author;
        author.setAttribute('aria-label',`查看摄影师 ${photo.author} 的主页`);
        author.disabled = !photo.authorUrl;
        author.classList.toggle('hidden',photo.local);
        local.textContent = photo.author;
        local.title = photo.author;
        local.classList.toggle('hidden',!photo.local);
        source.classList.toggle('hidden',photo.local);
        source.disabled = !photo.sourceUrl;
        separator.classList.toggle('hidden',photo.local);
        dimensions.textContent = `${photo.width} × ${photo.height} px`;
    };
}
