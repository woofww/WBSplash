import test from 'node:test';
import assert from 'node:assert/strict';
import { networkNotice } from '../src/network-notice.ts';

test('network dialogs distinguish connectivity from credentials, quota and disk failures', () => {
    for (const message of ['无法连接 Unsplash，请检查网络后重试', '原图下载中断，请重试', 'Unsplash 暂时无法响应，请稍后重试', '照片加载失败']) {
        assert.match(networkNotice(message), /不会自动重复请求/);
    }
    for (const message of ['Access Key 无效，请检查连接设置', '请求额度不足或访问受限', '无法读写文件，请检查目录权限', '原图格式发生变化']) {
        assert.equal(networkNotice(message), null);
    }
});
