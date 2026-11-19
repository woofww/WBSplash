export function networkNotice(message: string): string | null {
    if (/密钥|Access Key|额度|访问受限|格式|权限|目录/.test(message)) return null;
    if (/网络|无法连接|超时|暂时无法响应|下载中断|加载失败/i.test(message)) {
        return '请检查网络连接，或稍后重试。已经显示的照片和本地图库仍可浏览；重试前不会自动重复请求。';
    }
    return null;
}
