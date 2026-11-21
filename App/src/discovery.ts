export type SearchFilters = { color: string; orientation: string };
export const themes = [
    {id:'landscape',label:'风景',query:'landscape nature'}, {id:'coast',label:'海岸',query:'coast ocean'},
    {id:'architecture',label:'建筑',query:'architecture'}, {id:'minimal',label:'极简',query:'minimal wallpaper'},
    {id:'abstract',label:'抽象',query:'abstract'}, {id:'texture',label:'纹理',query:'texture'},
];
export const colors = [
    {id:'',label:'不限',hex:'transparent'}, {id:'blue',label:'蓝',hex:'#427db5'}, {id:'green',label:'绿',hex:'#528367'},
    {id:'teal',label:'青',hex:'#478e91'}, {id:'orange',label:'橙',hex:'#cf8a51'}, {id:'red',label:'红',hex:'#b76465'},
    {id:'black_and_white',label:'黑白',hex:'#5b5b60'},
];
export const orientations = [{id:'landscape',label:'横屏'},{id:'portrait',label:'竖屏'},{id:'',label:'全部'}];
export function discoverySelection(themeId:string,color:string,orientation:string) {
    const theme = themes.find(item=>item.id===themeId);
    const tint = colors.find(item=>item.id===color);
    const frame = orientations.find(item=>item.id===orientation);
    if (!theme || !tint || !frame) throw Error('壁纸筛选无效');
    return {query:theme.query,filters:{color,orientation},title:[theme.label,tint.id?tint.label:'',frame.label].filter(Boolean).join(' · ')};
}
export function safeCollectionCover(value?:string) {
    if (!value) return '';
    try { const url=new URL(value);return url.protocol==='https:' && url.hostname==='images.unsplash.com' && !url.port && !url.username && !url.password ? url.href : ''; }
    catch {return '';}
}
