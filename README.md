# 冬日来信 · 3D 贺卡

这是从 `christmas-cards-main.zip` 中单独整理的贺卡体验，保留原项目的 Three.js 纸雕、信封和蜡封渲染。点开火漆后可以取出并翻阅贺卡；贺卡可再次合上，也能收回信封。贺卡画面两侧另有水晶球与极光星尘树入口，点击后在柔和弹层中打开对应的独立作品，关闭后回到贺卡。

## 本地运行

需要 Node.js 20 或更新版本。

```powershell
npm ci
npm run dev
```

打开终端给出的本地地址。页面需要支持 WebGL 的现代浏览器。水晶球和圣诞树只会在点击入口后加载，手机端也会限制渲染分辨率来降低 GPU 负担。

## 发布到 GitHub Pages

页面需要支持 WebGL 的现代浏览器。设备第一次绘制 3D 卡片较慢时，会先显示与卡面同尺寸的预览封面；3D 首帧完成后再平滑交接。点击封面或底部按钮都能开合贺卡。

把项目根目录推送到仓库的 `main` 分支，然后在仓库的 **Settings → Pages → Build and deployment** 中选择 **GitHub Actions**。工作流会构建静态文件并发布到 Pages，项目仓库和 `username.github.io` 根仓库的资源路径都会自动处理。

## 修改内容

- 收件称呼、祝福和署名：`src/components/card-only/CardOnlyExperience.tsx`
- 字体：打开页面后使用右上角“字体”菜单切换宋体或黑体；正文优先使用 Noto Serif SC，界面标签优先使用 Noto Sans SC，设备没有这些字体时会自动回退到系统中文字体。
- 卡片纸雕：采用 `forest-letter` 素材。
- 左侧水晶球页面：`public/gifts/christmas-globe.html`。
- 右侧圣诞光树页面：`public/gifts/christmas-tree-threejs.html`。树的 Three.js 模块从 unpkg CDN 加载，访问时需要联网。

- 音乐：展开贺卡播放《柔光灯》，点击水晶球切换冬日纯音乐，点击圣诞树切换圣诞氛围音乐；三首歌曲循环播放并以 1.2 秒淡入淡出切换，可用右上角音符按钮静音。
- 三首音乐位于 `public/audio/`，只在播放时加载；素材和源渲染器遵循随附 `LICENSE` 中的 PolyForm Noncommercial 条款。
