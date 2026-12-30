import { PanelDefine } from "./PanelDefine.js";
import DockPanel from "./DockPanel.js";
import Picker from "./Picker.js";
import Properties from "./Properties.js";
import Tree from "./Tree.js";
class Preview {
    /**
     * 挂载预览按钮
     * @param {HTMLElement} toolbar 工具栏
     * @param {HTMLElement} content 游戏区域
     * @param {string} css 已加载的面板样式
     * @param {number} order 工具栏排列序号
     */
    constructor(toolbar, content, css, order) {
        // 工具栏入口
        this._toggle = document.createElement("button");
        // 当前页面级事件
        this._scope = new AbortController();
        // 加载状态与工具栏变化
        this._observer = new MutationObserver(() => this.layout());
        // 工具栏尺寸变化
        this._resize = new ResizeObserver(() => this.layout());
        // 插件独立样式
        this._style = document.createElement("style");
        this._toolbar = toolbar;
        this._content = content;
        this._style.textContent = css;
        document.head.append(this._style);
        const button = this._toggle;
        button.id = PanelDefine.ID;
        button.style.order = String(order);
        button.classList.add("preview-dock-toggle");
        button.dataset.panelToggle = PanelDefine.DOCK_ID;
        button.title = "节点树";
        button.setAttribute("aria-label", "节点树");
        button.setAttribute("aria-expanded", "false");
        button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 7v5M5 16v-4h14v4"/><rect x="9" y="2" width="6" height="5" rx="1"/><rect x="2" y="16" width="6" height="5" rx="1"/><rect x="16" y="16" width="6" height="5" rx="1"/></svg>';
        button.onclick = () => {
            if (this._dock) {
                this._dock.toggle();
            }
            else if (!this._pending) {
                const popup = DockPanel.preparePopup(PanelDefine.DOCK_ID, PanelDefine.WIDTH);
                this.open(popup).catch((error) => {
                    this._close?.();
                    button.title = "节点树加载失败，点击重试";
                    console.warn("[preview-node-tree]", String(error));
                });
            }
        };
        let end = toolbar.querySelector(`:scope > [${PanelDefine.TOOLBAR_END_ATTRIBUTE}]`);
        if (!end) {
            end = document.createElement("div");
            end.setAttribute(PanelDefine.TOOLBAR_END_ATTRIBUTE, "");
            toolbar.append(end);
        }
        end.append(button);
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
                this._resize.disconnect();
                button.remove();
                if (!end.childElementCount) {
                    end.remove();
                }
                this._style.remove();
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
        this._resize.observe(toolbar);
        this.layout();
    }
    /**
     * 同步工具栏入口可用状态
     */
    layout() {
        const isHidden = this._toolbar.classList.contains("hide");
        const isDisabled = this._toolbar.classList.contains("disabled") || this._content.hasAttribute("data-preview-pending");
        if (this._toggle.hidden !== isHidden) {
            this._toggle.hidden = isHidden;
        }
        if (this._toggle.disabled !== isDisabled) {
            this._toggle.disabled = isDisabled;
        }
    }
    /**
     * 加载实际引擎模块并建立面板
     * @param {Window | null | undefined} popup 用户点击时创建的独立窗口
     * @returns {Promise<void>} 打开完成，模块加载失败时拒绝
     */
    async open(popup) {
        const request = new AbortController();
        this._pending = request;
        const cancelPopup = () => request.abort();
        popup?.addEventListener("pagehide", cancelPopup, {
            once: true,
        });
        const timeout = window.setTimeout(() => request.abort(), PanelDefine.STYLE_TIMEOUT_MS);
        const cancelled = new Promise((resolve) => {
            request.signal.addEventListener("abort", () => {
                popup?.close();
                resolve(undefined);
            }, {
                once: true,
            });
        });
        try {
            const engine = window.cc?.ENGINE_VERSION?.startsWith("2.") ? window.cc : window.System?.import("cc") ?? window.cc;
            const cc = await Promise.race([engine, cancelled]);
            if (this._scope.signal.aborted || request.signal.aborted || popup?.closed) {
                return;
            }
            if (!cc?.director?.getScene()) {
                this._toggle.title = "场景尚未加载，点击重试";
                return;
            }
            popup?.removeEventListener("pagehide", cancelPopup);
            this.mount(cc, popup);
        }
        finally {
            popup?.removeEventListener("pagehide", cancelPopup);
            if (!this._dock) {
                popup?.close();
            }
            clearTimeout(timeout);
            this._pending = undefined;
        }
    }
    /**
     * 按面板生命周期绑定列表、属性和拾取
     * @param {EngineTypes.Engine} cc 运行时引擎
     * @param {Window | null | undefined} popup 用户点击时创建的独立窗口
     */
    mount(cc, popup) {
        const panel = document.createElement("aside");
        panel.id = "cc-devtools-root";
        panel.innerHTML = `
            <header>节点树
                <button class="ccdev-picker" type="button" title="拾取节点 · Alt 切换重叠节点 · ↑ 选父节点 · Esc 退出" aria-label="拾取节点" aria-pressed="false">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M3 9V5a2 2 0 0 1 2-2h4M15 3h4a2 2 0 0 1 2 2v4M3 15v4a2 2 0 0 0 2 2h4M10 10l11 4-5 2-2 5z"/>
                    </svg>
                </button>
                <button class="pnt-close" type="button" aria-label="关闭面板">×</button>
            </header>
            <input type="search" placeholder="搜索节点" aria-label="搜索节点">
            <div class="pnt-tree" tabindex="0"></div>
            <div class="pnt-split" role="separator" title="拖动调整树高"></div>
            <header>属性<button class="pnt-link" title="在 Creator 中定位"></button></header>
            <div class="pnt-note" role="status"></div>
            <div class="pnt-fields"></div>`;
        const find = (selector) => {
            const item = panel.querySelector(selector);
            if (!item) {
                throw new Error("面板缺少 " + selector);
            }
            return item;
        };
        const search = find("input");
        const list = find(".pnt-tree");
        const properties = new Properties(cc, find(".pnt-fields"), find(".pnt-link"), find(".pnt-note"));
        const tree = new Tree(list, (item) => properties.show(item));
        const picker = new Picker(cc, find(".ccdev-picker"), () => properties.selected, (item) => {
            search.value = "";
            tree.reveal(item);
        });
        let scene = cc.director.getScene();
        const refresh = () => {
            if (panel.ownerDocument.hidden || !this._dock?.isVisible()) {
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
        };
        const resize = new ResizeObserver(() => tree.paint());
        let interval;
        let timerHost = null;
        const sample = () => {
            try {
                refresh();
            }
            catch (error) {
                this._close?.();
                console.warn("[preview-node-tree] 更新已停止", String(error));
            }
        };
        const visibility = () => {
            timerHost?.clearInterval(interval);
            interval = undefined;
            if (!panel.ownerDocument.hidden && this._dock?.isVisible()) {
                timerHost = panel.ownerDocument.defaultView;
                interval = timerHost?.setInterval(sample, PanelDefine.SAMPLE_MS);
                sample();
            }
        };
        const sceneEvent = cc.Director?.EVENT_BEFORE_SCENE_LAUNCH;
        const reset = () => {
            picker.stop();
            scene = null;
            search.value = "";
            tree.update(null, "");
        };
        this._panel = panel;
        this._close = () => {
            this._close = undefined;
            const dock = this._dock;
            this._dock = undefined;
            dock?.dispose();
            timerHost?.clearInterval(interval);
            document.removeEventListener("visibilitychange", visibility);
            resize.disconnect();
            if (sceneEvent) {
                cc.director.off(sceneEvent, reset);
            }
            picker.stop();
            tree.dispose();
            properties.show(null);
            panel.remove();
            this._panel = undefined;
            this._toggle.setAttribute("aria-expanded", "false");
        };
        if (sceneEvent) {
            cc.director.on(sceneEvent, reset);
        }
        this._toggle.title = "节点树";
        find(".pnt-close").onclick = this._close;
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
        this._dock = new DockPanel(this._content, this._toolbar, {
            id: PanelDefine.DOCK_ID,
            title: "节点树",
            width: PanelDefine.WIDTH,
            min: PanelDefine.MIN_WIDTH,
            css: this._style.textContent ?? "",
            toggle: this._toggle,
            root: panel,
            header: find("header"),
            onVisible: (visible) => {
                if (!visible) {
                    picker.stop();
                }
                visibility();
            },
            onClose: () => this._close?.(),
        });
        this.drag(find(".pnt-split"));
        resize.observe(list);
        document.addEventListener("visibilitychange", visibility);
        this._dock.show(popup);
    }
    /**
     * 使用指针捕获调整上下分隔
     * @param {HTMLElement} handle 拖动手柄
     */
    drag(handle) {
        handle.onpointerdown = (event) => {
            handle.setPointerCapture(event.pointerId);
            event.preventDefault();
        };
        handle.onpointermove = (event) => {
            const panel = this._panel;
            if (!panel || !handle.hasPointerCapture(event.pointerId)) {
                return;
            }
            const bounds = panel.getBoundingClientRect();
            const height = Math.max(50, Math.min(bounds.height - 180, event.clientY - bounds.top - 80));
            panel.style.setProperty("--tree", height + "px");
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
    const order = DockPanel.toolbarOrder(PanelDefine.ID);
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
            new Preview(toolbar, content, css, order);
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
