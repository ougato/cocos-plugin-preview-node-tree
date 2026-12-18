import { PanelDefine } from "./PanelDefine.js";
import Picker from "./Picker.js";
import Properties from "./Properties.js";
import Tree from "./Tree.js";
class Preview {
    /**
     * 挂载预览按钮
     * @param {HTMLElement} toolbar 工具栏
     * @param {HTMLElement} content 游戏区域
     * @param {string} css 已加载的面板样式
     */
    constructor(toolbar, content, css) {
        // 工具栏入口
        this._toggle = document.createElement("button");
        // 当前页面级事件
        this._scope = new AbortController();
        // 加载状态与工具栏变化
        this._observer = new MutationObserver(() => this.layout());
        // 插件独立样式
        this._style = document.createElement("style");
        // 保留原始内边距
        this._padding = "";
        // 用户设置的宽度
        this._width = PanelDefine.WIDTH;
        this._toolbar = toolbar;
        this._content = content;
        this._style.textContent = css;
        document.head.append(this._style);
        try {
            const width = Number(localStorage.getItem(PanelDefine.WIDTH_KEY));
            if (Number.isFinite(width) && width >= PanelDefine.MIN_WIDTH) {
                this._width = width;
            }
        }
        catch {
            this._width = PanelDefine.WIDTH;
        }
        const button = this._toggle;
        button.id = PanelDefine.ID;
        button.title = "节点树";
        button.setAttribute("aria-label", "节点树");
        button.setAttribute("aria-expanded", "false");
        button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 7v5M5 16v-4h14v4"/><rect x="9" y="2" width="6" height="5" rx="1"/><rect x="2" y="16" width="6" height="5" rx="1"/><rect x="16" y="16" width="6" height="5" rx="1"/></svg>';
        button.onclick = () => {
            if (this._close) {
                this._close();
            }
            else if (!this._pending) {
                this.open().catch((error) => {
                    this._close?.();
                    button.title = "节点树加载失败，点击重试";
                    console.warn("[preview-node-tree]", String(error));
                });
            }
        };
        document.body.append(button);
        const signal = this._scope.signal;
        window.addEventListener("resize", () => this.layout(), {
            signal: signal,
        });
        window.addEventListener("pagehide", (event) => {
            this._pending?.abort();
            this._close?.();
            if (!event.persisted) {
                this._scope.abort();
                this._observer.disconnect();
                button.remove();
                this._style.remove();
                toolbar.removeAttribute("data-pnt-tools");
            }
        }, {
            signal: signal,
        });
        this._observer.observe(toolbar, {
            attributes: true,
            attributeFilter: ["class", "style"],
        });
        this._observer.observe(content, {
            attributes: true,
            attributeFilter: ["data-preview-pending"],
        });
        toolbar.setAttribute("data-pnt-tools", "");
        this.layout();
    }
    /**
     * 应用宽度并在窄窗口切换浮层
     */
    layout() {
        const bounds = this._toolbar.getBoundingClientRect();
        const edge = PanelDefine.EDGE;
        this._toggle.hidden = this._toolbar.classList.contains("hide");
        this._toggle.style.top = Math.max(0, bounds.top + (bounds.height - 34) / 2) + "px";
        this._toggle.disabled = this._toolbar.classList.contains("disabled") || this._content.hasAttribute("data-preview-pending");
        if (!this._panel) {
            return;
        }
        const limit = innerWidth - edge * 2;
        const docked = limit >= PanelDefine.MIN_WIDTH + PanelDefine.GAME_WIDTH;
        const width = Math.min(this._width, docked ? limit - PanelDefine.GAME_WIDTH : limit);
        this._panel.style.top = Math.max(36, bounds.bottom + edge) + "px";
        this._panel.style.width = width + "px";
        this._content.style.paddingRight = docked ? width + edge * 2 + "px" : this._padding;
    }
    /**
     * 加载实际引擎模块并建立面板
     * @returns {Promise<void>} 打开完成，模块加载失败时拒绝
     */
    async open() {
        const request = new AbortController();
        this._pending = request;
        const timeout = window.setTimeout(() => request.abort(), PanelDefine.STYLE_TIMEOUT_MS);
        const cancelled = new Promise((resolve) => {
            request.signal.addEventListener("abort", () => resolve(undefined), {
                once: true,
            });
        });
        try {
            const engine = window.cc?.ENGINE_VERSION?.startsWith("2.") ? window.cc : window.System?.import("cc") ?? window.cc;
            const cc = await Promise.race([engine, cancelled]);
            if (this._scope.signal.aborted || request.signal.aborted) {
                return;
            }
            if (!cc?.director?.getScene()) {
                this._toggle.title = "场景尚未加载，点击重试";
                return;
            }
            this.mount(cc);
        }
        finally {
            clearTimeout(timeout);
            this._pending = undefined;
        }
    }
    /**
     * 按面板生命周期绑定列表、属性和性能采样
     * @param {EngineTypes.Engine} cc 运行时引擎
     */
    mount(cc) {
        const panel = document.createElement("aside");
        panel.id = "cc-devtools-root";
        panel.innerHTML = `
            <div class="pnt-edge" role="separator" title="拖动调整宽度"></div>
            <header>节点树<button class="ccdev-picker" title="拾取节点 · Alt 切换重叠节点 · ↑ 选父节点 · Esc 退出" aria-label="拾取节点">⌖</button>
                <button class="pnt-stats" aria-label="性能信息">性能</button><button class="pnt-close" aria-label="关闭面板">×</button></header>
            <input type="search" placeholder="搜索节点" aria-label="搜索节点">
            <div class="pnt-tree" tabindex="0"></div>
            <div class="pnt-split" role="separator" title="拖动调整树高"></div>
            <header>属性<button class="pnt-link" title="在 Creator 中定位"></button></header>
            <div class="pnt-note" role="status"></div>
            <div class="pnt-fields"></div>
            <output hidden></output>`;
        const find = (selector) => {
            const item = panel.querySelector(selector);
            if (!item) {
                throw new Error("面板缺少 " + selector);
            }
            return item;
        };
        const search = find("input");
        const list = find(".pnt-tree");
        const stats = find("output");
        const properties = new Properties(cc, find(".pnt-fields"), find(".pnt-link"), find(".pnt-note"));
        const tree = new Tree(list, (item) => properties.show(item));
        const picker = new Picker(cc, find(".ccdev-picker"), () => properties.selected, (item) => {
            search.value = "";
            tree.reveal(item);
        });
        let scene = cc.director.getScene();
        let frames = cc.director.getTotalFrames();
        let time = performance.now();
        const refresh = () => {
            if (document.hidden) {
                return;
            }
            const current = cc.director.getScene();
            if (current !== scene) {
                picker.stop();
                scene = current;
                search.value = "";
            }
            tree.update(current, search.value.trim().toLowerCase());
            properties.update(current);
            const now = performance.now();
            if (!stats.hidden && now - time >= PanelDefine.STATS_MS) {
                const total = cc.director.getTotalFrames();
                const fps = 1000 * (total - frames) / (now - time);
                const data = cc.profiler?.stats ?? cc.profiler?._stats ?? {};
                const lines = ["FPS  " + fps.toFixed(1)];
                for (const [key, value] of Object.entries(data)) {
                    const metric = value.counter?._value;
                    if (key !== "fps" && Number.isFinite(metric)) {
                        lines.push(key + "  " + metric?.toFixed(2));
                    }
                }
                stats.textContent = lines.join("\n");
                frames = total;
                time = now;
            }
        };
        const resize = new ResizeObserver(() => tree.paint());
        const interval = window.setInterval(() => {
            try {
                refresh();
            }
            catch (error) {
                this._close?.();
                console.warn("[preview-node-tree] 更新已停止", String(error));
            }
        }, PanelDefine.SAMPLE_MS);
        const sceneEvent = cc.Director?.EVENT_BEFORE_SCENE_LAUNCH;
        const reset = () => {
            picker.stop();
            tree.update(null, "");
            properties.show(null);
        };
        this._padding = this._content.style.paddingRight;
        this._panel = panel;
        this._close = () => {
            this._close = undefined;
            clearInterval(interval);
            resize.disconnect();
            if (sceneEvent) {
                cc.director.off(sceneEvent, reset);
            }
            picker.stop();
            properties.show(null);
            panel.remove();
            this._content.style.paddingRight = this._padding;
            this._panel = undefined;
            this._toggle.setAttribute("aria-expanded", "false");
            window.dispatchEvent(new Event("resize"));
        };
        if (sceneEvent) {
            cc.director.on(sceneEvent, reset);
        }
        this._toggle.title = "节点树";
        this._toggle.setAttribute("aria-expanded", "true");
        find(".pnt-close").onclick = this._close;
        find(".pnt-stats").onclick = () => {
            stats.hidden = !stats.hidden;
            refresh();
        };
        search.oninput = refresh;
        search.onkeydown = (event) => event.stopPropagation();
        panel.onkeydown = (event) => {
            event.stopPropagation();
            if (event.key === "Escape") {
                if (search.value) {
                    search.value = "";
                    refresh();
                }
                else {
                    this._close?.();
                }
            }
        };
        document.body.append(panel);
        this.layout();
        this.drag(find(".pnt-edge"), true);
        this.drag(find(".pnt-split"), false);
        resize.observe(list);
        window.dispatchEvent(new Event("resize"));
        refresh();
    }
    /**
     * 使用指针捕获调整宽度和上下分隔
     * @param {HTMLElement} handle 拖动手柄
     * @param {boolean} horizontal 是否为横向调整
     */
    drag(handle, horizontal) {
        handle.onpointerdown = (event) => {
            handle.setPointerCapture(event.pointerId);
            event.preventDefault();
        };
        handle.onpointermove = (event) => {
            const panel = this._panel;
            if (!panel || !handle.hasPointerCapture(event.pointerId)) {
                return;
            }
            if (horizontal) {
                this._width = Math.max(PanelDefine.MIN_WIDTH, innerWidth - event.clientX - PanelDefine.EDGE);
                this.layout();
            }
            else {
                const bounds = panel.getBoundingClientRect();
                const height = Math.max(50, Math.min(bounds.height - 180, event.clientY - bounds.top - 80));
                panel.style.setProperty("--tree", height + "px");
            }
        };
        handle.onlostpointercapture = () => {
            if (horizontal) {
                window.dispatchEvent(new Event("resize"));
                try {
                    localStorage.setItem(PanelDefine.WIDTH_KEY, String(this._width));
                }
                catch {
                    handle.title = "当前浏览器无法保存宽度";
                }
            }
        };
    }
}
/**
 * 样式加载完成后挂载，失败时释放工具栏等待标记
 * @returns {Promise<void>} 入口安装或取消后完成
 */
async function start() {
    const toolbar = document.querySelector(".toolbar");
    const content = document.getElementById("content");
    const marker = document.querySelector('script[data-preview-toolbar="preview-panel-devtools"]');
    const task = new AbortController();
    const abort = () => task.abort();
    const timeout = setTimeout(abort, PanelDefine.STYLE_TIMEOUT_MS);
    window.addEventListener("pagehide", abort);
    try {
        const response = await fetch(new URL("./Panel.css", import.meta.url), {
            signal: task.signal,
            mode: "same-origin",
        });
        if (!response.ok || !response.headers.get("content-type")?.includes("text/css")) {
            throw new Error("面板样式不可用");
        }
        const css = await response.text();
        if (toolbar
            && content
            && !task.signal.aborted
            && !document.getElementById(PanelDefine.ID)) {
            new Preview(toolbar, content, css);
        }
    }
    catch (error) {
        if (!task.signal.aborted) {
            console.warn("[preview-node-tree]", String(error));
        }
    }
    finally {
        clearTimeout(timeout);
        window.removeEventListener("pagehide", abort);
        marker?.remove();
    }
}
void start();
