import Tree from "./Tree.js";
import { PanelDefine } from "./PanelDefine.js";
class Properties {
    /**
     * 初始化属性检查器
     * @param {EngineTypes.Engine} cc 运行时引擎
     * @param {HTMLElement} root 属性面板
     * @param {HTMLButtonElement} link 定位按钮
     * @param {HTMLElement} notice 状态提示
     */
    constructor(cc, root, link, notice) {
        // 当前选中的运行实例
        this.selected = null;
        // 只同步当前可编辑属性
        this._sync = [];
        // 按顺序保存组件引用以识别动态增删
        this._components = [];
        this._cc = cc;
        this._root = root;
        this._link = link;
        this._notice = notice;
        link.onclick = () => {
            this.locate().catch((error) => {
                this._notice.textContent = String(error);
            });
        };
    }
    /**
     * 切换实例并释放上次引用
     * @param {Item | null} item 选中节点或空值
     */
    show(item) {
        this._request?.abort();
        this._request = undefined;
        this._link.disabled = !item;
        this._notice.textContent = "";
        this._sync.length = 0;
        this._root.replaceChildren();
        this._components = item?._components.slice() ?? [];
        this.selected = item;
        this._link.textContent = item?.name ?? "";
        if (!item) {
            this._root.textContent = "选择节点查看属性";
            return;
        }
        this.section("Node", item, "active");
        this.field(item, "name", "名称");
        const legacy = !this._cc.UITransform;
        for (const axis of ["x", "y", "z"]) {
            if (legacy && axis === "z") {
                continue;
            }
            const upper = axis.toUpperCase();
            const position = () => item.position[axis] ?? 0;
            this.input("位置 " + upper, position, (value) => {
                const point = item.position;
                this.setVector(item, point, axis, Number(value), false);
            });
            if (legacy) {
                this.field(item, "scale" + upper, "缩放 " + upper);
            }
            else {
                this.input("缩放 " + upper, () => typeof item.scale === "number" ? item.scale : item.scale[axis] ?? 1, (value) => {
                    if (typeof item.scale !== "number") {
                        this.setVector(item, item.scale, axis, Number(value), true);
                    }
                });
            }
        }
        if (legacy) {
            this.dimensions(item);
            this.field(item, "opacity", "透明度");
            this.color(item);
        }
        for (const component of this._components) {
            this.section(this._cc.js.getClassName(component), component, "enabled");
            if (this._cc.UITransform && component instanceof this._cc.UITransform) {
                this.dimensions(component);
            }
            if (this._cc.Label && component instanceof this._cc.Label) {
                this.field(component, "string", "文本");
                this.field(component, "fontSize", "字号");
                this.field(component, "lineHeight", "行高");
            }
            if ((this._cc.Label && component instanceof this._cc.Label)
                || (this._cc.Sprite && component instanceof this._cc.Sprite)) {
                this.color(component);
            }
            if (this._cc.UIOpacity && component instanceof this._cc.UIOpacity) {
                this.field(component, "opacity", "透明度");
            }
        }
    }
    /**
     * 保持聚焦中的输入值并同步其他属性
     * @param {Item | null} scene 当前场景
     */
    update(scene) {
        const item = this.selected;
        if (!item) {
            return;
        }
        if (!Tree.contains(item, scene) || !item._components) {
            this.show(null);
            return;
        }
        if (item._components.length !== this._components.length
            || item._components.some((part, i) => part !== this._components[i])) {
            this.show(item);
            return;
        }
        if (this._link.textContent !== item.name) {
            this._link.textContent = item.name;
        }
        for (const refresh of this._sync) {
            refresh();
        }
    }
    /**
     * 只写被修改的坐标轴
     * @param {Item} item 选中节点
     * @param {EngineTypes.Point} point 当前向量
     * @param {string} axis 坐标轴
     * @param {number} value 新值
     * @param {boolean} scale 是否设置缩放
     */
    setVector(item, point, axis, value, scale) {
        const x = axis === "x" ? value : point.x;
        const y = axis === "y" ? value : point.y;
        const z = axis === "z" ? value : point.z;
        if (scale) {
            item.setScale(x, y, z);
        }
        else {
            item.setPosition(x, y, z);
        }
    }
    /**
     * 将启用开关放在节点或组件标题前
     * @param {string} name 组件名称
     * @param {Model} model 目标实例
     * @param {string} key 启用状态属性
     */
    section(name, model, key) {
        const toggle = typeof model[key] === "boolean";
        const heading = document.createElement(toggle ? "label" : "div");
        heading.className = "pnt-section";
        const title = document.createElement("strong");
        title.textContent = name;
        if (toggle) {
            heading.append(this.control("启用 " + name, () => model[key], (value) => {
                model[key] = value === "true";
            }));
        }
        heading.append(title);
        this._root.append(heading);
    }
    /**
     * 设置可编辑尺寸与锚点
     * @param {Model} model 变换对象
     */
    dimensions(model) {
        this.field(model, "width", "宽度");
        this.field(model, "height", "高度");
        this.field(model, "anchorX", "锚点 X");
        this.field(model, "anchorY", "锚点 Y");
    }
    /**
     * 生成保留透明度的颜色控件
     * @param {Model} model 有颜色属性的组件
     */
    color(model) {
        if (!(model.color instanceof this._cc.Color)) {
            return;
        }
        this.input("颜色", () => {
            const { r, g, b } = model.color;
            return "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
        }, (value) => {
            const rgb = parseInt(value.slice(1), 16);
            model.color = new this._cc.Color(rgb >> 16, (rgb >> 8) & 255, rgb & 255, model.color.a);
        }, true);
    }
    /**
     * 编辑白名单中的基本属性
     * @param {Model} model 目标实例
     * @param {string} key 属性键
     * @param {string} name 显示名称
     */
    field(model, key, name) {
        const type = typeof model[key];
        if (!["number", "string", "boolean"].includes(type)) {
            return;
        }
        this.input(name, () => model[key], (value) => {
            if (key === "name"
                && typeof model.name === "string"
                && !Properties._originalNames.has(model)) {
                Properties._originalNames.set(model, model.name);
            }
            model[key] = type === "number" ? Number(value) : type === "boolean" ? value === "true" : value;
        });
    }
    /**
     * 添加属性编辑行
     * @param {string} name 字段名
     * @param {() => unknown} read 读取当前值
     * @param {(value: string) => void} write 写入运行实例
     * @param {boolean} color 是否为颜色控件
     */
    input(name, read, write, color = false) {
        const label = document.createElement("label");
        label.append(name, this.control(name, read, write, color));
        this._root.append(label);
    }
    /**
     * 绑定控件的读取和提交
     * @param {string} name 控件的无障碍名称
     * @param {() => unknown} read 读取当前值
     * @param {(value: string) => void} write 写入运行实例
     * @param {boolean} color 是否为颜色控件
     * @returns {HTMLInputElement} 已绑定的控件
     */
    control(name, read, write, color = false) {
        const input = document.createElement("input");
        const type = typeof read();
        input.type = color ? "color" : type === "boolean" ? "checkbox" : type === "number" ? "number" : "text";
        input.setAttribute("aria-label", name);
        input.step = "any";
        const refresh = () => {
            if (type !== "boolean" && input.ownerDocument.activeElement === input) {
                return;
            }
            const value = read();
            if (typeof value === "boolean") {
                input.checked = value;
            }
            else if (input.value !== String(value)) {
                input.value = String(value);
            }
        };
        input.onchange = () => {
            if (type === "number" && !Number.isFinite(input.valueAsNumber)) {
                input.blur();
                refresh();
                return;
            }
            write(type === "boolean" ? String(input.checked) : input.value);
        };
        refresh();
        this._sync.push(refresh);
        return input;
    }
    /**
     * 优先匹配最近预制体，拒绝不确定的文件
     * @returns {Promise<void>} 请求完成或取消时结束，通信异常时给出提示
     */
    async locate() {
        const item = this.selected;
        const scene = this._cc.director.getScene();
        if (!item
            || !scene
            || !Tree.contains(item, scene)
            || this._request) {
            return;
        }
        const path = [];
        const identities = [];
        let uuid = scene.uuid;
        let partial = false;
        for (let node = item; node && node !== scene; node = node.parent) {
            const prefab = node.prefab ?? node._prefab;
            const file = prefab?.asset?.uuid || prefab?.asset?._uuid;
            if (prefab?.root === node && file) {
                uuid = file;
                break;
            }
            // 实例化后的预制体节点也使用运行时 UUID，文件内标识仍然有效
            const isPrefabNode = Boolean(prefab?.fileId && prefab.root && file);
            if (/^Node\./.test(node.uuid) && !isPrefabNode) {
                path.length = 0;
                identities.length = 0;
                partial = true;
            }
            else {
                path.push(Properties._originalNames.get(node) ?? node.name);
                identities.push(isPrefabNode ? prefab?.fileId ?? null : node.uuid || null);
            }
        }
        const task = new AbortController();
        this._request = task;
        this._link.disabled = true;
        this._notice.textContent = "";
        const timer = setTimeout(() => task.abort(), PanelDefine.TIMEOUT_MS);
        try {
            const response = await fetch("/preview-node-tree/locate", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    uuid: uuid,
                    path: path.reverse(),
                    identities: identities.reverse(),
                    partial: partial,
                }),
                signal: task.signal,
                mode: "same-origin",
                credentials: "omit",
                redirect: "error",
            });
            const result = await response.json();
            if (this._request === task) {
                this._notice.textContent = typeof result?.message === "string" ? result.message : "定位响应无效";
            }
        }
        catch {
            if (this._request === task) {
                this._notice.textContent = "定位未完成，请检查本机预览";
            }
        }
        finally {
            clearTimeout(timer);
            if (this._request === task) {
                this._request = undefined;
                this._link.disabled = false;
            }
        }
    }
}
// 跨面板开关保留预览改名前的定位名称，节点销毁后自动释放
Properties._originalNames = new WeakMap();
export default Properties;
