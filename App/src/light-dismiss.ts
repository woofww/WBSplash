export function mountLightDismiss() {
    let pressed:HTMLDialogElement|null=null;
    const outside=(dialog:HTMLDialogElement,event:MouseEvent)=>{
        const rect=dialog.getBoundingClientRect();
        return event.clientX<rect.left || event.clientX>rect.right || event.clientY<rect.top || event.clientY>rect.bottom;
    };
    document.addEventListener('pointerdown',event=>{
        pressed=event.button===0 && event.target instanceof HTMLDialogElement && event.target.matches('.sheet[open]') && outside(event.target,event) ? event.target : null;
    });
    document.addEventListener('pointercancel',()=>{pressed=null;});
    document.addEventListener('click',event=>{
        const dialog=pressed;pressed=null;
        if(dialog && event.target===dialog && dialog.open && outside(dialog,event))dialog.close();
    });
}
