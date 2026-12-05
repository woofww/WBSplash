// Included only in builds with the native-smoke Cargo feature; uses an isolated profile and Pictures folder.
(async () => {
    const checks = [];
    const motionProfile = {};
    const wait = async (fn) => {
        for (let i = 0; i < 600; i++) { if (fn()) return; await new Promise(resolve => setTimeout(resolve, 50)); }
        const preview=document.getElementById('preview'),image=document.getElementById('large');
        throw Error(`Timed out waiting for the renderer: ${JSON.stringify({lastCheck:checks.at(-1),preview:preview?.open,closing:preview?.dataset.closing,opacity:image?.style.opacity,animations:image?.getAnimations().map(animation=>({state:animation.playState,time:animation.currentTime})),preferences:document.getElementById('preferences')?.open})}`);
    };
    const assert = (condition, message) => { if (!condition) throw Error(message); checks.push(message); };
    const waitForThemeRefresh = async (fn) => {
        for (let i = 0; i < 75; i++) {
            window.dispatchEvent(new Event('focus'));
            for (let j = 0; j < 8; j++) { if (fn()) return; await new Promise(resolve => setTimeout(resolve, 50)); }
        }
        return wait(fn);
    };
    // WebView2 can deliver a late resize after the window size already
    // reports its target; geometry baselines must wait for the target rect
    // to hold still across two consecutive frames instead of trusting one.
    const stableRect = async (el) => {
        let previous = '', stable = 0;
        const deadline = Date.now() + 10000;
        while (Date.now() < deadline) {
            await new Promise(requestAnimationFrame);
            const r = el.getBoundingClientRect();
            const key = [r.left, r.top, r.width, r.height].map(v => Math.round(v * 100) / 100).join(',');
            stable = key === previous ? stable + 1 : 0;
            previous = key;
            if (stable >= 1) return r;
        }
        throw Error(`Rect did not stabilize for ${el.id || el.className}: ${previous}`);
    };
    // Drag paints are frame-scheduled; poll until the displacement lands
    // instead of assuming a single animation frame was enough on a slow CI.
    const waitTopDelta = async (el, baseTop, expected, label) => {
        let actual = Number.NaN;
        try { await wait(() => { actual = el.getBoundingClientRect().top - baseTop; return Math.abs(actual - expected) < 1; }); }
        catch { throw Error(`${label}: expected top delta ${expected}px, actual ${actual}px (baseTop ${baseTop})`); }
        return actual;
    };
    try {
        await wait(() => window.desktop && document.getElementById('local'));
        // Keep the ten-second startup network check from racing the isolated manual updater test.
        document.getElementById('auto-update').checked = false;
        assert(localStorage.getItem('wbsplash.seenRelease') === null, 'test WebView has an independent fresh release state');
        await wait(() => document.getElementById('whats-new')?.open);
        assert(document.getElementById('release-title').textContent.trim().length > 0 && document.querySelectorAll('#release-highlights li').length >= 3, 'new release postcard shows bundled highlights');
        assert(document.getElementById('release-title').textContent==='风景住进菜单栏。' && document.querySelector('.release-motion-window') && document.querySelector('.release-key') && document.querySelector('.release-photo-note') && document.querySelectorAll('#release-highlights li').length===3, 'release postcard has its current title, keyboard-and-motion artwork and three bundled highlights');
        const releaseCard=document.getElementById('whats-new');
        const modeBeforeCard=document.documentElement.dataset.motion;
        document.documentElement.dataset.motion='reduced';
        assert(getComputedStyle(document.querySelector('.release-window')).transitionDuration==='0s','release artwork respects the native reduced-motion preference');
        document.documentElement.dataset.motion=modeBeforeCard;
        assert(document.getElementById('start-release').getBoundingClientRect().bottom<=releaseCard.getBoundingClientRect().bottom-12,'five concise highlights keep the main release action visible in the default small window');
        document.getElementById('start-release').click();
        await wait(() => !document.getElementById('whats-new').open);
        // The first-run guide queues behind the postcard; in smoke mode it
        // must stay closed (its modal blocks hover checks). Dismiss it if a
        // build ever lets it through, then prove no modal is left open.
        await new Promise(resolve => setTimeout(resolve, 400));
        const onboarding = document.getElementById('onboarding');
        if (onboarding?.open) { document.getElementById('guide-skip').click(); await wait(() => !onboarding.open); }
        assert(!onboarding?.open && !document.querySelector('dialog[open]'), 'first-run guide stays closed during native smoke');
        const firstReleaseVersion = await window.desktop.updateVersion();
        await wait(() => localStorage.getItem('wbsplash.seenRelease') === firstReleaseVersion);
        assert(localStorage.getItem('wbsplash.seenRelease') === firstReleaseVersion, 'closing the postcard records the seen version');
        assert(!await window.desktop.connection().then(c => c.configured), 'isolated profile starts without a key');
        let noSavedFolder = false;
        try { await window.desktop.openSavedFolder(); } catch { noSavedFolder = true; }
        assert(noSavedFolder, 'native folder action refuses to open a path before a successful save');
        {
            const root=document.documentElement;
            const initial=await window.desktop.theme();
            assert(initial.preferences.mode==='system' && initial.preferences.glass && !initial.preferences.highContrast,'fresh native appearance defaults follow the system with glass enabled');
            const changed=await window.desktop.setAppearance({mode:'dark',glass:false,highContrast:true});
            assert(changed.dark && changed.contrast && changed.material==='solid' && changed.materialReason==='disabled','native dark high contrast clears native material when glass is off');
            assert((await window.desktop.theme()).preferences.mode==='dark','native appearance preference survives a subsequent IPC read');
            let rejected=false;
            try {await window.desktop.setAppearance({mode:'sepia',glass:true,highContrast:false});}catch{rejected=true;}
            assert(rejected && (await window.desktop.theme()).preferences.mode==='dark','invalid appearance is rejected without replacing stored preferences');
            await window.desktop.setAppearance(initial.preferences);
            document.getElementById('settings').click();
            await wait(()=>document.getElementById('preferences').open && !document.getElementById('appearance-glass').disabled);
            const choose=async(mode)=>{
                document.querySelector(`input[name="appearance-mode"][value="${mode}"]`).click();
                await wait(()=>!document.getElementById('appearance-glass').disabled && document.querySelector(`input[name="appearance-mode"][value="${mode}"]`).checked && root.dataset.theme===(mode==='system'?root.dataset.theme:mode));
            };
            await choose('light');
            assert(root.dataset.theme==='light' && getComputedStyle(root).colorScheme==='light','light setting updates the actual WebView and native controls');
            await wait(()=>getComputedStyle(document.getElementById('forget')).backgroundColor==='rgb(255, 255, 255)');
            assert(getComputedStyle(document.getElementById('forget')).color==='rgb(66, 66, 66)','light secondary buttons resolve to a readable light surface and dark text');
            assert(getComputedStyle(document.getElementById('appearance-glass')).appearance==='none' && getComputedStyle(document.getElementById('appearance-glass'),'::before').content!=='none','appearance switches render a track and thumb while keeping native input semantics');
            await choose('dark');
            assert(root.dataset.theme==='dark' && getComputedStyle(root).colorScheme==='dark','dark setting updates the actual WebView and native controls');
            if(!initial.reducedMotion && !matchMedia('(prefers-reduced-motion: reduce)').matches && !matchMedia('(forced-colors: active)').matches && !matchMedia('(prefers-contrast: more)').matches){
                const surface=document.getElementById('preferences');
                getComputedStyle(surface).backgroundColor;
                assert(root.dataset.themeTransition==='true' && surface.getAnimations().some(animation=>animation.transitionProperty==='background-color'),'normal theme changes create a real color transition on the settings surface');
                await wait(()=>!root.hasAttribute('data-theme-transition'));
                assert(getComputedStyle(surface).backgroundColor==='rgb(41, 41, 41)','theme transition settles to the exact existing dark palette');
            }else assert(!root.hasAttribute('data-theme-transition'),'system accessibility preference bypasses the theme transition');
            document.getElementById('appearance-contrast').click();
            await wait(()=>!document.getElementById('appearance-contrast').disabled && root.dataset.contrast==='high');
            assert(root.dataset.material==='solid' && getComputedStyle(document.querySelector('.toolbar')).backgroundColor==='rgb(0, 0, 0)' && getComputedStyle(document.getElementById('preferences')).color==='rgb(255, 255, 255)','high contrast renders black surfaces and white text, with native glass paused');
            assert(!root.hasAttribute('data-theme-transition'),'high contrast applies immediately without interpolating its palette');
            const luminance=color=>{const c=color.match(/[\d.]+/g).slice(0,3).map(v=>Number(v)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return c[0]*.2126+c[1]*.7152+c[2]*.0722;};
            const ratio=(a,b)=>{const values=[luminance(a),luminance(b)].sort((a,b)=>b-a);return (values[0]+.05)/(values[1]+.05);};
            const hintStyle=getComputedStyle(document.getElementById('contrast-hint'));
            const primaryStyle=getComputedStyle(document.getElementById('connect'));
            assert(ratio(hintStyle.color,'rgb(0,0,0)')>=7 && ratio(primaryStyle.color,primaryStyle.backgroundColor)>=7,`actual high contrast secondary text and primary button exceed 7:1 (${hintStyle.color}; ${primaryStyle.color} on ${primaryStyle.backgroundColor})`);
            const platform=root.dataset.platform;
            root.dataset.platform='macos';
            assert(getComputedStyle(root).backgroundColor==='rgb(0, 0, 0)' && getComputedStyle(document.getElementById('preferences')).backgroundColor==='rgb(0, 0, 0)' && getComputedStyle(root).getPropertyValue('--muted').trim()==='#d6d6d6','macOS selectors preserve the black high contrast palette instead of overriding it with the regular dark surface');
            root.dataset.platform=platform;
            const visible=document.querySelector('input[name="appearance-mode"]');
            visible.focus();
            assert(document.activeElement===visible && visible.labels.length===1,'theme radios retain native labels and keyboard focus');
            await choose('light');
            assert(root.dataset.contrast==='normal' && (await window.desktop.theme()).preferences.highContrast,'high contrast preference is remembered but inactive in light mode');
            document.getElementById('appearance-glass').click();
            await wait(()=>!document.getElementById('appearance-glass').disabled && root.dataset.material==='solid');
            assert(getComputedStyle(document.querySelector('.toolbar')).backdropFilter==='none','glass toggle removes toolbar blur as well as native material');
            await choose('system');
            assert((await window.desktop.theme()).preferences.mode==='system','system mode restores native system theme following');
            const nativeTheme=window.desktop.theme;
            window.desktop.theme=async()=>({...await nativeTheme(),dark:false,contrast:false,material:'solid'});
            await waitForThemeRefresh(()=>root.dataset.theme==='light');
            window.desktop.theme=async()=>({...await nativeTheme(),dark:true,contrast:true,material:'solid'});
            await waitForThemeRefresh(()=>root.dataset.theme==='dark' && root.dataset.contrast==='high');
            assert(document.querySelector('input[name="appearance-mode"][value="system"]').checked,'simulated system light and dark changes update the UI without replacing the follow-system preference');
            window.desktop.theme=nativeTheme;
            document.getElementById('close-settings').click();
            await wait(()=>!document.getElementById('preferences').open);
            await window.desktop.setAppearance(initial.preferences);
            // Re-enter the UI path so the final preferences and DOM agree.
            await waitForThemeRefresh(()=>root.dataset.contrast==='normal');
        }
        document.getElementById('local').click();
        await wait(() => document.querySelectorAll('#grid .photo').length === 1);
        const thumb = document.querySelector('#grid img');
        await wait(() => thumb.complete && thumb.naturalWidth > 0);
        assert(thumb.src.includes('asset.localhost') || thumb.src.startsWith('asset:'), 'thumbnail loads through the scoped asset protocol');
        await wait(() => thumb.dataset.imageState === 'loaded');
        assert(thumb.dataset.imageState === 'loaded', 'viewport thumbnail scheduler completes in the real WebView');
        {
            const card=thumb.closest('.photo'), source=thumb.src;
            const hover=document.getElementById('hover-preview');
            await window.__TAURI_INTERNALS__.invoke('desktop',{operation:'smoke-focus',args:[]});
            await wait(()=>document.hasFocus());
            assert(matchMedia('(hover: hover) and (pointer: fine)').matches, 'hover test uses an active window and fine hover pointer');
            const enter=()=>card.dispatchEvent(new PointerEvent('pointerover',{bubbles:true,pointerType:'mouse'}));
            const leave=()=>card.dispatchEvent(new PointerEvent('pointerout',{bubbles:true,pointerType:'mouse',relatedTarget:document.body}));
            enter(); await new Promise(resolve=>setTimeout(resolve,600));
            assert(!hover.matches(':popover-open'), 'hover preview does not open before one second');
            leave(); await new Promise(resolve=>setTimeout(resolve,450));
            assert(!hover.matches(':popover-open'), 'leaving before one second cancels hover preview');
            await window.__TAURI_INTERNALS__.invoke('desktop',{operation:'smoke-focus',args:[]});
            await wait(()=>document.hasFocus());
            const hoverEvents=[];
            const trackHover=e=>hoverEvents.push({type:e.type,target:e.target?.id||e.target?.tagName,related:e.relatedTarget?.tagName});
            for(const type of ['scroll','blur','resize','pointerout','pointerdown'])window.addEventListener(type,trackHover,true);
            enter();
            try {await wait(()=>hover.matches(':popover-open'));}
            catch(error){throw Error(`Hover did not open: focus=${document.hasFocus()} hidden=${document.hidden} loaded=${card.querySelector('img')?.dataset.imageState} connected=${card.isConnected} dialogs=${document.querySelectorAll('dialog[open]').length} events=${JSON.stringify(hoverEvents)}`);}
            finally{for(const type of ['scroll','blur','resize','pointerout','pointerdown'])window.removeEventListener(type,trackHover,true);}
            assert(hover.querySelector('img').src===source && getComputedStyle(hover).pointerEvents==='none' && !document.getElementById('preview').open, 'one-second hover enlarges the existing thumbnail without a new full-size request or modal');
            window.dispatchEvent(new Event('scroll'));
            assert(!hover.matches(':popover-open'), 'scrolling immediately closes hover preview');
            enter(); card.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'mouse'}));
            await new Promise(resolve=>setTimeout(resolve,1050));
            assert(!hover.matches(':popover-open'), 'pointer press cancels the pending hover preview');
        }
        const frameGaps=[];let sampleFrames=true,previousFrame;
        const localPreview=window.desktop.localPreview;let releaseLocalDetail;
        window.desktop.localPreview=id=>new Promise((resolve,reject)=>{releaseLocalDetail=()=>localPreview(id).then(resolve,reject);});
        const sample=timestamp=>{if(!sampleFrames)return;if(previousFrame!==undefined)frameGaps.push(timestamp-previousFrame);previousFrame=timestamp;requestAnimationFrame(sample);};
        requestAnimationFrame(sample);
        document.querySelector('#grid .photo').click();
        await wait(() => document.getElementById('large').style.opacity === '1');
        assert(document.getElementById('large').src===thumb.src && document.getElementById('large').naturalWidth===thumb.naturalWidth, 'clicking a loaded photo immediately reuses its decoded thumbnail before the detail response');
        const zoom = document.getElementById('large').getAnimations().find(animation => animation.effect?.getKeyframes().some(frame => 'transform' in frame));
        if (zoom) assert(zoom.effect.getKeyframes().every(frame => !('width' in frame) && !('left' in frame)), 'preview zoom uses transform instead of animating layout');
        if(zoom)await zoom.finished.catch(()=>{});
        sampleFrames=false;
        const sortedGaps=[...frameGaps].sort((a,b)=>a-b);
        motionProfile.preview={samples:frameGaps.length,medianMs:sortedGaps[Math.floor(sortedGaps.length/2)]||0,maxMs:Math.max(0,...frameGaps),over33Ms:frameGaps.filter(value=>value>33.4).length};
        motionProfile.context={focused:document.hasFocus(),hidden:document.hidden,material:document.documentElement.dataset.material};
        releaseLocalDetail();
        await wait(()=>document.getElementById('large').dataset.previewQuality==='detail');
        assert(document.getElementById('large').naturalWidth===1200,'local detail upgrades decoded pixels after the opening motion settles');
        window.desktop.localPreview=localPreview;
        const dragImage=document.getElementById('large'),capture=dragImage.setPointerCapture;
        const originalMatchMedia=window.matchMedia,originalMotion=document.documentElement.dataset.motion;
        motionProfile.environment={nativeReduced:originalMotion==='reduced',mediaReduced:originalMatchMedia.call(window,'(prefers-reduced-motion: reduce)').matches};
        let forceReduced=false;
        // Exercise both preferences without changing Windows accessibility settings.
        window.matchMedia=query=>query.replace(/\s/g,'')==='(prefers-reduced-motion:reduce)'?{matches:forceReduced}:originalMatchMedia.call(window,query);
        document.documentElement.dataset.motion='normal';
        dragImage.setPointerCapture=()=>{};
        try{
            const preview=document.getElementById('preview');
            const photoAnimation=()=>dragImage.getAnimations().find(animation=>animation.effect?.getKeyframes().some(frame=>'transform' in frame));
            document.getElementById('close-preview').click();await wait(()=>!preview.open);
            document.querySelector('#grid .photo').click();await wait(()=>!!photoAnimation());
            const opening=photoAnimation(),openingFrames=opening.effect.getKeyframes();
            const openingMatrix=new DOMMatrixReadOnly(openingFrames[0].transform);
            assert(Math.abs(openingMatrix.m11-openingMatrix.m22)<.00001 && openingFrames.every(frame=>frame.clipPath && Number(frame.opacity)===1),'photo opening uses uniform scaling and animated cropping without an extra fade');
            assert(getComputedStyle(dragImage).transitionDuration==='0s','preview image has no competing CSS opacity transition');
            opening.pause();opening.currentTime=100;
            const interruptedStyle=getComputedStyle(dragImage),interruptedTransform=interruptedStyle.transform,interruptedClip=interruptedStyle.clipPath;
            document.getElementById('close-preview').click();
            const interruptedClose=photoAnimation()?.effect.getKeyframes()[0];
            assert(interruptedClose?.transform===interruptedTransform && interruptedClose?.clipPath===interruptedClip && preview.dataset.closing==='true','closing mid-opening retains the exact current transform and crop while dismissing the controls');
            await wait(()=>!preview.open);
            assert(!preview.hasAttribute('data-closing'),'completed close clears its choreography marker');
            const sourceCard=document.querySelector('#grid .photo'),originalRect=sourceCard.getBoundingClientRect;
            sourceCard.click();await wait(()=>!!photoAnimation());
            await photoAnimation().finished.catch(()=>{});
            sourceCard.getBoundingClientRect=()=>new DOMRect(20,-300,300,187.5);
            try{
                document.getElementById('close-preview').click();
                const fade=photoAnimation()?.effect.getKeyframes();
                assert(fade?.length===2 && fade[0].transform===fade[1].transform && Number(fade[1].opacity)===0,'offscreen source closes with a stationary fade instead of flying outside the window');
                await wait(()=>!preview.open);
            }finally{sourceCard.getBoundingClientRect=originalRect;}
            sourceCard.getBoundingClientRect=()=>new DOMRect(20,-300,300,187.5);
            try{
                sourceCard.click();await wait(()=>!!photoAnimation());
                const fadeIn=photoAnimation();fadeIn.pause();fadeIn.currentTime=80;
                const alpha=Number(getComputedStyle(dragImage).opacity);
                dragImage.dispatchEvent(new PointerEvent('pointerdown',{button:0,pointerId:99,clientY:200}));
                assert(alpha>0 && alpha<1 && Math.abs(Number(getComputedStyle(dragImage).opacity)-alpha)<.001,'interrupting a fallback fade preserves its current brightness');
                dragImage.dispatchEvent(new PointerEvent('pointercancel',{pointerId:99}));
                await photoAnimation()?.finished.catch(()=>{});
                assert(getComputedStyle(dragImage).opacity==='1','cancelled fallback drag settles to full opacity');
                document.getElementById('close-preview').click();await wait(()=>!preview.open);
                sourceCard.click();await wait(()=>!!photoAnimation());
                const resizeFade=photoAnimation();resizeFade.pause();resizeFade.currentTime=80;
                dragImage.dispatchEvent(new PointerEvent('pointerdown',{button:0,pointerId:99,clientY:200}));
                window.dispatchEvent(new Event('resize'));
                assert(getComputedStyle(dragImage).opacity==='1' && getComputedStyle(dragImage).transform==='none' && getComputedStyle(dragImage).clipPath==='none','resize during a partly faded drag restores a fully visible fitted photo');
                document.getElementById('close-preview').click();await wait(()=>!preview.open);
            }finally{sourceCard.getBoundingClientRect=originalRect;}
            sourceCard.click();await wait(()=>dragImage.dataset.previewQuality==='detail');
            await Promise.all(dragImage.getAnimations().map(animation=>animation.finished.catch(()=>{})));
            const shortBaseTop=(await stableRect(dragImage)).top;
            dragImage.dispatchEvent(new PointerEvent('pointerdown',{button:0,pointerId:99,clientY:200}));
            dragImage.dispatchEvent(new PointerEvent('pointermove',{pointerId:99,clientY:260}));
            await waitTopDelta(dragImage,shortBaseTop,39,'short drag');
            const beforeRelease=dragImage.getBoundingClientRect().top;
            const releaseMatrix=new DOMMatrixReadOnly(getComputedStyle(dragImage).transform);
            dragImage.dispatchEvent(new PointerEvent('pointerup',{pointerId:99,clientY:260}));
            const returning=dragImage.getAnimations().find(animation=>animation.effect?.getKeyframes().some(frame=>'transform' in frame));
            motionProfile.shortDrag={beforeReleaseTop:beforeRelease,afterReleaseTop:dragImage.getBoundingClientRect().top,animated:!!returning};
            const startMatrix=new DOMMatrixReadOnly(returning?.effect.getKeyframes()[0].transform||'none');
            assert(!!returning && ['m11','m22','m41','m42'].every(key=>Math.abs(startMatrix[key]-releaseMatrix[key])<.01),'normal-motion short drag starts its first keyframe exactly at the dragged transform');
            if(returning)await returning.finished.catch(()=>{});
            assert(getComputedStyle(dragImage).transform==='none','short drag settles exactly to its fitted frame');
            {
                const normalWidth=innerWidth,normalHeight=innerHeight;
                await window.desktop.windowControl('maximize');
                await wait(()=>innerWidth!==normalWidth || innerHeight!==normalHeight);
                const photo=await stableRect(dragImage),controls=document.querySelector('.photo-bar').getBoundingClientRect();
                assert(photo.left>=23 && photo.right<=innerWidth-23 && photo.top>=51 && photo.bottom<=controls.top-19 && Math.abs(photo.width/photo.height-1.5)<.01,`maximized preview fills its available frame proportionally without overlapping the controls (photo ${photo.left},${photo.top} ${photo.width}x${photo.height}; controls top ${controls.top}; window ${innerWidth}x${innerHeight})`);
                if(innerWidth>=1600 && innerHeight>=900)assert(photo.width>860,'a large desktop window shows a photo wider than the old 860px cap');
                await window.desktop.windowControl('maximize');
                await wait(()=>innerWidth===normalWidth && innerHeight===normalHeight);
                await wait(()=>dragImage.getBoundingClientRect().right<=innerWidth-23);
                assert(dragImage.getBoundingClientRect().right<=innerWidth-23,'restoring a compact window refits the same decoded photo');
            }
            // A late resize can still land after the size reads restored;
            // baseline the drags below only once the rect holds still.
            const baseTop=(await stableRect(dragImage)).top;
            dragImage.dispatchEvent(new PointerEvent('pointerdown',{button:0,pointerId:99,clientY:200}));
            for(const clientY of [210,220,230,250])dragImage.dispatchEvent(new PointerEvent('pointermove',{pointerId:99,clientY}));
            assert(Math.abs(dragImage.getBoundingClientRect().top-baseTop)<1,'multiple pointer moves are coalesced until the next animation frame');
            await waitTopDelta(dragImage,baseTop,32.5,'coalesced drag');
            assert(Math.abs(dragImage.getBoundingClientRect().top-baseTop-32.5)<1,'coalesced drag paints the latest pointer position');
            // A late resize landing mid-drag (WebView2 after window restore)
            // must refit without clearing the displacement or the gesture.
            window.dispatchEvent(new Event('resize'));
            await waitTopDelta(dragImage,baseTop,32.5,'drag survives resize');
            assert(Math.abs(dragImage.getBoundingClientRect().top-baseTop-32.5)<1,'a resize mid-drag refits without clearing the drag displacement');
            dragImage.dispatchEvent(new PointerEvent('pointermove',{pointerId:99,clientY:260}));
            await waitTopDelta(dragImage,baseTop,39,'drag continues after resize');
            dragImage.dispatchEvent(new PointerEvent('pointercancel',{pointerId:99}));
            const cancelledDrag=dragImage.getAnimations().find(animation=>animation.effect?.getKeyframes().some(frame=>'transform' in frame));
            if(cancelledDrag)await cancelledDrag.finished.catch(()=>{});
            assert(getComputedStyle(dragImage).transform==='none','cancelled drag returns to the fitted frame');
            const longBaseTop=(await stableRect(dragImage)).top;
            dragImage.dispatchEvent(new PointerEvent('pointerdown',{button:0,pointerId:99,clientY:200}));
            dragImage.dispatchEvent(new PointerEvent('pointermove',{pointerId:99,clientY:400}));
            await waitTopDelta(dragImage,longBaseTop,130,'long drag');
            const beforeClose=dragImage.getBoundingClientRect().top;
            const closeMatrix=new DOMMatrixReadOnly(getComputedStyle(dragImage).transform);
            dragImage.dispatchEvent(new PointerEvent('pointerup',{pointerId:99,clientY:400}));
            const closingAnimation=dragImage.getAnimations().find(animation=>animation.effect?.getKeyframes().some(frame=>'transform' in frame));
            const closeStart=new DOMMatrixReadOnly(closingAnimation?.effect.getKeyframes()[0].transform||'none');
            motionProfile.longDrag={beforeReleaseTop:beforeClose,afterReleaseTop:dragImage.getBoundingClientRect().top};
            assert(document.getElementById('preview').open && !!closingAnimation && ['m11','m22','m41','m42'].every(key=>Math.abs(closeStart[key]-closeMatrix[key])<.01),'normal-motion long drag closes from the actual dragged transform without resetting first');
            await wait(()=>!document.getElementById('preview').open);
            document.querySelector('#grid .photo').click();
            await wait(()=>dragImage.dataset.previewQuality==='detail');
            await Promise.all(dragImage.getAnimations().map(animation=>animation.finished.catch(()=>{})));
            forceReduced=true;document.documentElement.dataset.motion='reduced';
            assert(getComputedStyle(document.getElementById('preview'),'::backdrop').transitionDuration==='0s','native reduced motion also disables the preview backdrop transition');
            const reducedBaseTop=(await stableRect(dragImage)).top;
            dragImage.dispatchEvent(new PointerEvent('pointerdown',{button:0,pointerId:99,clientY:200}));
            dragImage.dispatchEvent(new PointerEvent('pointermove',{pointerId:99,clientY:250}));
            await waitTopDelta(dragImage,reducedBaseTop,32.5,'reduced-motion drag');
            dragImage.dispatchEvent(new PointerEvent('pointerup',{pointerId:99,clientY:250}));
            assert(getComputedStyle(dragImage).transform==='none' && !dragImage.getAnimations().some(animation=>animation.effect?.getKeyframes().some(frame=>'transform' in frame)),'reduced-motion drag returns immediately without adding a transform animation');
            forceReduced=false;document.documentElement.dataset.motion='normal';
            let lateDetail;
            window.desktop.localPreview=()=>new Promise(resolve=>{lateDetail=resolve;});
            document.getElementById('close-preview').click();await wait(()=>!document.getElementById('preview').open);
            document.querySelector('#grid .photo').click();
            await wait(()=>dragImage.style.opacity==='1' && typeof lateDetail==='function');
            document.getElementById('close-preview').click();await wait(()=>!document.getElementById('preview').open);
            window.desktop.localPreview=localPreview;
            document.querySelector('#grid .photo').click();await wait(()=>dragImage.dataset.previewQuality==='detail');
            const currentSource=dragImage.src;
            lateDetail('data:image/png;base64,AA==');
            await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);
            assert(dragImage.src===currentSource && dragImage.dataset.previewQuality==='detail' && document.getElementById('detail-status').textContent==='','a local detail response arriving after close and reopen cannot overwrite current pixels or feedback');
        }finally{dragImage.setPointerCapture=capture;window.matchMedia=originalMatchMedia;document.documentElement.dataset.motion=originalMotion;}
        assert(getComputedStyle(document.documentElement).scrollbarWidth === 'none', 'immersive scrolling hides the scrollbar without disabling scrolling');
        document.getElementById('save').click();
        await wait(() => document.getElementById('save-status').textContent.includes('已保存'));
        checks.push('renderer invokes native save successfully');
        assert(!document.getElementById('open-saved-folder').classList.contains('hidden'), 'successful save offers the containing folder action');
        const originalOpenSavedFolder = window.desktop.openSavedFolder;
        let folderRequests = 0;
        window.desktop.openSavedFolder = async () => {folderRequests++;await originalOpenSavedFolder();};
        const savedFeedback = document.getElementById('save-status').textContent;
        document.getElementById('open-saved-folder').click();
        await wait(() => !document.getElementById('open-saved-folder').disabled);
        assert(folderRequests === 1 && document.getElementById('save-status').textContent===savedFeedback, 'folder button invokes the real native folder opener once without an error');
        window.desktop.openSavedFolder = originalOpenSavedFolder;
        const originalSave = window.desktop.save;
        window.desktop.save = async () => ({canceled:true});
        document.getElementById('save-as').click();
        await wait(() => document.getElementById('save-status').textContent.includes('已取消'));
        assert(document.getElementById('open-saved-folder').classList.contains('hidden'), 'cancelled save does not offer a misleading folder action');
        window.desktop.save = originalSave;
        document.getElementById('close-preview').click();
        await wait(() => !document.getElementById('preview').open);
        assert(document.activeElement.classList.contains('photo'), 'closing preview restores gallery focus');
        await window.desktop.setKey('native-smoke-fixture-key-1234');
        assert((await window.desktop.connection()).configured, 'system credential storage accepts a key');
        let blocked = false;
        try { await window.desktop.setKey('another-smoke-key-12345678'); } catch { blocked = true; }
        assert(blocked, 'native bridge rejects replacing an existing key');
        document.getElementById('settings').click();
        await wait(() => document.getElementById('key').disabled && document.getElementById('key').value.includes('••••'));
        assert(document.getElementById('connect').disabled && !document.getElementById('key').value.includes('fixture'), 'settings masks the key and disables duplicate import');
        const auto = document.getElementById('auto-load'), dataSaver = document.getElementById('save-data');
        auto.checked = false; auto.dispatchEvent(new Event('change'));
        assert(localStorage.getItem('wbsplash.autoLoad') === 'false', 'automatic pagination switch is persisted');
        assert(!dataSaver.checked, 'automatic clear preview is the default for a fresh profile');
        document.getElementById('close-settings').click();
        const before = await window.desktop.cacheStats();
        assert(before.images > 0, 'cache statistics report generated image bytes');
        const cleared = await window.desktop.clearCache();
        assert(cleared.freed > 0 && cleared.remaining === 0 && cleared.failed === 0, 'native cache cleanup removes generated files');
        assert((await window.desktop.connection()).configured, 'cache cleanup preserves the credential');
        await window.desktop.clearKey();
        assert(!(await window.desktop.connection()).configured, 'credential removal succeeds');
        const theme = await window.desktop.theme();
        assert(['windows', 'macos'].includes(theme.platform) && /^#[a-f0-9]{6}$/i.test(theme.accent), 'native theme bridge returns system theme data');
        const appVersion = await window.desktop.updateVersion();
        await wait(() => document.getElementById('app-version').textContent === 'v' + appVersion);
        assert(/^\d+\.\d+\.\d+/.test(appVersion), 'native updater reports the release version consistently');
        const originalUpdateCheck = window.desktop.checkUpdate, originalInstall = window.desktop.installUpdate;
        window.desktop.checkUpdate = async () => ({available:true,version:'0.2.1',notes:'<script>untrusted release notes</script>'});
        window.desktop.installUpdate = async () => { throw Error('fixture: signature rejected'); };
        document.getElementById('settings').click();
        await wait(() => document.getElementById('preferences').open);
        document.getElementById('auto-update').checked = false;
        document.getElementById('view-release').click();
        assert(document.getElementById('whats-new').open, 'release postcard can be reopened from settings');
        releaseCard.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,clientX:5,clientY:5}));
        releaseCard.dispatchEvent(new MouseEvent('click',{bubbles:true,button:0,clientX:5,clientY:5}));
        assert(!releaseCard.open && document.getElementById('preferences').open,'release postcard backdrop closes only the top card and retains settings');
        document.getElementById('view-release').click();
        document.getElementById('release-preview').click();
        await wait(()=>document.getElementById('preview').open);
        assert(!releaseCard.open && !document.getElementById('preferences').open,'try instant preview closes the postcard and settings before opening an existing loaded photo');
        document.getElementById('close-preview').click();
        await wait(()=>!document.getElementById('preview').open);
        document.getElementById('settings').click();
        await wait(()=>document.getElementById('preferences').open);
        document.getElementById('check-update').click();
        await wait(() => document.getElementById('update-dialog').open);
        assert(!document.getElementById('update-notes').querySelector('script') && document.getElementById('update-notes').textContent.includes('<script>'), 'update notes render as text, never executable markup');
        document.getElementById('install-update').click();
        await wait(() => document.getElementById('update-detail').textContent.includes('signature rejected'));
        assert(!document.getElementById('install-update').disabled && document.getElementById('update-progress').classList.contains('hidden'), 'failed update restores retry controls without pretending installation succeeded');
        document.getElementById('close-update').click();
        document.getElementById('close-settings').click();
        let devInstallBlocked = false;
        try { await originalInstall(); } catch { devInstallBlocked = true; }
        assert(devInstallBlocked, 'development builds cannot install an update');
        window.desktop.checkUpdate = originalUpdateCheck; window.desktop.installUpdate = originalInstall;
        if (theme.platform === 'windows') {
            document.getElementById('open-search').click();
            assert(!document.getElementById('search').classList.contains('hidden'), 'compact search button expands the search field');
            const field = document.getElementById('query'), search = document.getElementById('search');
            const themeBeforeSearchTest = document.documentElement.dataset.theme;
            for (const mode of ['light', 'dark']) {
                document.documentElement.dataset.theme = mode;
                field.focus();
                const outer = search.getBoundingClientRect(), inner = field.getBoundingClientRect();
                const submit = search.querySelector('button').getBoundingClientRect();
                const styles = getComputedStyle(field);
                assert(styles.outlineStyle === 'none' && styles.boxShadow === 'none' && inner.top >= outer.top && inner.bottom <= outer.bottom && inner.right <= submit.left && submit.bottom <= outer.bottom,
                    mode + ' search focus stays inside one surface without overlapping the submit button');
                const focusStyle = getComputedStyle(search);
                assert(focusStyle.borderBottomWidth === '2px' && focusStyle.borderBottomStyle === 'solid' && focusStyle.borderBottomColor !== 'rgba(0, 0, 0, 0)', mode + ' search retains a visible focus indicator');
            }
            document.documentElement.dataset.theme = themeBeforeSearchTest;
            const platformBeforeSearchTest = document.documentElement.dataset.platform;
            document.documentElement.dataset.platform = 'macos';
            field.focus();
            assert(getComputedStyle(search).borderBottomWidth === '2px' && getComputedStyle(search).borderBottomStyle === 'solid', 'macOS CSS cascade retains the search focus indicator (not a Mac runtime test)');
            document.documentElement.dataset.platform = platformBeforeSearchTest;
            document.getElementById('open-search').click();
            assert(document.getElementById('search').classList.contains('hidden'), 'search field collapses back into the toolbar');
        }
        if (theme.platform === 'windows' && theme.material === 'acrylic') {
            await wait(() => document.documentElement.dataset.material === 'acrylic');
            assert(getComputedStyle(document.body).backgroundColor === 'rgba(0, 0, 0, 0)', 'renderer leaves the native Acrylic background transparent');
        }
        {
            const root = document.documentElement, app = document.getElementById('app');
            const before = { platform:root.dataset.platform, theme:root.dataset.theme, material:root.dataset.material, motion:root.dataset.motion, width:app.style.width };
            const windowsHeader = getComputedStyle(document.querySelector('.toolbar')).height;
            const styleCard = document.createElement('article');
            styleCard.innerHTML = '<button class="photo"><img alt=""></button><div class="caption">样式验收</div>';
            app.append(styleCard);
            try {
                root.dataset.platform = 'macos'; root.dataset.material = 'liquid-glass';
                for (const width of [640, 960]) for (const mode of ['light', 'dark']) {
                    app.style.width = width+'px'; root.dataset.theme = mode;
                    const header = document.querySelector('.toolbar').getBoundingClientRect();
                    const navigation = document.querySelector('.toolbar nav').getBoundingClientRect();
                    const tools = document.querySelector('.tools').getBoundingClientRect();
                    assert(navigation.left >= header.left+84 && navigation.right <= tools.left && tools.right <= header.right,
                        `macOS CSS ${width}px container ${mode} keeps navigation clear of traffic lights and tools (not Mac runtime)`);
                    assert(getComputedStyle(document.querySelector('.window-controls')).display==='none' && getComputedStyle(styleCard.querySelector('.caption')).display==='none',
                        `macOS CSS ${width}px container ${mode} hides Windows window buttons and home captions`);
                }
                assert(getComputedStyle(root).backgroundColor==='rgba(0, 0, 0, 0)' && getComputedStyle(document.body).backgroundColor==='rgba(0, 0, 0, 0)', 'macOS glass CSS leaves the native material visible (not a native glass test)');
                root.dataset.material = 'solid';
                assert(getComputedStyle(root).backgroundColor!=='rgba(0, 0, 0, 0)' && getComputedStyle(document.querySelector('.photo-bar')).backdropFilter==='none' && getComputedStyle(document.querySelector('.sheet')).backdropFilter==='none', 'macOS accessibility solid fallback removes content blur');
                root.dataset.motion = 'reduced';
                assert(getComputedStyle(styleCard.querySelector('.photo img')).transitionDuration==='0s', 'macOS native reduced-motion attribute disables image transitions');
            } finally {
                Object.assign(root.dataset, { platform:before.platform, theme:before.theme, material:before.material, motion:before.motion });
                app.style.width = before.width;
                styleCard.remove();
            }
            assert(getComputedStyle(document.querySelector('.toolbar')).height===windowsHeader, 'restoring the Windows platform restores its original toolbar dimensions');
        }
        let invalidWallpaper = false;
        try { await window.desktop.wallpaper('local-missing-fixture'); } catch { invalidWallpaper = true; }
        assert(invalidWallpaper && document.getElementById('wallpaper'), 'wallpaper action rejects unavailable photos without changing the desktop');
        const originalList = window.desktop.list;
        let calls = 0, networkAvailable = false;
        window.desktop.list = async () => { calls++; if (!networkAvailable) throw Error('无法连接 Unsplash，请检查网络后重试'); return { photos: [], hasMore: false, cached: false }; };
        document.getElementById('online').click();
        await wait(() => document.getElementById('network-dialog').open);
        assert(calls === 1 && document.getElementById('network-description').textContent.includes('不会自动重复请求'), 'network popup offers a bounded manual retry');
        document.getElementById('network-later').click();
        assert(!document.getElementById('network-dialog').open && calls === 1, 'later dismisses the popup without repeating the request');
        document.getElementById('online').click();
        await wait(() => document.getElementById('network-dialog').open);
        networkAvailable = true;
        document.getElementById('network-retry').click();
        await wait(() => calls === 3 && !document.getElementById('network-dialog').open);
        assert(calls === 3, 'retry performs exactly one new request');
        const fixture = (await window.desktop.localLibrary()).photos[0];
        const requestedPages = [];
        window.desktop.list = async (_query, number) => {
            requestedPages.push(number);
            return { photos: Array.from({ length: 18 }, (_, i) => ({ ...fixture, id: 'fixture-' + number + '-' + i })), hasMore: number < 2, cached: false };
        };
        document.getElementById('search').dispatchEvent(new Event('submit', { cancelable: true }));
        await wait(() => document.querySelectorAll('#grid .photo').length === 18);
        const firstCard = document.querySelector('#grid .photo');
        window.scrollTo(0, document.body.scrollHeight);
        await new Promise(resolve => setTimeout(resolve, 250));
        assert(requestedPages.join(',') === '1', 'disabled scroll loading does not fetch the next page');
        document.getElementById('settings').click();
        await wait(() => document.getElementById('preferences').open);
        auto.checked = true; auto.dispatchEvent(new Event('change'));
        document.getElementById('close-settings').click();
        await wait(() => document.querySelectorAll('#grid .photo').length === 36);
        assert(requestedPages.join(',') === '1,2' && firstCard === document.querySelector('#grid .photo'), 'scroll loading requests page two once and retains existing image nodes');
        document.getElementById('query').value = 'coast draft';
        window.scrollTo(0,700);
        const rememberedScroll = scrollY;
        document.getElementById('local').click();
        document.getElementById('online').click();
        await wait(() => document.querySelectorAll('#grid .photo').length === 36);
        assert(requestedPages.join(',') === '1,2' && document.getElementById('query').value === 'coast draft' && Math.abs(scrollY-rememberedScroll)<2, 'returning to the gallery restores scroll, draft search and loaded pages without a request');
        auto.checked=false; auto.dispatchEvent(new Event('change'));
        let finishAppend, appendCalls=0;
        window.desktop.list=async (_query,number) => {appendCalls++; if(number===1)return {photos:Array.from({length:18},(_,i)=>({...fixture,id:'pending-fixture-'+i})),hasMore:true,cached:false}; return new Promise(resolve=>{finishAppend=resolve;});};
        document.getElementById('search').dispatchEvent(new Event('submit',{cancelable:true}));
        await wait(()=>document.querySelectorAll('#grid .photo').length===18);
        document.getElementById('more').click();
        await wait(()=>typeof finishAppend==='function');
        document.getElementById('local').click(); document.getElementById('online').click();
        assert(!document.getElementById('more').disabled,'leaving a pending page request does not strand manual pagination disabled');
        finishAppend({photos:[],hasMore:false,cached:false});
        await new Promise(resolve=>setTimeout(resolve,50));
        assert(appendCalls===2 && document.querySelectorAll('#grid .photo').length===18 && !document.getElementById('more').classList.contains('hidden'), 'stale pagination result cannot overwrite the restored view');
        const originalTopics = window.desktop.topics, originalGroupPhotos = window.desktop.groupPhotos;
        let groupCalls = 0;
        window.desktop.topics = async () => [{id:'nature',title:'Nature',count:18}];
        const topicPhotos = Array.from({length:18},(_,i)=>({...fixture,id:'topic-fixture-'+i,thumb:i===0?'data:image/png;base64,AA==':fixture.thumb,local:i!==1,preview:i===1?'data:image/png;base64,AA==':fixture.preview}));
        window.desktop.groupPhotos = async () => { groupCalls++; return {photos:topicPhotos,hasMore:false,cached:false}; };
        document.getElementById('topics').click();
        await wait(() => document.querySelector('#topic-list [data-group]'));
        document.querySelector('#topic-list [data-group]').click();
        await wait(() => document.querySelectorAll('#grid .photo').length === 18);
        window.scrollTo(0,300); const topicScroll = scrollY;
        document.getElementById('online').click();
        document.getElementById('topics').click();
        await wait(()=>document.getElementById('topic-dialog').open);
        document.querySelector('#topic-list [data-group]').click();
        await wait(() => document.querySelectorAll('#grid .photo').length === 18);
        assert(groupCalls===1 && Math.abs(scrollY-topicScroll)<2, 'reopening a topic from discovery resumes its photos and scroll without another request');
        window.desktop.topics=originalTopics; window.desktop.groupPhotos=originalGroupPhotos;
        const failedImage = document.querySelector('#grid img');
        await wait(() => failedImage.dataset.imageState==='failed');
        assert(failedImage.dataset.imageState==='failed', 'failed thumbnail stays in its card');
        failedImage.closest('.photo').click();
        assert(['loading','pending'].includes(failedImage.dataset.imageState) && !document.getElementById('preview').open && !document.getElementById('network-dialog').open, 'thumbnail click retries in place without opening preview or a global popup');
        let detailReads=0, detailSource=topicPhotos[1].preview;
        Object.defineProperty(topicPhotos[1],'preview',{get(){detailReads++;return detailSource;},set(value){detailSource=value;},configurable:true});
        await wait(()=>document.querySelectorAll('#grid img')[1].dataset.imageState==='loaded');
        const delayedThumbnail=document.getElementById('large'),thumbnailDecode=delayedThumbnail.decode;
        let finishThumbnailDecode;
        delayedThumbnail.decode=()=>new Promise(resolve=>{finishThumbnailDecode=resolve;});
        document.querySelectorAll('#grid .photo')[1].click();
        await wait(()=>typeof finishThumbnailDecode==='function');
        window.dispatchEvent(new Event('resize'));await new Promise(resolve=>setTimeout(resolve,350));
        assert(detailReads===0 && delayedThumbnail.style.opacity==='0','resize does not start a competing detail before the initial thumbnail is visible');
        delayedThumbnail.decode=thumbnailDecode;finishThumbnailDecode();
        await wait(()=>document.getElementById('load-detail').textContent==='重试高清');
        assert(detailReads===1 && document.getElementById('large').dataset.previewQuality==='thumbnail' && !document.getElementById('network-dialog').open,'default online preview automatically requests clarity once and preserves thumbnail pixels on failure');
        const failedAutomaticSource=detailSource;
        topicPhotos[1].preview=fixture.thumb;
        document.getElementById('load-detail').click();
        await wait(()=>document.getElementById('large').dataset.previewQuality==='detail');
        assert(document.getElementById('load-detail').classList.contains('hidden') && !document.getElementById('detail-status').textContent,'clear preview removes loading feedback and redundant quality buttons after decoding');
        document.getElementById('close-preview').click();await wait(()=>!document.getElementById('preview').open);
        detailReads=0;
        document.querySelectorAll('#grid .photo')[1].click();
        await wait(()=>document.getElementById('large').dataset.previewQuality==='detail');
        assert(detailReads===1 && document.getElementById('load-detail').classList.contains('hidden'),'default online success upgrades to decoded clarity without pressing a quality button');
        document.getElementById('close-preview').click();await wait(()=>!document.getElementById('preview').open);
        {
            const RealImage=window.Image,sourceProperty=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src'),widths=[];
            const normalWidth=innerWidth,normalHeight=innerHeight;
            let maximized=false;
            const mapSource=(image,record)=>{
                let logicalSource;
                Object.defineProperty(image,'src',{configurable:true,get(){return image.hasAttribute('src') && logicalSource ? logicalSource : sourceProperty.get.call(image);},set(value){
                    const mapped=String(value).startsWith('https://images.unsplash.com/viewport-fixture');
                    logicalSource=mapped?String(value):undefined;
                    if(mapped && record)widths.push(Number(new URL(value).searchParams.get('w')));
                    sourceProperty.set.call(image,mapped?fixture.thumb:value);
                }});
                return image;
            };
            mapSource(delayedThumbnail,false);
            window.Image=function(...args){return mapSource(new RealImage(...args),true);};
            topicPhotos[1].preview='https://images.unsplash.com/viewport-fixture?ixid=preserve';
            try{
                document.querySelectorAll('#grid .photo')[1].click();await wait(()=>delayedThumbnail.dataset.previewQuality==='detail');
                await window.desktop.windowControl('maximize');maximized=true;
                await wait(()=>innerWidth!==normalWidth || innerHeight!==normalHeight);
                await new Promise(resolve=>setTimeout(resolve,400));
                await wait(()=>!document.getElementById('detail-status').textContent);
                const photo=await stableRect(delayedThumbnail),controls=document.querySelector('.photo-bar').getBoundingClientRect();
                assert(widths.at(-1)>=Math.min(3840,photo.width*Math.min(devicePixelRatio||1,2))-.01 && photo.bottom<=controls.top-19,'maximizing an online preview selects enough physical pixels and refits after its controls settle');
                const count=widths.length;
                await window.desktop.windowControl('maximize');maximized=false;await wait(()=>innerWidth===normalWidth && innerHeight===normalHeight);
                await new Promise(resolve=>setTimeout(resolve,400));
                assert(widths.length===count && widths.every((width,index)=>index===0 || width>widths[index-1]),'shrinking the window retains decoded pixels without another request or a downgrade');
                document.getElementById('close-preview').click();await wait(()=>!document.getElementById('preview').open);
            }finally{window.Image=RealImage;delete delayedThumbnail.src;topicPhotos[1].preview=fixture.thumb;if(maximized)await window.desktop.windowControl('maximize');}
        }
        dataSaver.checked=true;dataSaver.dispatchEvent(new Event('change'));
        assert(localStorage.getItem('wbsplash.saveData')==='true','strict data saving remains an explicit persistent choice');
        topicPhotos[1].preview=failedAutomaticSource;detailReads=0;
        document.querySelectorAll('#grid .photo')[1].click();
        await wait(()=>document.getElementById('large').style.opacity==='1');
        assert(detailReads===0 && document.getElementById('large').dataset.previewQuality==='thumbnail' && !document.getElementById('load-detail').disabled,'data-saving photo opens without reading or requesting its detail URL');
        const thumbnailSource=document.getElementById('large').src;
        document.getElementById('load-detail').click();
        await wait(()=>document.getElementById('load-detail').textContent==='重试高清');
        assert(detailReads===1 && document.getElementById('large').src===thumbnailSource && !document.getElementById('network-dialog').open,'failed manual detail keeps visible thumbnail pixels and offers inline retry');
        topicPhotos[1].preview=fixture.thumb;
        document.getElementById('load-detail').click();
        await wait(() => document.getElementById('large').dataset.previewQuality==='detail');
        assert(document.getElementById('load-detail').textContent==='高清已载入', 'manual detail retry upgrades pixels inside the same preview');
        {
            const image=document.getElementById('large'),RealImage=window.Image,capture=image.setPointerCapture;
            let detailDecoded=false;
            window.Image=function(...args){const result=new RealImage(...args),decode=result.decode.bind(result);result.decode=async()=>{await decode();detailDecoded=true;};return result;};
            image.setPointerCapture=()=>{};
            try{
                document.getElementById('retry-preview').click();await wait(()=>image.style.opacity==='1');
                image.dispatchEvent(new PointerEvent('pointerdown',{button:0,pointerId:97,clientY:200}));
                image.dispatchEvent(new PointerEvent('pointermove',{pointerId:97,clientY:250}));
                document.getElementById('load-detail').click();await wait(()=>detailDecoded);
                assert(image.dataset.previewQuality==='thumbnail','decoded detail waits while the user is dragging instead of replacing pixels mid-gesture');
                document.getElementById('close-preview').click();await wait(()=>!document.getElementById('preview').open);
                window.Image=RealImage;
                document.querySelectorAll('#grid .photo')[1].click();await wait(()=>image.style.opacity==='1');
                await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);
                assert(image.dataset.previewQuality==='thumbnail' && document.getElementById('load-detail').textContent==='加载高清','closing while decoded detail waits for motion prevents a late write into the next preview');
            }finally{window.Image=RealImage;image.setPointerCapture=capture;}
        }
        {
            const image=document.getElementById('large'),capture=image.setPointerCapture;
            image.setPointerCapture=()=>{};
            try{
                topicPhotos[2].local=false;
                image.dispatchEvent(new PointerEvent('pointerdown',{button:0,pointerId:98,clientY:200}));
                image.dispatchEvent(new PointerEvent('pointermove',{pointerId:98,clientY:450}));
                document.getElementById('next').click();
                image.dispatchEvent(new PointerEvent('pointerup',{pointerId:98,clientY:450}));
                await wait(()=>image.style.opacity==='1' && document.getElementById('position').textContent.startsWith('3 /'));
                await wait(()=>getComputedStyle(image).transform==='none');
                assert(document.getElementById('preview').open && getComputedStyle(image).transform==='none','switching photos cancels a pending drag frame and ignores the old pointer release');
                document.getElementById('prev').click();
                await wait(()=>image.style.opacity==='1' && document.getElementById('position').textContent.startsWith('2 /'));
            }finally{image.setPointerCapture=capture;}
        }
        let rejectOldSave;
        window.desktop.save=()=>new Promise((_resolve,reject)=>{rejectOldSave=reject;});
        document.getElementById('save').click();
        topicPhotos[2].local=false; topicPhotos[2].preview=fixture.thumb;
        document.getElementById('next').click();
        await wait(()=>document.getElementById('position').textContent.startsWith('3 /'));
        rejectOldSave(Error('下载中断fixture'));
        await wait(()=>!document.getElementById('save').disabled);
        assert(document.getElementById('save-status').textContent==='' && !document.getElementById('network-dialog').open, 'late save failure does not alter a different photo preview or open a popup');
        window.desktop.save=originalSave;
        document.getElementById('close-preview').click();
        await wait(() => !document.getElementById('preview').open);
        window.desktop.list = originalList;
        {
            const oldList = window.desktop.list;
            let finishRefresh;
            const rows = Array.from({length:6},(_,i)=>({...fixture,id:'smooth-'+i,local:false,thumb:fixture.thumb,preview:fixture.thumb}));
            window.desktop.list = async () => ({photos:rows,hasMore:false,cached:false});
            document.getElementById('query').value='smooth refresh';
            document.getElementById('search').dispatchEvent(new Event('submit',{cancelable:true}));
            await wait(()=>document.querySelectorAll('#grid img').length===6 && document.querySelector('#grid img').dataset.imageState==='loaded');
            window.scrollTo(0,0);
            const image=document.querySelector('#grid img'), card=image.closest('.photo');
            const state=image.dataset.imageState, source=image.src;
            document.getElementById('open-search').click();
            document.getElementById('open-search').click();
            assert(document.querySelector('#grid img')===image && image.dataset.imageState===state && image.src===source, 'search toolbar repaint preserves the decoded image node and source');
            window.desktop.list=()=>new Promise(resolve=>{finishRefresh=resolve;});
            document.getElementById('search').dispatchEvent(new Event('submit',{cancelable:true}));
            assert(document.querySelector('#grid img')===image && document.getElementById('empty').classList.contains('hidden'), 'same-query refresh keeps old photos while waiting without an empty-state flash');
            finishRefresh({photos:rows,hasMore:false,cached:false});
            await new Promise(resolve=>setTimeout(resolve,50));
            assert(document.querySelector('#grid img')===image && image.dataset.imageState==='loaded', 'unchanged refresh results preserve decoded pixels without restarting image admission');
            window.desktop.list=async()=>{throw Error('无法连接 Unsplash，请检查网络后重试');};
            document.getElementById('search').dispatchEvent(new Event('submit',{cancelable:true}));
            await wait(()=>document.getElementById('network-dialog').open);
            document.getElementById('network-later').click();
            assert(document.querySelector('#grid img')===image && image.dataset.imageState==='loaded', 'failed same-query refresh keeps the existing gallery');
            window.desktop.list=async()=>({photos:rows.map((p,i)=>i===0?{...p,title:'更新的照片信息'}:p),hasMore:false,cached:false});
            document.getElementById('search').dispatchEvent(new Event('submit',{cancelable:true}));
            await wait(()=>document.querySelector('#grid img')!==image);
            assert(document.querySelector('#grid .photo').getAttribute('aria-label').includes('更新的照片信息'), 'changed photo metadata updates the actual card rather than reusing stale markup');
            const beforeSource=document.querySelector('#grid img');
            window.desktop.list=async()=>({photos:rows.map((p,i)=>i===0?{...p,thumb:fixture.thumb+'#updated-source'}:p),hasMore:false,cached:false});
            document.getElementById('search').dispatchEvent(new Event('submit',{cancelable:true}));
            await wait(()=>document.querySelector('#grid img')!==beforeSource);
            assert(document.querySelector('#grid img').dataset.src.endsWith('#updated-source'), 'changed image URL replaces the old source even when its photo ID stays the same');
            window.desktop.list=async()=>({photos:[...rows].reverse(),hasMore:false,cached:false});
            document.getElementById('search').dispatchEvent(new Event('submit',{cancelable:true}));
            await wait(()=>document.querySelector('#grid article').dataset.key==='smooth-5');
            assert(document.querySelector('#grid .photo').dataset.index==='0' && document.querySelectorAll('#grid article').length===6, 'reordered results keep card indices aligned with the current photo list');
            window.desktop.list=oldList;
        }
        {
            const original=window.desktop.list, previousCollections=window.desktop.collections, previousCover=window.desktop.collectionCover, previousImport=window.desktop.importCollection, previousGroup=window.desktop.groupPhotos;
            const requests=[];
            window.desktop.list=async(q,p,_refresh,filters)=>{
                requests.push({q,p,filters});
                return {photos:Array.from({length:18},(_,i)=>({...fixture,id:`discover-${p}-${i}`})),hasMore:p===1,cached:false};
            };
            auto.checked=false;auto.dispatchEvent(new Event('change'));
            document.getElementById('topics').click();
            const discovery=document.getElementById('topic-dialog');
            assert(discovery.open && document.getElementById('topics').textContent==='发现','discovery opens a dedicated theme, color and orientation picker');
            document.querySelector('[name=discovery-theme][value=coast]').checked=true;
            document.querySelector('[name=discovery-color][value=blue]').checked=true;
            document.querySelector('[name=discovery-orientation][value=portrait]').checked=true;
            document.getElementById('discovery-form').requestSubmit();
            await wait(()=>requests.length===1 && document.querySelector('#grid article')?.dataset.key==='discover-1-0');
            assert(requests[0].q==='coast ocean' && requests[0].filters.color==='blue' && requests[0].filters.orientation==='portrait' && document.getElementById('group-title').textContent==='海岸 · 蓝 · 竖屏','discovery combines the selected theme, color and orientation in the API request and visible label');
            document.getElementById('more').click();
            await wait(()=>requests.length===2 && document.querySelectorAll('#grid article').length===36);
            assert(requests[1].p===2 && requests[1].filters.color==='blue' && requests[1].filters.orientation==='portrait','pagination retains all discovery filters');
            document.getElementById('local').click();document.getElementById('online').click();
            assert(requests.length===2 && document.getElementById('online').classList.contains('selected') && document.getElementById('group-title').classList.contains('hidden'),'featured navigation restores its own view without retaining discovery filters');
            document.getElementById('topics').click();document.getElementById('discovery-form').requestSubmit();
            assert(requests.length===2 && document.getElementById('group-title').textContent==='海岸 · 蓝 · 竖屏' && document.querySelectorAll('#grid article').length===36,'reopening the same discovery restores its photos, page and filters without another request');
            document.getElementById('clear-discovery').click();
            await wait(()=>requests.length===3);
            assert(requests[2].q==='' && requests[2].filters.color==='' && requests[2].filters.orientation==='landscape','clearing discovery returns to default landscape results without leaking old filters');
            document.getElementById('topics').click();
            const outside=(type)=>discovery.dispatchEvent(new (type==='pointerdown'?PointerEvent:MouseEvent)(type,{bubbles:true,button:0,clientX:8,clientY:8}));
            const inside=discovery.getBoundingClientRect();
            discovery.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,clientX:inside.left+20,clientY:inside.top+20}));
            outside('click');
            assert(discovery.open,'dragging from inside a sheet to its backdrop does not dismiss it');
            outside('pointerdown');outside('click');
            assert(!discovery.open,'clicking the sheet backdrop closes discovery without requiring X');
            const originalTopicRequest=window.desktop.topics;let rejectTopic;
            window.desktop.topics=()=>new Promise((_resolve,reject)=>{rejectTopic=reject;});
            document.getElementById('topics').click();document.getElementById('more-topics').click();
            outside('pointerdown');outside('click');rejectTopic(Error('无法连接 Unsplash，请检查网络后重试'));
            await new Promise(resolve=>setTimeout(resolve,50));
            assert(!discovery.open && !document.getElementById('network-dialog').open,'a topic request failing after backdrop dismissal does not reopen a network modal');
            window.desktop.topics=originalTopicRequest;
            let invalidFilter=false;
            try{await original('nature',1,false,{color:'not-a-color',orientation:'portrait'});}catch(e){invalidFilter=String(e).includes('颜色');}
            assert(invalidFilter,'native search boundary rejects an unsupported color before requesting Unsplash');
            const groups=[{id:'42',title:'Landscape',count:12},{id:'43',title:'Empty Collection',count:0,cover:''}];
            let coverRequests=0;
            window.desktop.collections=async()=>groups;
            window.desktop.collectionCover=async id=>{coverRequests++;const group=groups.find(g=>g.id===id);group.cover='https://images.unsplash.com/collection-fixture?w=400';return group.cover;};
            window.desktop.groupPhotos=async(kind,id)=>({photos:[{...fixture,id:'collection-'+id}],hasMore:false,cached:false});
            document.getElementById('collections').click();
            await wait(()=>document.querySelector('#collection-list [data-group="42"] img'));
            const collectionCard=document.querySelector('#collection-list [data-group="42"]');
            assert(collectionCard.querySelector('img').dataset.src.includes('images.unsplash.com/collection-fixture') && collectionCard.textContent.includes('Landscape') && coverRequests===1,'legacy imported collection obtains its own cover and becomes a labeled clickable image card');
            assert(!document.querySelector('#collection-list [data-group="43"] img') && document.querySelector('#collection-list [data-group="43"]').textContent.includes('Empty Collection'),'empty collection keeps an accessible placeholder card');
            collectionCard.click();
            await wait(()=>document.getElementById('group-title').textContent==='Landscape' && document.querySelector('#grid article')?.dataset.key==='collection-42');
            assert(!document.getElementById('collection-dialog').open,'clicking a collection cover opens that collection');
            document.getElementById('collections').click();
            await wait(()=>document.querySelector('#collection-list [data-group="42"] img'));
            assert(coverRequests===1,'reopening a collection with a known cover avoids another metadata request');
            let finishImport;
            window.desktop.importCollection=()=>new Promise(resolve=>{finishImport=resolve;});
            document.getElementById('collection-value').value='99';
            document.getElementById('collection-form').requestSubmit();
            const collectionDialog=document.getElementById('collection-dialog');
            collectionDialog.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,clientX:8,clientY:8}));
            collectionDialog.dispatchEvent(new MouseEvent('click',{bubbles:true,button:0,clientX:8,clientY:8}));
            finishImport({id:'99',title:'Late collection',count:1,cover:''});
            await new Promise(resolve=>setTimeout(resolve,50));
            assert(!collectionDialog.open && document.getElementById('group-title').textContent==='Landscape','dismissed collection import does not navigate when its async result arrives');
            window.desktop.list=original;window.desktop.collections=previousCollections;window.desktop.collectionCover=previousCover;window.desktop.importCollection=previousImport;window.desktop.groupPhotos=previousGroup;
        }
        {
            const previousList=window.desktop.list,previousGroup=window.desktop.groupPhotos,previousImport=window.desktop.importCollection,previousCollections=window.desktop.collections;
            let route='search',pages=[];
            const batch=async(number)=>{pages.push(number);return {photos:Array.from({length:6},(_,i)=>({...fixture,id:`viewport-${route}-${number}-${i}`})),hasMore:number<20,cached:false};};
            window.desktop.list=async(_query,number)=>batch(number);
            window.desktop.groupPhotos=async(_kind,_id,number)=>batch(number);
            window.desktop.collections=async()=>[];
            window.desktop.importCollection=async()=>({id:'98765',title:'Viewport Collection',count:120});
            auto.checked=true;auto.dispatchEvent(new Event('change'));
            const filled=async(label)=>{
                await wait(()=>document.querySelector('#grid article')?.dataset.key===`viewport-${route}-1-0`);
                const first=document.querySelector('#grid .photo');
                await wait(()=>!document.getElementById('more').disabled && document.querySelector('.more').getBoundingClientRect().top>innerHeight+180);
                assert(pages.length>1 && pages.every((page,index)=>page===index+1) && first===document.querySelector('#grid .photo'),label+' fills the viewport with serial pages and preserves its first photo node');
            };
            try{
                document.getElementById('query').value='viewport search';document.getElementById('search').dispatchEvent(new Event('submit',{cancelable:true}));
                await filled('search results');
                const compactWidth=innerWidth,compactHeight=innerHeight,firstBeforeMaximize=document.querySelector('#grid .photo');
                await window.desktop.windowControl('maximize');
                await wait(()=>innerWidth!==compactWidth || innerHeight!==compactHeight);
                await wait(()=>!document.getElementById('more').disabled && document.querySelector('.more').getBoundingClientRect().top>innerHeight+180);
                assert(firstBeforeMaximize===document.querySelector('#grid .photo') && pages.every((page,index)=>page===index+1),'maximizing an existing gallery fills the larger viewport without rebuilding its loaded photos');
                await window.desktop.windowControl('maximize');await wait(()=>innerWidth===compactWidth && innerHeight===compactHeight);
                route='discovery';pages=[];document.getElementById('topics').click();
                document.querySelector('[name=discovery-theme][value=architecture]').checked=true;
                document.querySelector('[name=discovery-color][value=green]').checked=true;
                document.getElementById('discovery-form').requestSubmit();await filled('discovery results');
                route='topic';pages=[];document.getElementById('topics').click();document.getElementById('topic-query').value='viewport-topic';document.getElementById('topic-form').requestSubmit();await filled('topic photos');
                route='collection';pages=[];document.getElementById('collections').click();await wait(()=>document.getElementById('collection-dialog').open);
                document.getElementById('collection-value').value='98765';document.getElementById('collection-form').requestSubmit();await filled('collection photos');
            }finally{window.desktop.list=previousList;window.desktop.groupPhotos=previousGroup;window.desktop.importCollection=previousImport;window.desktop.collections=previousCollections;}
        }
        {
            document.getElementById('view-roadmap').click();
            const roadmap=document.getElementById('roadmap');
            assert(roadmap.open && roadmap.textContent.includes(`本版本 · ${firstReleaseVersion}`) && roadmap.textContent.includes('待讨论') && !roadmap.textContent.includes('版本待确认') && document.querySelectorAll('#roadmap-history details').length===10 && document.querySelector('#roadmap-history summary').textContent.includes('0.7.4'),'roadmap distinguishes the current version, uncommitted candidate ideas and verified release history');
            document.querySelector('#roadmap-history summary').click();
            assert(document.querySelector('#roadmap-history details').open,'release history expands without leaving the app');
            roadmap.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,clientX:1,clientY:1}));
            roadmap.dispatchEvent(new MouseEvent('click',{bubbles:true,button:0,clientX:1,clientY:1}));
            assert(!roadmap.open,'roadmap supports dismissal outside the card');
            const oldList=window.desktop.list,oldInfo=window.desktop.photoInfo,oldSaver=dataSaver.checked;
            auto.checked=false;auto.dispatchEvent(new Event('change'));dataSaver.checked=true;dataSaver.dispatchEvent(new Event('change'));
            const title='A long photographic title <script>literal text</script> '.repeat(6);
            window.desktop.list=async()=>({photos:[{...fixture,id:'shooting-a',local:false,title,author:'Photographer A',authorUrl:'https://unsplash.com/@a',sourceUrl:'https://unsplash.com/photos/a'},{...fixture,id:'shooting-b',local:false,title:'Second photo'},{...fixture,id:'local-shooting',local:true,title:'local-file.jpg',author:'Pictures'}],hasMore:false,cached:false});
            let calls=0,fail=true;
            window.desktop.photoInfo=async()=>{calls++;if(fail)throw Error('offline');return {camera:'NIKON Z 6',focalLength:35,aperture:1.8,exposureTime:'1/125',iso:200,location:'Kyoto'};};
            try {
                document.getElementById('query').value='shooting fixture';document.getElementById('search').dispatchEvent(new Event('submit',{cancelable:true}));
                await wait(()=>document.querySelector('#grid article')?.dataset.key==='shooting-a');
                document.querySelector('#grid .photo').click();
                const preview=document.getElementById('preview'),info=document.getElementById('photo-info'),image=document.getElementById('large');
                await wait(()=>preview.open && image.style.opacity==='1');
                assert(calls===0 && !info.open && !info.classList.contains('hidden'),'opening an online photo does not request shooting metadata');
                assert(document.getElementById('photo-title').textContent===title.trim() && document.getElementById('photo-title').title===title && !document.querySelector('#photo-title script') && document.getElementById('credit-label').textContent==='摄影','long titles remain literal and photographer attribution has a separate label');
                info.querySelector('summary').click();await wait(()=>info.querySelector('.photo-info-retry'));
                assert(calls===1 && !document.getElementById('network-dialog').open,'metadata failure stays inline and does not interrupt browsing');
                fail=false;info.querySelector('button').click();await wait(()=>info.querySelectorAll('dd').length===6);
                assert(calls===2 && info.textContent.includes('1/125 s') && info.textContent.includes('f/1.8'),'retry shows real photographic units from the metadata response');
                await wait(()=>image.getBoundingClientRect().bottom<=document.querySelector('.photo-bar').getBoundingClientRect().top+1);
                assert(document.querySelector('.photo-bar').getBoundingClientRect().bottom<=innerHeight,'expanded shooting information keeps the image and controls inside the window');
                const source=image.getAttribute('src');document.getElementById('desktop-preview-button').click();
                const desktop=document.getElementById('desktop-preview'),stage=document.getElementById('desktop-stage'),wallpaper=document.getElementById('desktop-wallpaper');
                assert(desktop.open && wallpaper.getAttribute('src')===source && preview.open,'desktop simulation reuses the current preview and keeps the photo dialog intact');
                document.querySelector('[name=preview-system][value=macos]').click();
                assert(stage.dataset.system==='macos' && getComputedStyle(stage.querySelector('.sim-menu')).display==='flex','macOS simulation shows its own menu bar and floating Dock');
                document.querySelector('[name=preview-system][value=windows]').click();
                assert(stage.dataset.system==='windows' && getComputedStyle(stage.querySelector('.sim-menu')).display==='none','Windows 11 simulation uses a distinct centered taskbar without the macOS menu');
                document.querySelector('[name=preview-fit][value=contain]').click();
                const stageRect=stage.getBoundingClientRect();
                assert(getComputedStyle(wallpaper).objectFit==='contain' && Math.abs(stageRect.width/stageRect.height-screen.width/screen.height)<.015,'desktop simulation preserves its actual display ratio within the available width and height and supports fit without cropping');
                const screenWidth=Object.getOwnPropertyDescriptor(screen,'width'),screenHeight=Object.getOwnPropertyDescriptor(screen,'height');
                try {
                    Object.defineProperty(screen,'width',{configurable:true,value:1080});Object.defineProperty(screen,'height',{configurable:true,value:1920});window.dispatchEvent(new Event('resize'));
                    const portrait=stage.getBoundingClientRect(),area=stage.parentElement.getBoundingClientRect();
                    assert(Math.abs(portrait.width/portrait.height-1080/1920)<.015 && portrait.height<=area.height+1 && portrait.width<=area.width+1,'portrait monitor simulation preserves the real aspect ratio and stays within both available dimensions');
                } finally {if(screenWidth)Object.defineProperty(screen,'width',screenWidth);else delete screen.width;if(screenHeight)Object.defineProperty(screen,'height',screenHeight);else delete screen.height;window.dispatchEvent(new Event('resize'));}
                document.getElementById('close-desktop-preview').click();await new Promise(resolve=>setTimeout(resolve,30));
                assert(!desktop.open && !wallpaper.hasAttribute('src') && preview.open,'closing the simulation releases its image source and returns to photo details');
                const decode=image.decode;let finishDecode;
                image.decode=()=>new Promise(resolve=>{finishDecode=resolve;});
                document.getElementById('next').click();await wait(()=>typeof finishDecode==='function');
                document.getElementById('desktop-preview-button').click();
                assert(document.getElementById('desktop-preview-button').disabled && !desktop.open,'desktop simulation cannot expose the previous image while the next photo is still decoding');
                image.decode=decode;finishDecode();await wait(()=>!document.getElementById('desktop-preview-button').disabled);
                window.desktop.photoInfo=async()=>{calls++;return {};};info.querySelector('summary').click();await wait(()=>info.textContent.includes('摄影师未公开'));
                assert(!info.querySelector('dd'),'missing shooting data stays empty rather than displaying invented parameters');
                let finishInfo;window.desktop.photoInfo=()=>new Promise(resolve=>{finishInfo=resolve;});
                document.getElementById('prev').click();await wait(()=>document.getElementById('photo-title').textContent===title.trim());
                info.querySelector('summary').click();await wait(()=>typeof finishInfo==='function');
                document.getElementById('next').click();await wait(()=>document.getElementById('photo-title').textContent==='Second photo');
                finishInfo({camera:'Stale camera'});await new Promise(resolve=>setTimeout(resolve,30));
                assert(!info.textContent.includes('Stale camera') && !info.open,'late metadata from a previous photo never replaces the current photo information');
                document.getElementById('next').click();await wait(()=>document.getElementById('photo-title').textContent==='local-file.jpg');
                assert(info.classList.contains('hidden') && document.getElementById('credit-label').textContent==='文件夹' && document.getElementById('source').classList.contains('hidden'),'local files show their folder without claiming a photographer or supporting online EXIF');
                document.getElementById('close-preview').click();await wait(()=>!preview.open);
                for(const id of ['local-shooting','bad/id']){let rejected=false;try{await window.__TAURI_INTERNALS__.invoke('desktop',{operation:'photo-info',args:[id]});}catch{rejected=true;}assert(rejected,'native shooting metadata rejects unsupported or invalid id '+id+' before requesting the API');}
            } finally {window.desktop.list=oldList;window.desktop.photoInfo=oldInfo;dataSaver.checked=oldSaver;dataSaver.dispatchEvent(new Event('change'));}
        }
        {
            const nativeSet=window.desktop.setFavorite,nativeFavorites=window.desktop.favorites;
            document.getElementById('local').click();
            await wait(()=>document.querySelector('#grid article')?.dataset.key===fixture.id);
            const thumb=document.querySelector('#grid .photo img'),heart=document.querySelector('#grid .favorite-toggle');
            await wait(()=>!heart.disabled);
            const feedbackEvents=[],heartIcon=heart.querySelector('svg');
            const observeFeedback=new MutationObserver(()=>{if(heartIcon.dataset.favoriteFeedback)feedbackEvents.push(heartIcon.dataset.favoriteFeedback);});observeFeedback.observe(heartIcon,{attributes:true,attributeFilter:['data-favorite-feedback']});
            let finishWrite,writes=0;
            window.desktop.setFavorite=(photo,on)=>{writes++;return new Promise((resolve,reject)=>{finishWrite=()=>nativeSet(photo,on).then(resolve,reject);});};
            heart.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));await wait(()=>typeof finishWrite==='function');heart.click();
            assert(writes===1 && heart.disabled && heart.getAttribute('aria-pressed')==='false' && !document.getElementById('preview').open,'card favorite has immediate busy feedback, suppresses duplicate clicks and does not open the photo');
            assert(feedbackEvents.length===0,'pending favorite does not play a premature success effect');
            finishWrite();await wait(()=>heart.getAttribute('aria-pressed')==='true'&&!heart.disabled);
            const reducedFavorite=document.documentElement.dataset.motion==='reduced'||matchMedia('(prefers-reduced-motion: reduce)').matches;
            assert(reducedFavorite?feedbackEvents.length===0:feedbackEvents.includes('added'),'confirmed pointer favorite plays its icon feedback only when system motion is enabled');
            if(!reducedFavorite){const burst=heart.querySelector('.favorite-burst');assert(!!burst && burst.querySelectorAll('.favorite-spark').length===6 && burst.querySelector('.favorite-burst-ring')?.getAnimations().length>0,'Motion renders a real animated ring and six sparks after a confirmed favorite');
                const previousMotion=document.documentElement.dataset.motion;document.documentElement.dataset.motion='reduced';
                await wait(()=>!heart.querySelector('.favorite-burst')&&!heartIcon.dataset.favoriteFeedback);
                assert(!heartIcon.style.transform,'enabling reduced motion during feedback cancels Motion and restores the icon immediately');document.documentElement.dataset.motion=previousMotion;
            }
            await wait(()=>!heartIcon.dataset.favoriteFeedback);
            assert(!heart.querySelector('.favorite-burst') && !heartIcon.style.transform,'favorite animation cleans up its temporary layer and returns the icon to its resting pose');
            assert(document.querySelector('#grid .photo img')===thumb && (await window.desktop.favoriteIds()).includes(fixture.id),'successful native favorite persists its ID without rebuilding decoded thumbnail pixels');
            const effectsBeforeFailure=feedbackEvents.length;
            window.desktop.setFavorite=async()=>{throw Error('write denied');};heart.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));await wait(()=>!heart.disabled&&document.getElementById('status').textContent.includes('write denied'));
            assert(heart.getAttribute('aria-pressed')==='true' && (await window.desktop.favoriteIds()).includes(fixture.id),'failed removal preserves both the confirmed heart state and the stored favorite');
            assert(feedbackEvents.length===effectsBeforeFailure,'failed favorite write never plays success or removal feedback');observeFeedback.disconnect();
            window.desktop.setFavorite=nativeSet;
            const iconAnimate=heartIcon.animate;heartIcon.animate=()=>{throw Error('unsupported motion');};
            try{heart.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));await wait(()=>!heart.disabled&&heart.getAttribute('aria-pressed')==='false');
                assert(document.getElementById('status').textContent==='已取消收藏' && !(await window.desktop.favoriteIds()).includes(fixture.id),'animation engine errors cannot turn a successfully saved favorite change into a business failure');
            }finally{heartIcon.animate=iconAnimate;}
            heart.click();await wait(()=>!heart.disabled&&heart.getAttribute('aria-pressed')==='true');
            const online={...fixture,id:'favorite-online',local:false,title:'Online favorite',author:'Photographer',thumb:'https://images.unsplash.com/favorite-test?w=400&ixid=keep',preview:'https://images.unsplash.com/favorite-test?w=1080&ixid=keep',authorUrl:'https://unsplash.com/@photographer',sourceUrl:'https://unsplash.com/photos/favorite-online'};
            await nativeSet(online,true);await nativeSet(online,true);
            const persisted=await nativeFavorites();
            assert(persisted.length===2 && persisted[0].id===online.id && persisted[0].thumb.includes('ixid=keep'),'native favorites reread persisted local and online metadata in newest-first order without duplicates or lost attribution');
            let foreignRejected=false;try{await nativeSet({...online,id:'foreign-favorite',thumb:'https://evil.test/a'},true);}catch{foreignRejected=true;}
            assert(foreignRejected && !(await window.desktop.favoriteIds()).includes('foreign-favorite'),'native favorite boundary rejects a foreign image host before writing records');
            document.getElementById('favorites').click();await wait(()=>document.getElementById('favorites').classList.contains('selected')&&document.querySelectorAll('#grid article').length===2);
            assert(document.getElementById('search').classList.contains('hidden') && document.getElementById('local-commands').classList.contains('hidden') && document.getElementById('more').classList.contains('hidden'),'favorites has its own navigation state without online pagination or local import controls');
            const localCard=()=>document.querySelector(`#grid [data-key="${fixture.id}"]`);
            await wait(()=>localCard()?.querySelector('img')?.dataset.imageState==='loaded');
            let finishRefresh;window.desktop.favorites=()=>new Promise(resolve=>{finishRefresh=resolve;});
            document.getElementById('favorites').click();await wait(()=>typeof finishRefresh==='function');
            const oldPhoto=localCard().querySelector('.photo');oldPhoto.click();
            assert(oldPhoto.disabled&&!document.getElementById('preview').open,'cached favorites cannot open with stale indices while a newer list is loading');
            finishRefresh([...persisted].reverse());await wait(()=>!localCard().querySelector('.photo').disabled);window.desktop.favorites=nativeFavorites;
            localCard().querySelector('.photo').click();await wait(()=>document.getElementById('preview').open&&document.getElementById('favorite-photo').getAttribute('aria-pressed')==='true');
            assert(document.getElementById('photo-title').textContent===fixture.title,'after a reordered favorite refresh the clicked card opens its own photograph');
            document.getElementById('favorite-photo').click();await wait(()=>document.getElementById('favorite-photo').getAttribute('aria-pressed')==='false');
            assert(!document.querySelector('#favorite-photo svg').dataset.favoriteFeedback,'keyboard-style favorite activation updates its state without decorative motion');
            assert(document.getElementById('preview').open && !!localCard(),'unfavoriting from details keeps the current image and navigation stable until close');
            document.getElementById('close-preview').click();await wait(()=>!document.getElementById('preview').open&&!localCard());
            await wait(()=>document.activeElement===document.getElementById('favorites'));
            assert(document.activeElement===document.getElementById('favorites'),'removing the preview origin restores keyboard focus to the favorites navigation after list cleanup');
            assert((await window.desktop.localLibrary()).photos.some(p=>p.id===fixture.id),'removing a favorite never deletes its original source photograph');
            await nativeSet(fixture,true);await window.desktop.clearCache();
            assert((await window.desktop.favoriteIds()).length===2,'cache clearing leaves favorite records intact');
            document.getElementById('favorites').click();await wait(()=>localCard()?.querySelector('img')?.dataset.imageState==='loaded');
            assert((await nativeFavorites()).some(p=>p.id===fixture.id&&!p.missing),'local favorite regenerates its thumbnail from the original after cache clearing');
            await window.__TAURI_INTERNALS__.invoke('desktop',{operation:'smoke-favorite-source',args:['hide']});
            try {
                document.getElementById('favorites').click();await wait(()=>localCard()?.querySelector('[data-relocate]'));
                assert(!localCard().querySelector('img') && localCard().textContent.includes('源文件已移动') && (await window.desktop.favoriteIds()).includes(fixture.id),'missing local source keeps its favorite and shows a relocation action without requesting a broken image');
            }finally{await window.__TAURI_INTERNALS__.invoke('desktop',{operation:'smoke-favorite-source',args:['restore']});}
            document.getElementById('favorites').click();await wait(()=>localCard()?.querySelector('img')?.dataset.imageState==='loaded');
            let finishList;window.desktop.favorites=()=>new Promise(resolve=>{finishList=resolve;});
            document.getElementById('favorites').click();await wait(()=>typeof finishList==='function');document.getElementById('local').click();finishList([]);await new Promise(resolve=>setTimeout(resolve,50));
            assert(document.getElementById('local').classList.contains('selected')&&document.querySelector('#grid article')?.dataset.key===fixture.id,'a late favorite list response never replaces the current local gallery');
            window.desktop.favorites=async()=>{throw Error('read denied');};document.getElementById('favorites').click();await wait(()=>document.getElementById('retry-favorites'));
            assert(document.getElementById('status').textContent.includes('read denied'),'favorite read failure retains an explicit retry instead of claiming an empty collection');
            window.desktop.favorites=nativeFavorites;document.getElementById('retry-favorites').click();await wait(()=>document.querySelectorAll('#grid article').length===2&&!document.getElementById('retry-favorites'));
            await nativeSet(online,false);await nativeSet(fixture,false);document.getElementById('favorites').click();await wait(()=>document.querySelectorAll('#grid article').length===0&&!document.getElementById('empty').classList.contains('hidden'));
            assert(document.getElementById('empty').textContent.includes('点击照片上的爱心'),'empty favorites explains how to add photos without triggering online requests');
            const root=document.documentElement,previousPlatform=root.dataset.platform;
            try {
                await window.__TAURI_INTERNALS__.invoke('desktop',{operation:'smoke-size',args:[640,480]});await wait(()=>innerWidth<=650);
                root.dataset.platform='macos';
                assert(parseFloat(getComputedStyle(document.querySelector('.toolbar')).paddingLeft)>=90,'macOS favorites navigation preserves the native traffic-light clearance');
                await wait(()=>document.querySelector('nav').getBoundingClientRect().right<=document.querySelector('.tools').getBoundingClientRect().left+1);
                assert(document.querySelector('nav').getBoundingClientRect().right<=document.querySelector('.tools').getBoundingClientRect().left+1,'four macOS navigation tabs do not overlap toolbar actions at 640px');
                root.dataset.platform='windows';
                await wait(()=>document.querySelector('nav').getBoundingClientRect().right<=document.querySelector('.tools').getBoundingClientRect().left+1);
                assert(document.querySelector('nav').getBoundingClientRect().right<=document.querySelector('.tools').getBoundingClientRect().left+1,'four Windows navigation tabs do not overlap toolbar actions at 640px');
            }finally{root.dataset.platform=previousPlatform;await window.__TAURI_INTERNALS__.invoke('desktop',{operation:'smoke-size',args:[960,680]});await wait(()=>innerWidth>=950);}
            window.desktop.setFavorite=nativeSet;window.desktop.favorites=nativeFavorites;
        }
        {
            document.getElementById('topics').click();await wait(()=>document.getElementById('topic-dialog').open);
            const form=document.getElementById('discovery-form'),input=form.querySelector('[name=discovery-theme][value=coast]'),chip=input.nextElementSibling;
            form.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0}));input.click();
            const reduced=document.documentElement.dataset.motion==='reduced'||matchMedia('(prefers-reduced-motion: reduce)').matches;
            assert(input.checked && (reduced || chip.getAnimations().length>0),'discovery pointer selection keeps native radio state and runs a real Motion spring when enabled');
            document.getElementById('close-topics').click();await wait(()=>!document.getElementById('topic-dialog').open);
            await wait(()=>!chip.style.transform && chip.getAnimations().length===0);
            assert(!chip.style.transform && chip.getAnimations().length===0,'closing discovery cancels its spring and restores the selected chip resting pose');
            document.getElementById('topics').click();await wait(()=>document.getElementById('topic-dialog').open);
            const keyboardInput=form.querySelector('[name=discovery-theme][value=landscape]');form.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}));keyboardInput.click();
            assert(keyboardInput.checked&&keyboardInput.nextElementSibling.getAnimations().length===0,'keyboard discovery selection stays immediate without decorative spring motion');
            document.getElementById('close-topics').click();await wait(()=>!document.getElementById('topic-dialog').open);
        }
        {
            const preferences=document.getElementById('preferences'),root=document.documentElement,platform=root.dataset.platform,theme=root.dataset.theme;
            await window.__TAURI_INTERNALS__.invoke('desktop',{operation:'smoke-size',args:[640,480]});await wait(()=>innerWidth<=650);
            document.getElementById('settings').click();await wait(()=>preferences.open);
            try{
                for(const system of ['windows','macos'])for(const mode of ['light','dark']){
                    root.dataset.platform=system;root.dataset.theme=mode;
                    const group=document.querySelector('.update-links'),first=document.getElementById('view-release'),second=document.getElementById('view-roadmap');second.scrollIntoView({block:'nearest'});
                    let a,b,g;
                    try { await wait(()=>{ a=first.getBoundingClientRect(); b=second.getBoundingClientRect(); g=group.getBoundingClientRect(); return a.height>=55 && b.height>=55 && b.top>=a.bottom && Math.abs(a.left-b.left)<1 && Math.abs(a.width-b.width)<1 && b.right<=g.right+1; }); }
                    catch { throw Error(`${system} ${mode} update links layout: first ${a?.left},${a?.top} ${a?.width}x${a?.height}; second ${b?.left},${b?.top} ${b?.width}x${b?.height}; group right ${g?.right}`); }
                    assert(a.height>=55 && b.height>=55 && b.top>=a.bottom && Math.abs(a.left-b.left)<1 && Math.abs(a.width-b.width)<1 && b.right<=g.right+1,system+' '+mode+' update links remain separate full-width stacked targets at the minimum window size');
                    assert(first.querySelector('small').textContent.includes(firstReleaseVersion)&&second.querySelector('small').textContent.includes('待讨论'),'update navigation explains the current release separately from history and tentative plans');
                }
                document.getElementById('view-roadmap').focus();assert(document.activeElement.id==='view-roadmap','update navigation retains keyboard focus on its full row');
                document.getElementById('view-roadmap').click();await wait(()=>document.getElementById('roadmap').open);
                document.getElementById('close-roadmap').click();await wait(()=>!document.getElementById('roadmap').open);
                document.getElementById('view-release').click();await wait(()=>document.getElementById('whats-new').open);
                assert(preferences.open,'both redesigned update rows open their existing dialogs without replacing settings');
                document.getElementById('close-release').click();await wait(()=>!document.getElementById('whats-new').open);
            }finally{root.dataset.platform=platform;root.dataset.theme=theme;preferences.close();await window.__TAURI_INTERNALS__.invoke('desktop',{operation:'smoke-size',args:[960,680]});await wait(()=>innerWidth>=950);}
        }
        if (window.__WBSPLASH_VERIFY_UPDATE__) {
            const result = await window.__TAURI_INTERNALS__.invoke('desktop', {operation:'smoke-verify-update', args:[]});
            assert(result.signatureVerified && result.rejectsBadSignature && result.bytes > 0 && !result.installed, 'published package downloads without credentials, verifies its signature and rejects tampering without installing');
        }
        await window.__TAURI_INTERNALS__.invoke('desktop', { operation: 'smoke-report', args: [{ passed: true, checks, motionProfile }] });
    } catch (error) {
        await window.__TAURI_INTERNALS__.invoke('desktop', { operation: 'smoke-report', args: [{ passed: false, checks, motionProfile, error: String(error), postcard: {exists:!!document.getElementById('whats-new'),open:document.getElementById('whats-new')?.open,seen:localStorage.getItem('wbsplash.seenRelease'),version:document.getElementById('app-version')?.textContent} }] });
    }
})();
