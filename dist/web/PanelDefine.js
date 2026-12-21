export var PanelDefine;
(function (PanelDefine) {
    // 树行高，单位像素
    PanelDefine.ROW = 26;
    // 面板打开期间的状态采样间隔，单位毫秒
    PanelDefine.SAMPLE_MS = 180;
    // 初始面板宽度，单位像素
    PanelDefine.WIDTH = 300;
    // 最小面板宽度，单位像素
    PanelDefine.MIN_WIDTH = 230;
    // 停靠时游戏保留宽度，单位像素
    PanelDefine.GAME_WIDTH = 320;
    // 视口安全边距，单位像素
    PanelDefine.EDGE = 8;
    // 静止指针重新检查边界的间隔，单位毫秒
    PanelDefine.HOVER_MS = 120;
    // 重叠节点循环选择的指针容差，单位像素
    PanelDefine.CYCLE_PX = 4;
    // 判定拖动的距离，单位像素
    PanelDefine.DRAG_PX = 6;
    // 初次加载样式的超时，单位毫秒
    PanelDefine.STYLE_TIMEOUT_MS = 5000;
    // 定位请求时限，单位毫秒
    PanelDefine.TIMEOUT_MS = 12000;
    // 跨刷新保存宽度的键
    PanelDefine.WIDTH_KEY = "preview-dock:devtools";
    // 预览工具栏入口
    PanelDefine.ID = "preview-panel-devtools";
    // 原生工具栏末端容器标记
    PanelDefine.TOOLBAR_END_ATTRIBUTE = "data-preview-toolbar-end";
})(PanelDefine || (PanelDefine = {}));
