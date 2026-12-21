"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.query = query;
/**
 * 只传递层级和预制体标识
 * @param {SceneNode} node 当前节点
 * @returns {LocatorTypes.Item} 可序列化的子树
 */
function snapshot(node) {
    var _a, _b, _c;
    const asset = (_b = (_a = node._prefab) === null || _a === void 0 ? void 0 : _a.asset) === null || _b === void 0 ? void 0 : _b._uuid;
    return {
        name: node.name,
        uuid: node.uuid,
        children: node.children.map(snapshot),
        prefab: asset ? { assetUuid: asset, fileId: (_c = node._prefab) === null || _c === void 0 ? void 0 : _c.fileId } : undefined,
    };
}
/**
 * 查询当前文件或层级，避免依赖旧版主进程的缓存
 * @param {Reply} event 宿主回调
 * @param {string} method 查询项目
 */
function query(event, method) {
    var _a, _b;
    try {
        const scene = cc.director.getScene();
        if (!scene) {
            event.reply(null, null);
            return;
        }
        const roots = scene.children.filter((node) => node.name !== "Editor Scene Background" && node.name !== "Editor Scene Foreground");
        const prefab = roots.length === 1 && !/^[a-f0-9-]{36}$/i.test(scene.uuid)
            ? (_b = (_a = roots[0]._prefab) === null || _a === void 0 ? void 0 : _a.asset) === null || _b === void 0 ? void 0 : _b._uuid : undefined;
        event.reply(null, method === "query-current-scene" ? prefab || scene.uuid : snapshot(scene));
    }
    catch (error) {
        event.reply(error instanceof Error ? error : new Error(String(error)));
    }
}
