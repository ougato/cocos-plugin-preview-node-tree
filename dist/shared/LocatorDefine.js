"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LocatorDefine = void 0;
var LocatorDefine;
(function (LocatorDefine) {
    // 等待编辑器资源就绪的最大次数
    LocatorDefine.MAX_ATTEMPTS = 24;
    // 资源刚打开时等待子节点出现的轮数
    LocatorDefine.CHILD_RETRIES = 3;
    // 路径深度上限
    LocatorDefine.MAX_DEPTH = 128;
    // 等待下一次层级查询的间隔，单位毫秒
    LocatorDefine.RETRY_MS = 180;
    // 非 Windows 平台等待焦点稳定的时间，单位毫秒
    LocatorDefine.FOCUS_VERIFY_MS = 180;
    // Windows 窗口辅助进程超时，单位毫秒
    LocatorDefine.FOCUS_TIMEOUT_MS = 3500;
    // Windows 辅助程序编译超时，单位毫秒
    LocatorDefine.FOCUS_BUILD_TIMEOUT_MS = 5000;
    // Windows 临时目录清理间隔，单位毫秒
    LocatorDefine.FOCUS_CLEANUP_MS = 100;
    // Windows 临时目录清理重试上限
    LocatorDefine.FOCUS_CLEANUP_RETRIES = 3;
    // 本机请求体上限，单位字节
    LocatorDefine.MAX_BYTES = 8192;
    // 编辑器查询超时，单位毫秒
    LocatorDefine.TIMEOUT_MS = 10000;
    // 本机定位路由
    LocatorDefine.ROUTE = "/preview-node-tree/locate";
    // 本次会话的临时目录前缀
    LocatorDefine.FOCUS_DIRECTORY = "preview-node-tree-focus-";
    // 本次会话的窗口辅助程序
    LocatorDefine.FOCUS_EXECUTABLE = "Focus.exe";
    // Windows 仅激活当前编辑器句柄，附加的输入线程在调用完成后释放
    LocatorDefine.WINDOWS_FOCUS_SOURCE = `
using System;
using System.Diagnostics;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Threading;

public static class PreviewNodeTreeFocus {
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("kernel32.dll")] private static extern uint GetCurrentThreadId();
    [DllImport("user32.dll")] private static extern bool AttachThreadInput(uint a, uint b, bool attach);
    [DllImport("user32.dll")] private static extern bool BringWindowToTop(IntPtr h);
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] private static extern IntPtr SetFocus(IntPtr h);
    [DllImport("user32.dll")] private static extern bool PeekMessage(out MSG msg, IntPtr h, uint min, uint max, uint remove);

    [StructLayout(LayoutKind.Sequential)]
    private struct MSG {
        public IntPtr hwnd;
        public uint message;
        public UIntPtr wParam;
        public IntPtr lParam;
        public uint time;
        public int x, y;
        public uint lPrivate;
    }

    public static int Main(string[] args) {
        ulong handle;
        uint process;
        if (args.Length != 2
            || !ulong.TryParse(args[0], NumberStyles.HexNumber, CultureInfo.InvariantCulture, out handle)
            || !uint.TryParse(args[1], out process)) {
            return 1;
        }
        IntPtr target = IntPtr.Size == 8 ? new IntPtr(unchecked((long)handle)) : new IntPtr(unchecked((int)handle));
        uint owner;
        uint targetThread = GetWindowThreadProcessId(target, out owner);
        if (targetThread == 0 || owner != process) {
            return 1;
        }
        if (GetForegroundWindow() == target) {
            return 0;
        }
        uint foregroundThread = GetWindowThreadProcessId(GetForegroundWindow(), out owner);
        uint thread = GetCurrentThreadId();
        MSG msg;
        PeekMessage(out msg, IntPtr.Zero, 0, 0, 0);
        bool attachedForeground = false;
        bool attachedTarget = false;
        try {
            if (foregroundThread != 0 && foregroundThread != thread) {
                attachedForeground = AttachThreadInput(thread, foregroundThread, true);
            }
            if (targetThread != thread && targetThread != foregroundThread) {
                attachedTarget = AttachThreadInput(thread, targetThread, true);
            }
            if (GetWindowThreadProcessId(target, out owner) == 0 || owner != process) {
                return 1;
            }
            BringWindowToTop(target);
            SetForegroundWindow(target);
            SetFocus(target);
        } finally {
            if (attachedTarget) {
                AttachThreadInput(thread, targetThread, false);
            }
            if (attachedForeground) {
                AttachThreadInput(thread, foregroundThread, false);
            }
        }
        Stopwatch watch = Stopwatch.StartNew();
        do {
            if (GetForegroundWindow() == target && GetWindowThreadProcessId(target, out owner) != 0 && owner == process) {
                return 0;
            }
            Thread.Sleep(15);
        } while (watch.ElapsedMilliseconds < 180);
        return 1;
    }
}
`;
    // 使用 Windows 自带的编译能力生成本次会话的短时运行程序
    LocatorDefine.WINDOWS_FOCUS_BUILD = `
$ErrorActionPreference = "Stop"
Add-Type -TypeDefinition @'
${LocatorDefine.WINDOWS_FOCUS_SOURCE}
'@ -OutputAssembly $env:PREVIEW_NODE_TREE_FOCUS_EXECUTABLE -OutputType WindowsApplication
`;
    // 无法生成临时程序时沿用单次系统调用
    LocatorDefine.WINDOWS_FOCUS_FALLBACK = `
$ErrorActionPreference = "Stop"
Add-Type -TypeDefinition @'
${LocatorDefine.WINDOWS_FOCUS_SOURCE}
'@
exit [PreviewNodeTreeFocus]::Main(@("TARGET_HANDLE", "TARGET_PROCESS"))
`;
})(LocatorDefine || (exports.LocatorDefine = LocatorDefine = {}));
