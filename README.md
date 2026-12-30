[![Version](https://img.shields.io/github/v/tag/ougato/cocos-plugin-preview-node-tree?label=version&sort=semver)](https://github.com/ougato/cocos-plugin-preview-node-tree/tags)
[![License](https://img.shields.io/github/license/ougato/cocos-plugin-preview-node-tree)](LICENSE)
[![Cocos Creator](https://img.shields.io/badge/Cocos_Creator-2.4%20%7C%203.8-007ACC)](#版本支持)
[![Stars](https://img.shields.io/github/stars/ougato/cocos-plugin-preview-node-tree)](https://github.com/ougato/cocos-plugin-preview-node-tree/stargazers)
[![Forks](https://img.shields.io/github/forks/ougato/cocos-plugin-preview-node-tree)](https://github.com/ougato/cocos-plugin-preview-node-tree/forks)
[![Issues](https://img.shields.io/github/issues/ougato/cocos-plugin-preview-node-tree)](https://github.com/ougato/cocos-plugin-preview-node-tree/issues)

# 节点检查器

## 功能简介

在 Cocos Creator 的浏览器预览中查看实时节点树，直接在游戏画面上拾取 UI，调整节点和组件属性，并定位到编辑器中的对应节点

修改仅作用于本次预览，刷新后恢复，不会写回场景或预制体

## 支持范围

### 版本支持

以下版本在 Windows 本机浏览器预览中验证

- 2.4.13
- 2.4.14
- 2.4.15
- 3.8.0
- 3.8.1
- 3.8.2
- 3.8.3
- 3.8.4
- 3.8.5
- 3.8.6
- 3.8.7
- 3.8.8

### 支持类型

| 功能 | 可执行的操作 |
| --- | --- |
| 节点树 | 按名称搜索、展开层级、查看显隐状态 |
| 画布拾取 | 选中 2D UI、切换重叠节点、查看父节点 |
| Node | 修改名称、启用状态、位置和缩放 |
| UI 布局 | 调整宽高、锚点和透明度 |
| Label | 修改文本、字号、行高和颜色 |
| Sprite | 修改颜色 |
| 编辑器定位 | 打开所属场景或预制体并选中节点，自动切回 Creator |

## 安装步骤

在 Git 项目根目录执行对应版本的命令

- Creator 2.4

    ```sh
    git submodule add -b master https://github.com/ougato/cocos-plugin-preview-node-tree.git packages/preview-node-tree
    ```

- Creator 3.8

    ```sh
    git submodule add -b master https://github.com/ougato/cocos-plugin-preview-node-tree.git extensions/preview-node-tree
    ```

> **安装完成后，重启 Cocos Creator 界面**

## 版本管理

### Creator 2.4

- 更新到最新稳定版

    ```sh
    git submodule update --remote -- packages/preview-node-tree
    ```

- 切换到指定版本，将 `TAG` 替换为版本标签

    ```sh
    git -C packages/preview-node-tree fetch --tags
    git -C packages/preview-node-tree switch --detach TAG
    ```

- 拉取项目后，同步团队锁定的版本

    ```sh
    git submodule update --init -- packages/preview-node-tree
    ```

### Creator 3.8

- 更新到最新稳定版

    ```sh
    git submodule update --remote -- extensions/preview-node-tree
    ```

- 切换到指定版本，将 `TAG` 替换为版本标签

    ```sh
    git -C extensions/preview-node-tree fetch --tags
    git -C extensions/preview-node-tree switch --detach TAG
    ```

- 拉取项目后，同步团队锁定的版本

    ```sh
    git submodule update --init -- extensions/preview-node-tree
    ```

## 使用方法

1. 在 Creator 中打开已保存的场景，启动本机浏览器预览
2. 点击右上角「节点树」，输入名称筛选节点，点击结果查看属性
3. 点击节点或组件名称前的复选框切换启用状态，修改其他属性后点击输入框外确认，在预览画面中查看效果
4. 拖动面板左侧调整宽度，拖动中间分隔条调整树高

### 窗口模式

- 点击标题栏的窗口图标，在停靠与独立窗口之间切换
- 同时打开多个停靠面板时按工具栏顺序自动并排，空间不足时点击对应工具栏入口切换面板
- 下次打开时恢复上次的窗口模式和停靠宽度。独立窗口被浏览器拦截时可继续停靠使用

### 拾取节点

- 点击「拾取节点」，移动指针查看边界，单击选中并展开对应层级
- 按住 Alt 在同一位置连续点击切换重叠节点，按 ↑ 选择父节点
- 按 Esc 或关闭面板恢复游戏操作。拾取按 UI 边界判断，透明像素也可能命中，不支持 3D 模型拾取

### 回到编辑器

点击「属性」右侧的节点名，精准定位场景或预制体中的节点（支持重名节点），并自动切回 Creator。运行时动态节点定位到文件中的上级，跨文件定位前请先保存当前编辑内容

## 项目依赖

使用 Creator 原生浏览器预览。3.8 支持默认模板和带启动入口的 index.ejs，不支持以 index.html 覆盖的模板。2.4 使用内置预览服务

## 验证步骤

选中 Canvas 下的 Label，修改文本并确认画面更新。点击属性右侧节点名，确认 Creator 切到前台并选中对应节点。刷新预览，确认文本恢复且工具栏只有一个节点树按钮

## 授权说明

[MIT 许可证](LICENSE)
