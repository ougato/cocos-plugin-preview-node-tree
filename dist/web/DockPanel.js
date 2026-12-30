import { DockDefine } from "./DockDefine.js";
/**
 * 预览面板停靠及独立窗口
 * 各插件独立持有面板，通过 DOM 布局约定协调视口
 */
export default class DockPanel {
    /**
     * 连接一个独立面板
     * @param {HTMLElement} content 游戏视口
     * @param {HTMLElement} toolbar 原生工具栏
     * @param {DockOptions} options 面板参数
     */
    constructor(content, toolbar, options) {
        // 停靠容器
        this._slot = document.createElement("section");
        // 宽度拖动手柄
        this._handle = document.createElement("div");
        // 模式切换按钮
        this._modeButton = document.createElement("button");
        // 所有本面板监听的有效期
        this._scope = new AbortController();
        // 当前独立窗口
        this._popup = null;
        // 是否打开
        this._isOpen = false;
        // 实际可见状态
        this._isVisible = false;
        // 待处理布局帧
        this._frame = 0;
        // 当前拖动起点
        this._drag = null;
        this._content = content;
        this._toolbar = toolbar;
        this._options = options;
        this._width = options.width;
        try {
            const saved = Number(localStorage.getItem(DockDefine.STORAGE_PREFIX + options.id));
            if (Number.isFinite(saved) && saved >= options.min) {
                this._width = saved;
            }
        }
        catch {
            // 浏览器禁用存储时继续使用默认值
        }
        this._slot.className = "preview-dock-slot";
        this._slot.dataset.previewDockItem = "";
        this._slot.dataset.panel = options.id;
        this._slot.dataset.minWidth = String(options.min);
        this._slot.dataset.preferredWidth = String(this._width);
        this._slot.hidden = true;
        this._handle.className = "preview-dock-handle";
        this._handle.title = "拖动调整宽度";
        this._handle.setAttribute("role", "separator");
        this._handle.setAttribute("aria-orientation", "vertical");
        options.root.classList.add("preview-dock-body");
        this._slot.append(this._handle, options.root);
        document.body.append(this._slot);
        this._modeButton.type = "button";
        this._modeButton.className = "preview-dock-mode";
        options.header.append(this._modeButton);
        this._modeButton.onclick = () => this.switchMode();
        this.updateModeButton();
        const signal = this._scope.signal;
        this._slot.addEventListener(DockDefine.VISIBILITY_EVENT, () => this.updateVisibility(!this._slot.hidden), {
            signal: signal,
        });
        this._slot.addEventListener("pointerdown", () => this.activate(), {
            signal: signal,
            capture: true,
        });
        this._slot.addEventListener("focusin", () => this.activate(), {
            signal: signal,
        });
        window.addEventListener("resize", (event) => {
            if (event.isTrusted) {
                this.finishDrag(false);
                this.schedule();
            }
        }, {
            signal: signal,
        });
        window.addEventListener("blur", () => this.finishDrag(false), {
            signal: signal,
        });
        this._observer = new ResizeObserver(() => this.schedule());
        this._observer.observe(toolbar);
        this.bindDrag();
    }
    /**
     * 保存首次发现的工具栏顺序，在异步挂载前登记全部入口
     * @param {string} id 工具栏按钮标识
     * @returns {number} 从左向右的排列序号
     */
    static toolbarOrder(id) {
        let saved = document.documentElement.dataset.previewDockOrder ?? "";
        if (!saved) {
            try {
                saved = localStorage.getItem(DockDefine.ORDER_KEY) ?? "";
            }
            catch {
                // 存储不可用时仍保留本页登记顺序
            }
        }
        let order = [];
        try {
            const value = JSON.parse(saved || "[]");
            if (Array.isArray(value)) {
                order = [...new Set(value.filter((item) => typeof item === "string" && item.startsWith(DockDefine.TOGGLE_PREFIX)))];
            }
        }
        catch {
            // 无效的旧设置按本页入口重新登记
        }
        const entries = Array.from(document.querySelectorAll(DockDefine.ENTRY_SELECTOR), (entry) => entry.dataset.previewToolbar ?? "");
        for (const entry of [...entries, id]) {
            if (entry.startsWith(DockDefine.TOGGLE_PREFIX) && !order.includes(entry)) {
                order.push(entry);
            }
        }
        const next = JSON.stringify(order);
        document.documentElement.dataset.previewDockOrder = next;
        if (next !== saved) {
            try {
                localStorage.setItem(DockDefine.ORDER_KEY, next);
            }
            catch {
                // 本页仍可正常排序
            }
        }
        return order.indexOf(id) + 1;
    }
    /**
     * 在用户点击栈中创建用于恢复模式的窗口
     * @param {string} id 面板标识
     * @param {number} width 初始宽度
     * @returns {Window | null | undefined} 新窗口、被拦截或无需独立窗口
     */
    static preparePopup(id, width) {
        try {
            if (localStorage.getItem(DockDefine.STORAGE_PREFIX + id + ":mode") === DockDefine.Mode.WINDOW) {
                const saved = Number(localStorage.getItem(DockDefine.STORAGE_PREFIX + id));
                return DockPanel.openWindow(saved > 0 && Number.isFinite(saved) ? saved : width);
            }
        }
        catch {
            // 存储不可用时仍可正常停靠
        }
        return undefined;
    }
    /**
     * 打开或切换到当前面板
     * @param {Window | null | undefined} prepared 在用户操作中预先创建的窗口
     */
    show(prepared) {
        this._isOpen = true;
        const popup = prepared === undefined ? DockPanel.preparePopup(this._options.id, this._width) : prepared;
        if (popup && this.attachPopup(popup)) {
            return;
        }
        this._slot.dataset.open = "";
        this.activate();
        this.layout();
        this.updateModeButton();
        if (popup === null) {
            this._modeButton.title = "浏览器阻止了独立窗口，请允许弹窗后重试";
        }
    }
    /**
     * 工具栏点击行为，窄窗被隐藏时优先切换当前面板
     */
    toggle() {
        if (!this._isOpen) {
            this.show();
        }
        else if (this._popup && !this._popup.closed) {
            this._popup.focus();
        }
        else if (!this._isVisible) {
            this.activate();
            this.layout();
        }
        else {
            this.hide();
            this._options.onClose();
        }
    }
    /**
     * 关闭面板但保留窗口模式及首选宽度
     */
    hide() {
        this.finishDrag(false);
        this._isOpen = false;
        this.detachPopup();
        delete this._slot.dataset.open;
        delete this._slot.dataset.active;
        this._slot.hidden = true;
        this.updateVisibility(false);
        this.layout();
    }
    /**
     * 释放面板、窗口及所有布局监听
     */
    dispose() {
        this.hide();
        this._scope.abort();
        this._observer.disconnect();
        cancelAnimationFrame(this._frame);
        this._slot.remove();
        this.layout();
    }
    /**
     * 当前面板是否在可见窗口中
     * @returns {boolean} 可见状态
     */
    isVisible() {
        return this._isVisible;
    }
    /**
     * 创建浏览器独立窗口
     * @param {number} width 首选宽度
     * @returns {Window | null} 用户代理创建的窗口
     */
    static openWindow(width) {
        const height = Math.max(DockDefine.POPUP_HEIGHT, Math.min(innerHeight, screen.availHeight));
        const safeWidth = Math.max(DockDefine.POPUP_MIN_WIDTH, Math.min(width, screen.availWidth));
        try {
            return window.open("", "_blank", "popup,width=" + safeWidth + ",height=" + height);
        }
        catch {
            return null;
        }
    }
    /**
     * 记录最近操作的停靠面板
     */
    activate() {
        if (!this._slot.hasAttribute("data-open") || this._slot.hasAttribute("data-active")) {
            return;
        }
        for (const slot of document.querySelectorAll(DockDefine.ITEM_SELECTOR)) {
            delete slot.dataset.active;
        }
        this._slot.dataset.active = "";
    }
    /**
     * 按共同 DOM 约定排版，窄窗仅显示最近操作的面板
     */
    layout() {
        const open = Array.from(document.querySelectorAll(DockDefine.ITEM_SELECTOR + "[data-open]"));
        const toggles = Array.from(this._toolbar.querySelectorAll(DockDefine.TOGGLE_SELECTOR));
        toggles.sort((left, right) => Number(left.style.order) - Number(right.style.order));
        const order = new Map(toggles.map((toggle, index) => [toggle.dataset.panelToggle ?? "", index]));
        open.sort((left, right) => (order.get(right.dataset.panel ?? "") ?? -1) - (order.get(left.dataset.panel ?? "") ?? -1));
        const available = Math.max(0, document.documentElement.clientWidth - DockDefine.EDGE * 2);
        const minimum = open.reduce((sum, item) => sum + Number(item.dataset.dragWidth ?? item.dataset.minWidth), 0);
        const canFit = minimum + Math.max(0, open.length - 1) * DockDefine.GAP <= available - DockDefine.GAME_MIN;
        const active = open.find((item) => item.hasAttribute("data-active")) ?? open[0];
        const visible = canFit ? open : active ? [active] : [];
        const reserved = visible.reduce((sum, item) => sum + Number(item.dataset.dragWidth ?? item.dataset.minWidth), 0)
            + Math.max(0, visible.length - 1) * DockDefine.GAP;
        const isDocked = reserved <= available - DockDefine.GAME_MIN;
        let extra = Math.max(0, available - DockDefine.GAME_MIN - reserved);
        let right = DockDefine.EDGE;
        const top = Math.max(0, this._toolbar.getBoundingClientRect().bottom) + DockDefine.EDGE;
        for (const item of open) {
            const isVisible = visible.includes(item);
            if (isVisible) {
                const min = Number(item.dataset.dragWidth ?? item.dataset.minWidth);
                const preferred = Number(item.dataset.dragWidth ?? item.dataset.preferredWidth);
                const width = isDocked ? min + Math.min(extra, Math.max(0, preferred - min)) : Math.min(preferred, available);
                extra -= Math.max(0, width - min);
                item.style.top = top + "px";
                item.style.right = right + "px";
                item.style.width = width + "px";
                const handle = item.querySelector(":scope > .preview-dock-handle");
                if (handle) {
                    handle.hidden = !isDocked;
                }
                right += width + DockDefine.GAP;
            }
            if (item.hidden === isVisible) {
                item.hidden = !isVisible;
                item.dispatchEvent(new Event(DockDefine.VISIBILITY_EVENT));
            }
        }
        const padding = isDocked && visible.length ? right - DockDefine.GAP + DockDefine.EDGE + "px" : "";
        const previous = this._content.style.getPropertyValue("--preview-dock-width");
        if (previous !== padding) {
            if (padding) {
                this._content.style.setProperty("--preview-dock-width", padding);
                this._content.setAttribute("data-preview-docked", "");
            }
            else {
                this._content.style.removeProperty("--preview-dock-width");
                this._content.removeAttribute("data-preview-docked");
            }
            window.dispatchEvent(new Event("resize"));
        }
    }
    /**
     * 合并窗口尺寸事件，每帧仅处理一次
     */
    schedule() {
        if (this._frame || document.querySelector(DockDefine.ITEM_SELECTOR) !== this._slot) {
            return;
        }
        this._frame = requestAnimationFrame(() => {
            this._frame = 0;
            this.layout();
        });
    }
    /**
     * 同步本插件可见状态
     * @param {boolean} visible 是否可见
     * @param {boolean} force 窗口切换时重新确认可见性
     */
    updateVisibility(visible, force = false) {
        this._options.toggle.setAttribute("aria-expanded", String(visible));
        if (this._isVisible !== visible || force) {
            this._isVisible = visible;
            this._options.onVisible(visible);
        }
    }
    /**
     * 安装宽度拖动，变化合并至浏览器绘制帧
     */
    bindDrag() {
        this._handle.onpointerdown = (event) => {
            if (event.button !== 0 || this._drag || document.body.classList.contains("preview-dock-dragging")) {
                return;
            }
            event.preventDefault();
            this._handle.setPointerCapture(event.pointerId);
            const peers = Array.from(document.querySelectorAll(DockDefine.ITEM_SELECTOR + "[data-open]:not([hidden])"))
                .filter((item) => item !== this._slot);
            let used = 0;
            for (const peer of peers) {
                const width = peer.getBoundingClientRect().width;
                peer.dataset.dragWidth = String(width);
                used += width + DockDefine.GAP;
            }
            this._drag = {
                pointer: event.pointerId,
                x: event.clientX,
                width: this._slot.getBoundingClientRect().width,
                preferred: this._width,
                max: document.documentElement.clientWidth - DockDefine.GAME_MIN - DockDefine.EDGE * 2 - used,
                peers: peers,
            };
            this._handle.setAttribute("data-dragging", "");
            document.body.classList.add("preview-dock-dragging");
        };
        this._handle.onpointermove = (event) => {
            if (this._drag?.pointer !== event.pointerId) {
                return;
            }
            this._width = Math.max(this._options.min, Math.min(this._drag.max, this._drag.width + this._drag.x - event.clientX));
            this._slot.dataset.preferredWidth = String(this._width);
            if (!this._frame) {
                this._frame = requestAnimationFrame(() => {
                    this._frame = 0;
                    this.layout();
                });
            }
        };
        this._handle.onpointerup = () => this.finishDrag(true);
        this._handle.onpointercancel = () => this.finishDrag(false);
        this._handle.onlostpointercapture = () => this.finishDrag(false);
    }
    /**
     * 结束拖动并按需持久化宽度
     * @param {boolean} commit 是否保存本次宽度
     */
    finishDrag(commit) {
        const drag = this._drag;
        if (!drag) {
            return;
        }
        this._drag = null;
        for (const peer of drag.peers) {
            delete peer.dataset.dragWidth;
        }
        this._handle.removeAttribute("data-dragging");
        document.body.classList.remove("preview-dock-dragging");
        if (this._handle.hasPointerCapture(drag.pointer)) {
            this._handle.releasePointerCapture(drag.pointer);
        }
        if (commit) {
            try {
                localStorage.setItem(DockDefine.STORAGE_PREFIX + this._options.id, String(this._width));
            }
            catch {
                this._handle.title = "当前浏览器无法保存宽度";
            }
        }
        else {
            this._width = drag.preferred;
            this._slot.dataset.preferredWidth = String(this._width);
        }
        cancelAnimationFrame(this._frame);
        this._frame = 0;
        this.layout();
    }
    /**
     * 切换停靠与独立窗口
     */
    switchMode() {
        this.finishDrag(false);
        if (this._popup) {
            this.detachPopup();
            this.saveMode(DockDefine.Mode.DOCKED);
            this._slot.dataset.open = "";
            this.activate();
            this.layout();
            this.updateVisibility(!this._slot.hidden, true);
            this.updateModeButton();
            window.focus();
            return;
        }
        const popup = DockPanel.openWindow(this._width);
        if (popup && this.attachPopup(popup)) {
            this.saveMode(DockDefine.Mode.WINDOW);
        }
        else {
            this._modeButton.title = "浏览器阻止了独立窗口，请允许弹窗后重试";
        }
    }
    /**
     * 将原面板迁移至独立窗口，保留实例和事件
     * @param {Window} popup 独立窗口
     * @returns {boolean} 是否完成迁移
     */
    attachPopup(popup) {
        try {
            const doc = popup.document;
            doc.title = this._options.title;
            doc.documentElement.style.colorScheme = "dark";
            doc.body.style.cssText = "margin:0;background:#191e25;overflow:hidden;position:relative;height:100vh";
            const style = doc.createElement("style");
            style.textContent = this._options.css;
            doc.head.append(style);
            doc.body.append(this._options.root);
            this._popup = popup;
            delete this._slot.dataset.open;
            delete this._slot.dataset.active;
            this._slot.hidden = true;
            popup.addEventListener("pagehide", () => {
                if (this._popup === popup) {
                    this.hide();
                    this._options.onClose();
                }
            }, {
                once: true,
            });
            doc.addEventListener("visibilitychange", () => {
                if (this._popup === popup) {
                    this.updateVisibility(true, true);
                }
            });
            this.layout();
            this.updateVisibility(true, true);
            this.updateModeButton();
            popup.focus();
            return true;
        }
        catch {
            this._slot.append(this._options.root);
            this._popup = null;
            popup.close();
            this._slot.dataset.open = "";
            this.activate();
            this.layout();
            return false;
        }
    }
    /**
     * 将面板迁回后关闭独立窗口
     */
    detachPopup() {
        const popup = this._popup;
        this._popup = null;
        if (popup) {
            this._slot.append(this._options.root);
            popup.close();
        }
        this.updateModeButton();
    }
    /**
     * 保存用户选择的窗口模式
     * @param {DockDefine.Mode} mode 窗口模式
     */
    saveMode(mode) {
        try {
            localStorage.setItem(DockDefine.STORAGE_PREFIX + this._options.id + ":mode", mode);
        }
        catch {
            this._modeButton.title = "当前浏览器无法保存窗口模式";
        }
    }
    /**
     * 更新模式按钮图标及提示
     */
    updateModeButton() {
        const isPopup = !!this._popup;
        const label = isPopup ? "停靠到预览窗口" : "在独立窗口打开";
        this._modeButton.title = label;
        this._modeButton.setAttribute("aria-label", label);
        this._modeButton.innerHTML = isPopup
            ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16m-4-8H6m3-3-3 3 3 3"/></svg>'
            : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M13 4h7v7m0-7-9 9M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg>';
    }
}
