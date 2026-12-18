"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.post = void 0;
exports.load = load;
exports.unload = unload;
const Adapter_js_1 = require("./creator2/Adapter.js");
const Publish_js_1 = require("./creator3/Publish.js");
const Locator_js_1 = require("./shared/Locator.js");
const LocatorDefine_js_1 = require("./shared/LocatorDefine.js");
// 当前扩展独有的定位任务
const locator = new Locator_js_1.default();
// 仅持有本次注册的清理方法
let release;
// 编辑器原生预览定位接口
exports.post = [{
        url: LocatorDefine_js_1.LocatorDefine.ROUTE,
        handle: locator.handle.bind(locator),
    }];
/**
 * 注册当前编辑器版本的预览入口
 */
function load() {
    var _a, _b;
    if (release) {
        return;
    }
    const legacy = ((_b = (_a = Editor.versions) === null || _a === void 0 ? void 0 : _a.CocosCreator) === null || _b === void 0 ? void 0 : _b.startsWith("2.")) === true;
    const script = '<script data-preview-toolbar="preview-panel-devtools">{const tag=document.currentScript;'
        + 'window.addEventListener("load",()=>{import("./preview-node-tree/Preview.js")'
        + '.catch(e=>{tag.remove();console.warn("[preview-node-tree]",e.message)})},{once:true})}</script>';
    locator.start(legacy);
    try {
        if (legacy) {
            release = (0, Adapter_js_1.install)(script, exports.post[0].handle);
        }
        else {
            (0, Publish_js_1.install)(script);
            release = Publish_js_1.uninstall;
        }
    }
    catch (error) {
        locator.stop();
        console.warn("[preview-node-tree]", String(error));
    }
}
/**
 * 停止定位并撤销本次预览入口
 */
function unload() {
    locator.stop();
    const cleanup = release;
    release = undefined;
    cleanup === null || cleanup === void 0 ? void 0 : cleanup();
}
