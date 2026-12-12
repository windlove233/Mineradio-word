# Mineradio-word

FlowLyrics 是为 Windows 版 [Mineradio](https://github.com/XxHuberrr/Mineradio-paused) 2.2.0 制作的非官方悬浮歌词扩展。播放歌曲时自动编排画面，切换歌曲后重新生成。当前版本面向主播放窗口。

## 使用

每次启动默认使用 MR 原版画面。选择的画面模式在本次运行中随切歌保留，不改变顺序播放、循环或随机播放设置。

1. **进入**　播放音乐后将鼠标移到窗口下边缘，点击进度条上方的「悬浮歌词」。
2. **操作**　靠近左边缘中部唤出 MR 歌单，靠近底部唤出原生进度条与播放控件。顶部搜索和窗口按钮仍然可用。
3. **退出**　点击画面上方的「退出悬浮歌词」，或底部的「返回原版」，也可按 **Esc**。音乐会继续播放。原生弹窗打开时先由弹窗处理 Esc。

**Alt + Shift + L** 双向切换。特效面板「歌词行数」附近也保留了开关。输入文字时不触发插件快捷键。

- 有逐词时间时，按原词的起始时间和持续时间绘制，延音时字距轻微舒展。
- 普通 LRC 按行起点同步，行内显现由程序估算。MR 提供译文时显示第二行。
- 无歌词时显示歌名和歌手。可以通过 MR 的自定义歌词功能补充带时间的歌词。
- 暂停会冻结画面，拖动进度会重新计算镜头和曲线。播放时读取 MR 的时域音频数据绘制波形，没有分析数据时使用静态细线。
- 回到首页或展开歌单架时暂时让出画面。关闭扩展即可回到原有舞台。

## 安装或卸载

仅适用于含有 `resources\app\public\index.html` 的解包版安装目录。先退出 MR，在仓库目录打开 PowerShell，按实际路径执行。

```powershell
.\install.ps1 -PublicDir 'D:\Mineradio\resources\app\public'
```

安装脚本备份原页面到同目录的 `index.flowlyrics-original`，复制 `js\flowlyrics.js`，并在 MR 模块加载完成后引入该文件。备份只在首次安装时建立。重新运行脚本可更新插件。播放器升级可能还原页面，请先检查版本兼容性。

卸载命令会移除扩展和页面中的加载标签，保留备份。

```powershell
.\install.ps1 -PublicDir 'D:\Mineradio\resources\app\public' -Remove
```

## 实现和范围

播放器时间加上 MR 的歌词偏移决定画面。程序把每行放在三维空间中，通过透视投影画在 Canvas 上。由歌词间隔控制连续的镜头运动。引导线前端有独立进度，已画过的位置由固定空间函数计算，后端在画外裁剪。背景为暖色颗粒，转场包含竖线和扩散涟漪。

扩展依赖 MR 的前端变量和页面结构。它不请求网络、不上传歌词、不包含播放器、音源、用户配置或歌曲。有些音源只有逐行歌词或缺少译文，扩展不会自行转录或翻译。实际帧率受设备和播放器后台策略影响。当前不含视频导出和编排编辑器。

## 验证

使用 Node.js 运行轨迹、拖动和歌词数据测试。

```powershell
node tests/engine.cjs
```

集成测试需要 Chromium headless shell，以及已安装扩展的 MR 前端目录。测试在回环地址加载真实页面，使用隔离浏览器配置和临时合成的静音 WAV，涵盖 MR 本地导入、切歌、自定义歌词、偏移、暂停、跳转和两种开关。测试生成的画面在 `.lab/render.png`。测试不覆盖 Electron 外壳、第三方在线服务或所有显示器配置。

```powershell
node tests/browser.cjs 'C:\path\to\chrome-headless-shell.exe' 'D:\Mineradio\resources\app\public'
```

本扩展按 GPL-3.0-only 发布，详见 [LICENSE](LICENSE)。
