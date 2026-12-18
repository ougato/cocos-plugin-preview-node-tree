"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LocatorDefine = void 0;
var LocatorDefine;
(function (LocatorDefine) {
    // 等待编辑器资源就绪的最大次数
    LocatorDefine.MAX_ATTEMPTS = 24;
    // 资源刚打开时等待子节点出现的轮数
    LocatorDefine.CHILD_RETRIES = 3;
    // 路径深度上限
    LocatorDefine.MAX_DEPTH = 128;
    // 等待下一次层级查询的间隔，单位毫秒
    LocatorDefine.RETRY_MS = 180;
    // 本机请求体上限，单位字节
    LocatorDefine.MAX_BYTES = 8192;
    // 编辑器查询超时，单位毫秒
    LocatorDefine.TIMEOUT_MS = 10000;
    // 本机定位路由
    LocatorDefine.ROUTE = "/preview-node-tree/locate";
})(LocatorDefine || (exports.LocatorDefine = LocatorDefine = {}));
