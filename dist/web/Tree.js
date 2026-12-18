import { PanelDefine } from "./PanelDefine.js";
export default class Tree {
    /**
     * 初始化虚拟列表和键盘操作
     * @param {HTMLElement} view 树容器
     * @param {(node: Item | null) => void} select 选中回调
     */
    constructor(view, select) {
        // 展开的节点以实例为准，场景释放后不持有节点
        this._expanded = new WeakSet();
        // 有序可见节点
        this._rows = [];
        // 全部可见行占用的滚动空间
        this._space = document.createElement("div");
        // 当前场景
        this._scene = null;
        // 高亮实例
        this._selected = null;
        // 标准化后的搜索词
        this._query = "";
        // 本轮扫描游标
        this._cursor = 0;
        // 是否存在行变动
        this._dirty = false;
        this._view = view;
        this._select = select;
        view.replaceChildren(this._space);
        view.onscroll = () => this.paint();
        view.onkeydown = (event) => this.navigate(event);
    }
    /**
     * 校验节点仍属于当前场景，过滤已销毁和已脱离的实例
     * @param {Item} item 选中的实例
     * @param {Item | null} scene 当前场景
     * @returns {boolean} 节点归属是否有效
     */
    static contains(item, scene) {
        let node = item;
        while (node.parent && node.isValid !== false) {
            node = node.parent;
        }
        return node === scene && node.isValid !== false;
    }
    /**
     * 核对当前场景中展开的分支，搜索时遍历全树
     * @param {Item | null} scene 当前场景
     * @param {string} query 搜索词
     * @returns {boolean} 是否发生层级变化
     */
    update(scene, query) {
        if (scene !== this._scene) {
            this._scene = scene;
            this._expanded = new WeakSet();
            this._selected = null;
            this._select(null);
        }
        else if (this._selected && !Tree.contains(this._selected, scene)) {
            this._selected = null;
            this._select(null);
        }
        this._cursor = 0;
        this._dirty = false;
        if (query !== this._query) {
            this._query = query;
            this._view.scrollTop = 0;
            this._dirty = true;
        }
        if (scene) {
            this.walk(scene, 0);
        }
        if (this._rows.length !== this._cursor) {
            this._rows.length = this._cursor;
            this._dirty = true;
        }
        if (this._dirty) {
            this._space.style.height = this._cursor * PanelDefine.ROW + "px";
            this.paint();
        }
        return this._dirty;
    }
    /**
     * 展开从场景到节点的所有上级，清除过滤
     * @param {Item} item 选中的节点
     */
    reveal(item) {
        for (let parent = item.parent; parent; parent = parent.parent) {
            this._expanded.add(parent);
        }
        this.update(this._scene, "");
        this.choose(this._rows.findIndex((row) => row.item === item));
    }
    /**
     * 仅为视口内的节点创建按钮
     */
    paint() {
        const view = this._view;
        const start = Math.max(0, Math.floor(view.scrollTop / PanelDefine.ROW) - 1);
        const end = Math.min(this._rows.length, start + Math.ceil(view.clientHeight / PanelDefine.ROW) + 3);
        const fragment = document.createDocumentFragment();
        for (let index = start; index < end; index++) {
            const row = this._rows[index];
            const button = document.createElement("button");
            const expanded = this._expanded.has(row.item);
            button.className = "tree-row" + (this._selected === row.item ? " selected" : "");
            button.style.top = index * PanelDefine.ROW + "px";
            button.style.paddingLeft = (this._query ? 6 : 6 + row.depth * 14) + "px";
            button.style.opacity = row.active ? "1" : "0.55";
            button.title = row.name;
            button.tabIndex = -1;
            const caret = document.createElement("span");
            caret.textContent = row.count && !this._query ? expanded ? "▾" : "▸" : "";
            button.append(caret, row.name);
            button.onclick = (event) => {
                if (event.target === caret
                    && row.count
                    && !this._query) {
                    this.toggle(row.item);
                }
                else {
                    this.choose(index);
                }
                view.focus();
            };
            fragment.append(button);
        }
        this._space.replaceChildren(fragment);
    }
    /**
     * 按场景顺序复用没有变化的行
     * @param {Item} parent 父节点
     * @param {number} depth 当前缩进层数
     */
    walk(parent, depth) {
        for (const item of parent.children) {
            if (item.name === "PROFILER-NODE" || item.name === "PROFILER_NODE") {
                continue;
            }
            if (!this._query || item.name.toLowerCase().includes(this._query)) {
                const index = this._cursor++;
                const row = this._rows[index];
                const active = item.activeInHierarchy;
                const count = item.children.length;
                if (row?.item !== item
                    || row.name !== item.name
                    || row.depth !== depth
                    || row.active !== active
                    || row.count !== count) {
                    this._rows[index] = { item: item, depth: depth, name: item.name, active: active, count: count };
                    this._dirty = true;
                }
            }
            if (this._query || this._expanded.has(item)) {
                this.walk(item, depth + 1);
            }
        }
    }
    /**
     * 折叠或展开选中分支
     * @param {Item} item 目标节点
     */
    toggle(item) {
        if (!this._expanded.delete(item)) {
            this._expanded.add(item);
        }
        this.update(this._scene, this._query);
    }
    /**
     * 同步选中实例、滚动位置和属性
     * @param {number} index 行索引
     */
    choose(index) {
        const row = this._rows[index];
        if (!row) {
            return;
        }
        this._selected = row.item;
        this._select(row.item);
        const top = index * PanelDefine.ROW;
        const view = this._view;
        if (top < view.scrollTop || top + PanelDefine.ROW > view.scrollTop + view.clientHeight) {
            view.scrollTop = Math.max(0, top - view.clientHeight / 2);
        }
        this.paint();
    }
    /**
     * 在当前结果内移动并展开或折叠分支
     * @param {KeyboardEvent} event 导航按键
     */
    navigate(event) {
        let index = this._rows.findIndex((row) => row.item === this._selected);
        const item = this._rows[index]?.item;
        const key = event.key;
        if (key === "ArrowDown") {
            index++;
        }
        else if (key === "ArrowUp") {
            index--;
        }
        else if (key === "Home") {
            index = 0;
        }
        else if (key === "End") {
            index = this._rows.length - 1;
        }
        else if (item && key === "ArrowRight" && !this._query) {
            if (!this._expanded.has(item)) {
                this.toggle(item);
            }
            else if (item.children.length) {
                index++;
            }
        }
        else if (item && key === "ArrowLeft" && !this._query) {
            if (this._expanded.has(item)) {
                this.toggle(item);
            }
            else {
                index = this._rows.findIndex((row) => row.item === item.parent);
            }
        }
        else {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        this.choose(index);
    }
}
