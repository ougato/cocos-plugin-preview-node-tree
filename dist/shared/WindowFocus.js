"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const child_process_1 = require("child_process");
const crypto_1 = require("crypto");
const fs_1 = require("fs");
const os_1 = require("os");
const path_1 = require("path");
const LocatorDefine_js_1 = require("./LocatorDefine.js");
class WindowFocus {
    /**
     * 异步准备短时辅助程序，不阻塞插件加载
     */
    start() {
        this.stop();
        if (process.platform !== "win32") {
            return;
        }
        try {
            const directory = (0, fs_1.mkdtempSync)((0, path_1.join)((0, os_1.tmpdir)(), LocatorDefine_js_1.LocatorDefine.FOCUS_DIRECTORY));
            const preparation = {
                directory: directory,
                executable: (0, path_1.join)(directory, LocatorDefine_js_1.LocatorDefine.FOCUS_EXECUTABLE),
                ready: Promise.resolve(false),
                stopped: false,
            };
            this._preparation = preparation;
            preparation.ready = new Promise((resolve) => {
                try {
                    preparation.compiler = (0, child_process_1.execFile)(this.powershell(), this.arguments(LocatorDefine_js_1.LocatorDefine.WINDOWS_FOCUS_BUILD), {
                        windowsHide: true,
                        timeout: LocatorDefine_js_1.LocatorDefine.FOCUS_BUILD_TIMEOUT_MS,
                        env: {
                            ...process.env,
                            PREVIEW_NODE_TREE_FOCUS_EXECUTABLE: preparation.executable,
                        },
                    }, (error) => {
                        preparation.compiler = undefined;
                        if (!error && !preparation.stopped) {
                            preparation.digest = this.digest(preparation.executable);
                        }
                        if (!preparation.digest || preparation.stopped) {
                            this.cleanup(preparation);
                        }
                        resolve(Boolean(preparation.digest) && !preparation.stopped);
                    });
                }
                catch {
                    this.cleanup(preparation);
                    resolve(false);
                }
            });
        }
        catch {
            // 临时目录不可用时保留单次系统调用
            this._preparation = undefined;
        }
    }
    /**
     * 停止当前会话的编译及窗口辅助进程，退出后清理自有文件
     */
    stop() {
        var _a, _b;
        const preparation = this._preparation;
        this._preparation = undefined;
        if (preparation) {
            preparation.stopped = true;
            (_a = preparation.compiler) === null || _a === void 0 ? void 0 : _a.kill();
            (_b = preparation.running) === null || _b === void 0 ? void 0 : _b.kill();
            this.cleanup(preparation);
        }
    }
    /**
     * 仅通过当前 Creator 进程的原生窗口句柄请求前台激活
     * @param {Buffer} nativeHandle Electron 返回的窗口句柄
     * @param {FocusTask} task 当前定位任务
     * @returns {Promise<boolean>} 通过系统核验后返回是否已激活
     */
    async activate(nativeHandle, task) {
        const preparation = this._preparation;
        const ready = await (preparation === null || preparation === void 0 ? void 0 : preparation.ready);
        if (task.stopped || (preparation === null || preparation === void 0 ? void 0 : preparation.stopped)) {
            return false;
        }
        if (nativeHandle.length !== 4 && nativeHandle.length !== 8) {
            return false;
        }
        const handle = Buffer.from(nativeHandle).reverse().toString("hex");
        const pid = String(process.pid);
        const fallback = this.arguments(LocatorDefine_js_1.LocatorDefine.WINDOWS_FOCUS_FALLBACK
            .replace("TARGET_HANDLE", handle)
            .replace("TARGET_PROCESS", pid));
        const verified = ready && (preparation === null || preparation === void 0 ? void 0 : preparation.digest) && preparation.digest === this.digest(preparation.executable);
        let error = verified && preparation
            ? await this.run(preparation.executable, [handle, pid], task, preparation)
            : await this.run(this.powershell(), fallback, task, preparation);
        if (verified && preparation && !task.stopped && !preparation.stopped
            && typeof (error === null || error === void 0 ? void 0 : error.code) === "string" && ["EACCES", "EPERM", "ENOENT"].includes(error.code)) {
            preparation.digest = undefined;
            this.cleanup(preparation);
            error = await this.run(this.powershell(), fallback, task, preparation);
        }
        return !error && !task.stopped && !(preparation === null || preparation === void 0 ? void 0 : preparation.stopped);
    }
    /**
     * 执行一次前台激活并记录可取消的子进程
     * @param {string} executable 可执行文件路径
     * @param {string[]} args 启动参数
     * @param {FocusTask} task 定位任务
     * @param {Preparation} preparation 当前会话
     * @returns {Promise<NodeJS.ErrnoException | null>} 执行错误或成功
     */
    async run(executable, args, task, preparation) {
        return new Promise((resolve) => {
            const child = (0, child_process_1.execFile)(executable, args, {
                windowsHide: true,
                timeout: LocatorDefine_js_1.LocatorDefine.FOCUS_TIMEOUT_MS,
            }, (error) => {
                task.cancelFocus = undefined;
                if ((preparation === null || preparation === void 0 ? void 0 : preparation.running) === child) {
                    preparation.running = undefined;
                    if (preparation.stopped) {
                        this.cleanup(preparation);
                    }
                }
                resolve(error);
            });
            if (preparation) {
                preparation.running = child;
            }
            task.cancelFocus = () => {
                child.kill();
            };
        });
    }
    /**
     * 计算普通文件的摘要，拒绝链接及缺失的产物
     * @param {string} file 当前会话的文件路径
     * @returns {string | undefined} 文件摘要或不可用
     */
    digest(file) {
        try {
            if ((0, fs_1.lstatSync)(file).isFile()) {
                return (0, crypto_1.createHash)("sha256").update((0, fs_1.readFileSync)(file)).digest("hex");
            }
        }
        catch {
            return undefined;
        }
        return undefined;
    }
    /**
     * 只清理当前会话的已知文件，等待子进程退出
     * @param {Preparation} preparation 已失效或编译失败的会话
     * @param {number} attempt 当前清理重试次数
     */
    cleanup(preparation, attempt = 0) {
        if (preparation.compiler || preparation.running) {
            return;
        }
        try {
            if ((0, fs_1.existsSync)(preparation.executable)) {
                (0, fs_1.unlinkSync)(preparation.executable);
            }
            if ((0, fs_1.existsSync)(preparation.directory)) {
                (0, fs_1.rmdirSync)(preparation.directory);
            }
        }
        catch (error) {
            if (attempt < LocatorDefine_js_1.LocatorDefine.FOCUS_CLEANUP_RETRIES) {
                setTimeout(() => this.cleanup(preparation, attempt + 1), LocatorDefine_js_1.LocatorDefine.FOCUS_CLEANUP_MS);
            }
            else {
                console.warn("[preview-node-tree] 窗口辅助程序清理未完成", String(error));
            }
        }
    }
    /**
     * 获取 Windows 自带的 PowerShell 路径
     * @returns {string} 可执行文件绝对路径
     */
    powershell() {
        return (0, path_1.join)(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    }
    /**
     * 构造不经过命令解释器的 PowerShell 参数
     * @param {string} script 固定系统调用脚本
     * @returns {string[]} 进程启动参数
     */
    arguments(script) {
        return [
            "-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden",
            "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64"),
        ];
    }
}
exports.default = WindowFocus;
