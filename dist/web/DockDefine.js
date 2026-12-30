export var DockDefine;
(function (DockDefine) {
    // 视口边距，单位像素
    DockDefine.EDGE = 8;
    // 停靠面板间距，单位像素
    DockDefine.GAP = 10;
    // 游戏保留宽度，单位像素
    DockDefine.GAME_MIN = 320;
    // 独立窗口最小初始宽度，单位像素
    DockDefine.POPUP_MIN_WIDTH = 240;
    // 独立窗口最小初始高度，单位像素
    DockDefine.POPUP_HEIGHT = 480;
    // 停靠项选择器
    DockDefine.ITEM_SELECTOR = "[data-preview-dock-item]";
    // 工具栏面板入口选择器
    DockDefine.TOGGLE_SELECTOR = "[data-preview-toolbar-end] [data-panel-toggle]";
    // 预览入口标记选择器
    DockDefine.ENTRY_SELECTOR = "script[data-preview-toolbar]";
    // 面板按钮标识前缀
    DockDefine.TOGGLE_PREFIX = "preview-panel-";
    // 首次发现的面板顺序存储键
    DockDefine.ORDER_KEY = "preview-dock:toolbar-order";
    // 可见状态变更通知
    DockDefine.VISIBILITY_EVENT = "preview-dock-visibility";
    // 宽度及窗口模式的存储前缀
    DockDefine.STORAGE_PREFIX = "preview-dock:";
    let Mode;
    (function (Mode) {
        // 主预览窗口内停靠
        Mode["DOCKED"] = "docked";
        // 独立浏览器窗口
        Mode["WINDOW"] = "window";
    })(Mode = DockDefine.Mode || (DockDefine.Mode = {}));
})(DockDefine || (DockDefine = {}));
