import Tree from "./Tree.js";
import { PanelDefine } from "./PanelDefine.js";
export default class Picker {
    /**
     * 初始化画布拾取
     * @param {EngineTypes.Engine} cc 引擎导出
     * @param {HTMLButtonElement} button 开关按钮
     * @param {() => Item | null} selected 当前选择
     * @param {(item: Item) => void} reveal 选中回调
     */
    constructor(cc, button, selected, reveal) {
        // 单行文字的复用量尺
        this._measure = document.createElement("canvas").getContext("2d");
        this._cc = cc;
        this._button = button;
        this._selected = selected;
        this._reveal = reveal;
        button.onclick = () => this._session ? this.stop() : this.start();
    }
    /**
     * 恢复游戏输入
     */
    stop() {
        this._session?.abort();
        this._session = undefined;
        this._button.setAttribute("aria-pressed", "false");
    }
    /**
     * 在画布上层捕获指针并合并同帧的悬停事件
     */
    start() {
        const canvas = document.querySelector("#GameCanvas");
        const scene = this._cc.director.getScene();
        if (!canvas || !scene) {
            return;
        }
        this._session = new AbortController();
        const signal = this._session.signal;
        this._button.setAttribute("aria-pressed", "true");
        const surface = document.createElement("div");
        surface.id = "pnt-pick";
        surface.innerHTML = '<svg width="100%" height="100%"><polygon fill="#64baff26" stroke="#70d6ff" stroke-width="2"/></svg><span></span>';
        document.body.append(surface);
        let frame = 0;
        let down;
        let pointer;
        let chosen;
        let cycle;
        let dirty = true;
        let last = 0;
        const pick = (event, all) => {
            const rect = canvas.getBoundingClientRect();
            const x = (event.clientX - rect.left) / rect.width;
            const y = (rect.bottom - event.clientY) / rect.height;
            const hits = this.candidates(scene, canvas, x, y, all);
            if (all
                && hits.length
                && cycle
                && Math.hypot(event.clientX - cycle.clientX, event.clientY - cycle.clientY) < PanelDefine.CYCLE_PX) {
                const index = hits.findIndex((hit) => hit.item === chosen?.item);
                return hits[(index + 1) % hits.length];
            }
            return hits[0];
        };
        const fail = (error) => {
            this.stop();
            console.warn("[preview-node-tree] 拾取已停止", String(error));
        };
        const update = (now) => {
            try {
                draw(now);
            }
            catch (error) {
                fail(error);
            }
        };
        const draw = (now) => {
            if (!canvas.isConnected || this._cc.director.getScene() !== scene) {
                this.stop();
                return;
            }
            if (dirty || now - last > PanelDefine.HOVER_MS) {
                const rect = canvas.getBoundingClientRect();
                Object.assign(surface.style, {
                    left: rect.left + "px",
                    top: rect.top + "px",
                    width: rect.width + "px",
                    height: rect.height + "px",
                });
                if (chosen && !Tree.contains(chosen.item, scene)) {
                    chosen = undefined;
                }
                this.outline(surface, canvas, pointer ? pick(pointer, false) : chosen);
                last = now;
                dirty = false;
            }
            frame = requestAnimationFrame(update);
        };
        surface.onpointermove = (event) => {
            pointer = event;
            dirty = true;
        };
        surface.onpointerleave = () => {
            pointer = undefined;
            dirty = true;
        };
        surface.onpointerdown = (event) => {
            if (event.isPrimary && event.button === 0) {
                down = event;
                surface.setPointerCapture(event.pointerId);
            }
        };
        surface.onpointercancel = () => {
            down = undefined;
        };
        surface.onpointerup = (event) => {
            const start = down;
            down = undefined;
            if (!start || Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > PanelDefine.DRAG_PX) {
                return;
            }
            if (scene !== this._cc.director.getScene()) {
                this.stop();
                return;
            }
            try {
                chosen = pick(event, event.altKey);
            }
            catch (error) {
                fail(error);
                return;
            }
            cycle = event;
            pointer = undefined;
            dirty = true;
            if (chosen) {
                this._reveal(chosen.item);
            }
        };
        const blocked = [
            "wheel", "contextmenu", "pointerdown", "pointerup", "pointermove", "click",
            "touchstart", "touchmove", "touchend", "mousedown", "mouseup", "mousemove", "dblclick",
        ];
        for (const type of blocked) {
            surface.addEventListener(type, (event) => {
                event.stopPropagation();
                if (event.cancelable) {
                    event.preventDefault();
                }
            }, {
                passive: false,
            });
        }
        window.addEventListener("keydown", (event) => {
            if (event.key === "Escape") {
                this.stop();
            }
            else if (event.key === "ArrowUp" && !(event.target instanceof HTMLInputElement)) {
                const parent = this._selected()?.parent;
                if (parent && parent !== scene) {
                    chosen = { item: parent, camera: chosen?.camera };
                    this._reveal(parent);
                    pointer = undefined;
                    dirty = true;
                }
            }
            else {
                return;
            }
            event.preventDefault();
            event.stopImmediatePropagation();
        }, {
            signal: signal,
            capture: true,
        });
        signal.addEventListener("abort", () => {
            cancelAnimationFrame(frame);
            surface.remove();
        });
        update(performance.now());
    }
    /**
     * 按相机和绘制逆序命中可见 UI
     * @param {Item} scene 场景根节点
     * @param {HTMLCanvasElement} canvas 游戏画布
     * @param {number} x 归一化横坐标
     * @param {number} y 归一化纵坐标
     * @param {boolean} all 是否保留重叠项
     * @returns {Hit[]} 命中列表
     */
    candidates(scene, canvas, x, y, all) {
        const cc = this._cc;
        const hits = [];
        const seen = new Set();
        const cameras = cc.UITransform
            ? scene.getComponentsInChildren(cc.Camera).filter((c) => c.enabledInHierarchy && !c.targetTexture)
                .sort((a, b) => b.priority - a.priority)
            : [cc.Camera.main];
        const screen = new cc.Vec2(x * canvas.width, y * canvas.height);
        const rendererType = cc.UIRenderer ?? cc.RenderComponent;
        for (const camera of cameras) {
            let world;
            if (cc.UITransform && camera) {
                world = camera.screenToWorld(new cc.Vec3(screen.x, screen.y, 0));
            }
            else {
                const size = cc.view.getVisibleSize();
                const origin = cc.view.getVisibleOrigin();
                const point = new cc.Vec2(origin.x + x * size.width, origin.y + y * size.height);
                world = camera?.getScreenToWorldPoint(point) ?? point;
            }
            const visit = (item) => {
                if (!item.activeInHierarchy || item.opacity === 0) {
                    return;
                }
                const opacity = cc.UIOpacity && item.getComponent(cc.UIOpacity);
                if (opacity?.enabledInHierarchy && opacity.opacity === 0) {
                    return;
                }
                const mask = cc.Mask && item.getComponent(cc.Mask);
                if (mask?.enabledInHierarchy
                    && typeof mask.isHit === "function"
                    && !mask.isHit(new cc.Vec2(world.x, world.y))) {
                    return;
                }
                for (let index = item.children.length - 1; index >= 0; index--) {
                    visit(item.children[index]);
                    if (!all && hits.length) {
                        return;
                    }
                }
                if (mask?.enabledInHierarchy
                    || (cc.UITransform
                        && camera
                        && !(camera.visibility & Number(item.layer)))) {
                    return;
                }
                const renderer = rendererType
                    ? item.getComponent(rendererType)
                    : (cc.Label && item.getComponent(cc.Label)) ?? (cc.Sprite && item.getComponent(cc.Sprite));
                if (!renderer?.enabledInHierarchy
                    || renderer.color?.a === 0
                    || (cc.Sprite && renderer instanceof cc.Sprite && !renderer.spriteFrame)) {
                    return;
                }
                const ui = (cc.UITransform ? item.getComponent(cc.UITransform) : item);
                if (!ui?.width || !ui.height) {
                    return;
                }
                const local = ui.convertToNodeSpaceAR(world);
                const dx = local.x + ui.width * ui.anchorX;
                const dy = local.y + ui.height * ui.anchorY;
                if (dx < 0
                    || dy < 0
                    || dx > ui.width
                    || dy > ui.height
                    || (cc.UITransform && ui.hitTest && !ui.hitTest(screen))) {
                    return;
                }
                if (cc.Label
                    && renderer instanceof cc.Label
                    && !this.overText(renderer, ui, dx, dy)) {
                    return;
                }
                if (!seen.has(item)) {
                    seen.add(item);
                    hits.push({
                        item: item,
                        camera: camera,
                    });
                }
            };
            for (let index = scene.children.length - 1; index >= 0; index--) {
                visit(scene.children[index]);
                if (!all && hits.length) {
                    break;
                }
            }
            if (!all && hits.length) {
                break;
            }
        }
        return hits;
    }
    /**
     * 单行系统字体仅按实际文字范围优先命中
     * @param {EngineTypes.Model} label 文本组件
     * @param {EngineTypes.Rect} ui 布局尺寸
     * @param {number} x 局部横坐标
     * @param {number} y 局部纵坐标
     * @returns {boolean} 是否命中文字
     */
    overText(label, ui, x, y) {
        const text = String(label.string ?? "");
        if (!text
            || label.font
            || text.includes("\n")
            || !this._measure) {
            return !!text;
        }
        const size = Number(label.actualFontSize || label.fontSize);
        this._measure.font = (label.isBold ? "bold " : "") + size + "px " + (label.fontFamily || "sans-serif");
        const width = this._measure.measureText(text).width + Number(label.spacingX || 0) * (text.length - 1);
        const height = Math.max(size, Number(label.lineHeight));
        const left = (ui.width - width) * Number(label.horizontalAlign) / 2;
        const top = (ui.height - height) * Number(label.verticalAlign) / 2;
        return width >= ui.width || (x >= left && x <= left + width && ui.height - y >= top && ui.height - y <= top + height);
    }
    /**
     * 将旋转后的四个顶点投影到遮罩并显示节点名
     * @param {HTMLElement} surface 拾取遮罩
     * @param {HTMLCanvasElement} canvas 游戏画布
     * @param {Hit} hit 当前命中结果
     */
    outline(surface, canvas, hit) {
        const cc = this._cc;
        const polygon = surface.querySelector("polygon");
        const label = surface.querySelector("span");
        const ui = hit && (cc.UITransform ? hit.item.getComponent(cc.UITransform) : hit.item);
        if (!ui
            || !hit
            || !polygon
            || !label) {
            polygon?.removeAttribute("points");
            if (label) {
                label.hidden = true;
            }
            return;
        }
        const rect = canvas.getBoundingClientRect();
        const points = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => {
            const dx = (x - ui.anchorX) * ui.width;
            const dy = (y - ui.anchorY) * ui.height;
            if (cc.UITransform && hit.camera) {
                const point = hit.camera.worldToScreen(ui.convertToWorldSpaceAR(new cc.Vec3(dx, dy, 0)));
                return [point.x * rect.width / canvas.width, rect.height - point.y * rect.height / canvas.height];
            }
            const world = ui.convertToWorldSpaceAR(new cc.Vec2(dx, dy));
            const point = hit.camera?.getWorldToScreenPoint(world) ?? world;
            const origin = cc.view.getVisibleOrigin();
            const size = cc.view.getVisibleSize();
            return [(point.x - origin.x) * rect.width / size.width, rect.height * (1 - (point.y - origin.y) / size.height)];
        });
        polygon.setAttribute("points", points.map((pair) => pair.join(",")).join(" "));
        label.hidden = false;
        label.textContent = hit.item.name;
        label.style.left = Math.max(0, points[0][0]) + "px";
        label.style.top = Math.max(0, points[2][1] - 26) + "px";
    }
}
