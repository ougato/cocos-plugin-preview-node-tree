"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.install = install;
exports.prefabReturnScene = prefabReturnScene;
exports.request = request;
const fs_1 = require("fs");
const path_1 = require("path");
const LocatorDefine_js_1 = require("../shared/LocatorDefine.js");
/**
 * 仅在预览响应上插入入口，停用后不留项目文件
 * @param {string} entry 预览入口
 * @param {(req: LocatorTypes.Request, res: ServerResponse) => void} handle 定位处理函数
 * @returns {() => void} 解除当前中间件的方法
 */
function install(entry, handle) {
    const list = Editor.PreviewServer.userMiddlewares;
    if (!Array.isArray(list)) {
        throw new Error("当前编辑器没有提供预览中间件");
    }
    const serve = (req, res, next) => {
        var _a;
        const url = (_a = req.url) === null || _a === void 0 ? void 0 : _a.split("?")[0];
        if (url === LocatorDefine_js_1.LocatorDefine.ROUTE) {
            handle(req, res);
            return;
        }
        if (req.method === "GET" && url === "/") {
            const response = res;
            const send = response.send;
            response.send = (data) => {
                response.send = send;
                const html = typeof data === "string" && list.includes(serve)
                    ? data.replace(/<\/body>/i, () => entry + "</body>") : data;
                return send.call(res, html);
            };
        }
        if (req.method === "GET" && (url === null || url === void 0 ? void 0 : url.match(/^\/preview-node-tree\/[A-Z]\w*\.(js|css)$/))) {
            try {
                const data = (0, fs_1.readFileSync)((0, path_1.join)(__dirname, "../web", url.slice(url.lastIndexOf("/") + 1)));
                res.setHeader("Content-Type", url.endsWith(".js") ? "text/javascript" : "text/css");
                res.setHeader("Cache-Control", "no-store");
                res.end(data);
            }
            catch (error) {
                res.statusCode = 404;
                res.end();
            }
            return;
        }
        next();
    };
    list.push(serve);
    return () => {
        const index = list.indexOf(serve);
        if (index !== -1) {
            list.splice(index, 1);
        }
    };
}
/**
 * 预制体编辑模式切换另一预制体时，Creator 会先回到宿主场景
 * @param {unknown} previous 打开目标前的文件标识
 * @returns {string | undefined} 已确认的宿主场景资源标识
 */
function prefabReturnScene(previous) {
    var _a, _b;
    const scene = Editor.currentSceneUuid;
    if (typeof previous === "string"
        && ((_a = Editor.assetdb.uuidToUrl(previous)) === null || _a === void 0 ? void 0 : _a.endsWith(".prefab"))
        && scene
        && ((_b = Editor.assetdb.uuidToUrl(scene)) === null || _b === void 0 ? void 0 : _b.endsWith(".fire"))) {
        return scene;
    }
    return undefined;
}
/**
 * 转换旧版资源查询和场景消息
 * @param {string} action 查询操作
 * @param {string} uuid 目标资源标识
 * @returns {Promise<unknown>} 宿主返回后完成，通信失败或超时拒绝
 */
async function request(action, uuid) {
    if (action === "query-asset-info") {
        const url = Editor.assetdb.uuidToUrl(uuid);
        return {
            uuid: uuid,
            url: url,
            type: (url === null || url === void 0 ? void 0 : url.endsWith(".prefab")) ? "cc.Prefab" : "cc.SceneAsset",
        };
    }
    if (action === "open-asset") {
        const url = Editor.assetdb.uuidToUrl(uuid);
        if (url === null || url === void 0 ? void 0 : url.endsWith(".prefab")) {
            Editor.Ipc.sendToAll("scene:enter-prefab-edit-mode", uuid);
        }
        else if (url === null || url === void 0 ? void 0 : url.endsWith(".fire")) {
            Editor.Ipc.sendToAll("scene:open-by-uuid", uuid);
        }
        else {
            throw new Error("目标不是场景或预制体");
        }
        return;
    }
    return new Promise((resolve, reject) => {
        if (action === "query-dirty") {
            Editor.Ipc.sendToPanel("scene", "scene:query-dirty-state", (err, state) => {
                if (err) {
                    reject(err);
                    return;
                }
                resolve(state === null || state === void 0 ? void 0 : state.dirty);
            }, LocatorDefine_js_1.LocatorDefine.TIMEOUT_MS);
            return;
        }
        Editor.Scene.callSceneScript("preview-node-tree", "query", action, (err, value) => {
            if (err) {
                reject(err);
                return;
            }
            resolve(value);
        }, LocatorDefine_js_1.LocatorDefine.TIMEOUT_MS);
    });
}
