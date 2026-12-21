"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.methods = void 0;
exports.methods = {
    /**
     * 只在定位时读取编辑态预制体标识
     * @returns {Record<string, string>} 节点 UUID 与文件内标识映射
     */
    queryIdentities() {
        var _a, _b;
        const cc = require("cc");
        const scene = cc.director.getScene();
        const identities = Object.create(null);
        const nodes = scene ? [scene] : [];
        while (nodes.length) {
            const node = nodes.pop();
            if (!node) {
                continue;
            }
            const fileId = (_b = ((_a = node.prefab) !== null && _a !== void 0 ? _a : node._prefab)) === null || _b === void 0 ? void 0 : _b.fileId;
            if (fileId) {
                identities[node.uuid] = fileId;
            }
            for (const child of node.children) {
                nodes.push(child);
            }
        }
        return identities;
    },
};
