"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const Adapter_js_1 = require("../creator2/Adapter.js");
const LocatorDefine_js_1 = require("./LocatorDefine.js");
const WindowFocus_js_1 = require("./WindowFocus.js");
class Locator {
    constructor() {
        // 旧版消息转发方式
        this._legacy = false;
        // Windows 原生窗口激活会话
        this._windowFocus = new WindowFocus_js_1.default();
    }
    /**
     * 启用本次会话
     * @param {boolean} legacy 是否为旧版编辑器
     */
    start(legacy) {
        this.stop();
        this._legacy = legacy;
        this._session = {};
        this._windowFocus.start();
    }
    /**
     * 终止当前会话和未完成的编辑器请求
     */
    stop() {
        var _a;
        this._session = undefined;
        (_a = this._task) === null || _a === void 0 ? void 0 : _a.cancel();
        this._task = undefined;
        this._windowFocus.stop();
    }
    /**
     * 限制定位来源、体积和并发数
     * @param {LocatorTypes.Request} req 当前预览请求
     * @param {ServerResponse} res 原生响应
     * @returns {Promise<void>} 请求完成或取消后结束
     */
    async handle(req, res) {
        var _a;
        const reply = (status, message) => {
            if (res.destroyed || res.writableEnded) {
                return;
            }
            res.writeHead(status, {
                "Content-Type": "application/json; charset=utf-8",
                "Cache-Control": "no-store",
            });
            res.end(JSON.stringify({
                message: message,
            }));
        };
        const session = this._session;
        if (!session) {
            return reply(503, "节点检查器未启用");
        }
        const { host, origin, referer } = req.headers;
        // 调试浏览器可能省略 Origin，仅接受有同源页面及 Fetch Metadata 佐证的请求
        const sameOrigin = origin === "http://" + host
            || (origin === undefined
                && req.headers["sec-fetch-site"] === "same-origin"
                && Boolean(referer === null || referer === void 0 ? void 0 : referer.startsWith("http://" + host + "/")));
        if (!["::1", "127.0.0.1", "::ffff:127.0.0.1"].includes((_a = req.socket.remoteAddress) !== null && _a !== void 0 ? _a : "")
            || !host
            || !/^(localhost|127\.0\.0\.1):\d+$/.test(host)
            || !sameOrigin
            || req.socket.localPort !== Number(host.split(":")[1])) {
            return reply(403, "仅允许本机当前项目预览");
        }
        if (req.method !== "POST" || req.headers["content-type"] !== "application/json") {
            return reply(400, "请求格式无效");
        }
        if (Number(req.headers["content-length"]) > LocatorDefine_js_1.LocatorDefine.MAX_BYTES) {
            return reply(413, "路径过长");
        }
        if (this._task) {
            return reply(409, "正在定位，请稍后重试");
        }
        let rejectTask;
        const cancelled = new Promise((_, reject) => {
            rejectTask = reject;
        });
        const task = {
            stopped: false,
            cancel: () => {
                var _a;
                task.stopped = true;
                (_a = task.cancelFocus) === null || _a === void 0 ? void 0 : _a.call(task);
                rejectTask(new Error("定位已取消"));
            },
        };
        this._task = task;
        const timer = setTimeout(task.cancel, LocatorDefine_js_1.LocatorDefine.TIMEOUT_MS);
        res.once("close", task.cancel);
        try {
            const data = await Promise.race([this.read(req), cancelled]);
            if (!this.valid(data)) {
                return reply(400, "节点路径无效");
            }
            if (session !== this._session || task.stopped) {
                return reply(503, "定位已取消");
            }
            const result = await Promise.race([this.locate(data, task), cancelled]);
            reply(200, result);
        }
        catch (error) {
            if (error instanceof SyntaxError) {
                return reply(400, "请求格式无效");
            }
            reply(503, "编辑器定位未完成，请确认场景就绪后重试");
        }
        finally {
            clearTimeout(timer);
            res.off("close", task.cancel);
            if (this._task === task) {
                this._task = undefined;
            }
        }
    }
    /**
     * 读取受限的预览请求
     * @param {LocatorTypes.Request} req 编辑器请求
     * @returns {Promise<unknown>} 解析完成返回数据，内容损坏或过大时拒绝
     */
    async read(req) {
        if (req.body !== undefined || req.readableEnded) {
            return req.body;
        }
        let body = "";
        req.setEncoding("utf8");
        for await (const chunk of req) {
            body += chunk;
            if (Buffer.byteLength(body) > LocatorDefine_js_1.LocatorDefine.MAX_BYTES) {
                throw new SyntaxError("请求过长");
            }
        }
        return JSON.parse(body);
    }
    /**
     * 校验文件与路径参数
     * @param {unknown} data 外部输入
     * @returns {data is LocatorTypes.Target} 是否为可处理的定位目标
     */
    valid(data) {
        if (!data || typeof data !== "object") {
            return false;
        }
        const target = data;
        return typeof target.uuid === "string"
            && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(target.uuid)
            && Array.isArray(target.path)
            && target.path.length <= LocatorDefine_js_1.LocatorDefine.MAX_DEPTH
            && target.path.every((name) => typeof name === "string" && name.length > 0 && !/[\/\\\x00-\x1f]/.test(name))
            && (target.identities === undefined
                || (Array.isArray(target.identities)
                    && target.identities.length === target.path.length
                    && target.identities.every((id) => id === null
                        || (typeof id === "string" && /^[a-zA-Z0-9_+\/-]{1,128}$/.test(id)))))
            && (target.partial === undefined || typeof target.partial === "boolean")
            && Buffer.byteLength(JSON.stringify(target)) <= LocatorDefine_js_1.LocatorDefine.MAX_BYTES;
    }
    /**
     * 按文件和逐级持久标识定位，切换文件前核对脏状态
     * @param {LocatorTypes.Target} target 目标节点
     * @param {Task} task 当前任务
     * @returns {Promise<string>} 选择后返回提示，编辑器通信中断时拒绝
     */
    async locate(target, task) {
        var _a, _b;
        const { uuid, path, identities } = target;
        const query = async (module, action, ...args) => {
            if (task.stopped) {
                throw new Error("定位已取消");
            }
            const value = this._legacy
                ? await (0, Adapter_js_1.request)(action, uuid)
                : await Editor.Message.request(module, action, ...args);
            if (task.stopped) {
                throw new Error("定位已取消");
            }
            return value;
        };
        const current = () => query("scene", "query-current-scene");
        const selection = () => this._legacy ? Editor.Selection.curSelection("node") : Editor.Selection.getSelected("node");
        const info = await query("asset-db", "query-asset-info", uuid);
        if ((info === null || info === void 0 ? void 0 : info.uuid) !== uuid || !((_a = info.url) === null || _a === void 0 ? void 0 : _a.startsWith("db://assets/"))) {
            return "项目中没有对应的文件";
        }
        const prefab = info.type === "cc.Prefab" && info.url.endsWith(".prefab");
        const scene = info.type === "cc.SceneAsset" && info.url.endsWith(this._legacy ? ".fire" : ".scene");
        if (!prefab
            && !(scene
                && path.length)) {
            return "未找到有效的预制体或场景节点";
        }
        const previous = await current();
        const returnScene = this._legacy && prefab && previous !== uuid ? (0, Adapter_js_1.prefabReturnScene)(previous) : undefined;
        const changed = "当前文件已变化，已停止定位";
        if (previous !== uuid) {
            if (await query("scene", "query-dirty") !== false) {
                return "当前文件有未保存的修改，请保存后再定位";
            }
            if (await current() !== previous) {
                return changed;
            }
            await query("asset-db", "open-asset", uuid);
        }
        let arrived = false;
        let retried = false;
        let childRetries = 0;
        for (let attempt = 0; attempt < LocatorDefine_js_1.LocatorDefine.MAX_ATTEMPTS; attempt++) {
            if (attempt) {
                await new Promise((resolve) => {
                    setTimeout(resolve, LocatorDefine_js_1.LocatorDefine.RETRY_MS);
                });
            }
            const id = attempt === 0 && previous === uuid ? previous : await current();
            if (id !== uuid) {
                if (arrived
                    || (id
                        && id !== previous
                        && id !== returnScene)) {
                    return changed;
                }
                continue;
            }
            arrived = true;
            let node = await query("scene", "query-node-tree");
            if (!(node === null || node === void 0 ? void 0 : node.children)) {
                continue;
            }
            if (prefab) {
                const roots = node.children.flatMap((child) => child.name === "should_hide_in_hierarchy" ? child.children || [] : [child]).filter((child) => { var _a; return ((_a = child.prefab) === null || _a === void 0 ? void 0 : _a.assetUuid) === uuid; });
                if (!roots.length) {
                    continue;
                }
                if (roots.length > 1) {
                    return "存在多个预制体根节点，未选择";
                }
                node = roots[0];
            }
            const fileIds = prefab && !this._legacy && (identities === null || identities === void 0 ? void 0 : identities.some(Boolean))
                ? await query("scene", "execute-scene-script", {
                    name: "preview-node-tree",
                    method: "queryIdentities",
                    args: [],
                }) : undefined;
            let matched = 0;
            for (const name of path) {
                const identity = identities === null || identities === void 0 ? void 0 : identities[matched];
                const children = (_b = node.children) === null || _b === void 0 ? void 0 : _b.filter((child) => {
                    var _a, _b;
                    if (!identity) {
                        return child.name === name;
                    }
                    return (prefab ? (_a = fileIds === null || fileIds === void 0 ? void 0 : fileIds[child.uuid]) !== null && _a !== void 0 ? _a : (_b = child.prefab) === null || _b === void 0 ? void 0 : _b.fileId : child.uuid) === identity;
                });
                if (!(children === null || children === void 0 ? void 0 : children.length)) {
                    break;
                }
                if (children.length > 1) {
                    return identity ? "节点标识重复，未选择" : "同级存在重名节点，未选择";
                }
                node = children[0];
                matched++;
            }
            if (matched < path.length
                && previous !== uuid
                && childRetries < LocatorDefine_js_1.LocatorDefine.CHILD_RETRIES) {
                childRetries++;
                continue;
            }
            if (matched < path.length && (identities === null || identities === void 0 ? void 0 : identities[matched])) {
                return "节点标识已变化，请刷新预览后重试";
            }
            if ((!prefab
                && !matched)
                || !node.uuid) {
                return "未找到可定位的节点";
            }
            if (await current() !== uuid) {
                return changed;
            }
            Editor.Selection.clear("node");
            Editor.Selection.select("node", node.uuid);
            let selected = selection();
            if (previous !== uuid || selected.length !== 1 || selected[0] !== node.uuid) {
                if (await current() !== uuid) {
                    return changed;
                }
                selected = selection();
            }
            if (!selected.includes(node.uuid)) {
                if (selected.length || retried) {
                    return "未确认节点选择";
                }
                retried = true;
                continue;
            }
            const warning = target.partial || matched < path.length ? "原节点不在文件中，已定位上级 " + node.name : "";
            const focused = await this.focus(task);
            if (await current() !== uuid) {
                return changed;
            }
            const confirmed = selection();
            if (!confirmed.includes(node.uuid)) {
                if (confirmed.length || retried) {
                    return "未确认节点选择";
                }
                retried = true;
                continue;
            }
            return focused ? warning : (warning || "节点已选中") + "，Creator 未能切到前台";
        }
        return "目标文件尚未就绪，请重试";
    }
    /**
     * 激活当前项目唯一的编辑器主窗口并确认焦点
     * @param {Task} task 当前定位任务
     * @returns {Promise<boolean>} 是否已聚焦
     */
    async focus(task) {
        var _a;
        try {
            const windows = require("electron").BrowserWindow.getAllWindows();
            const title = this._legacy ? /^(?:【[^】]+】\s*)?Cocos Creator - .+$/ : / - Cocos Creator 3\.\d+\.\d+\s*$/;
            const targets = windows.filter((win) => !win.isDestroyed() && !win.getParentWindow() && title.test(win.getTitle()));
            if (targets.length !== 1 || task.stopped) {
                return false;
            }
            const win = targets[0];
            if (task.stopped || win.isDestroyed()) {
                return false;
            }
            if (win.isMinimized()) {
                win.restore();
            }
            if (!win.isVisible()) {
                win.show();
            }
            (_a = win.moveTop) === null || _a === void 0 ? void 0 : _a.call(win);
            win.focus();
            if (process.platform === "win32") {
                const focused = await this._windowFocus.activate(win.getNativeWindowHandle(), task);
                return focused && !win.isDestroyed();
            }
            await new Promise((resolve) => {
                setTimeout(resolve, LocatorDefine_js_1.LocatorDefine.FOCUS_VERIFY_MS);
            });
            return !task.stopped && !win.isDestroyed() && win.isFocused();
        }
        catch {
            return false;
        }
    }
}
exports.default = Locator;
