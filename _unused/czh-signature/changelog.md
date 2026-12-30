## 1.0.0 (2026-12-12)
- `czh-signature` 首次发布，支持全屏签名、横竖屏切换、速度笔锋、预览和 `finish` 图片回调。
- 保留透明批注模式、30 色画笔、粗细缓存、逐笔撤销及各端合成保存；增加单点笔迹和 Web 鼠标输入。
- 示例首页直接签名，原题目示例移至 `pages/annotation/annotation`。

### 原批注画板历史说明（2026-10-31）

#### H5 截图优化
- **H5 保存改为截真实页面**：用 html2canvas 截内容区（富文本、公式、配图都保留）再叠加笔迹，不再是纯文本重绘
- 修正 H5 滚动错位：html2canvas 不认内层滚动容器的 `scrollTop`，改为截滚动内容层（`.uni-scroll-view-content`，高度取 `scrollHeight`）后按位移裁切，导出的就是屏幕上看到的那一段
- swiper 场景：只截与画板区域重合度最高的 `swiper-item`，避免拿到未渲染的槽位
- 截图内容为空时自动回退为纯文本重绘，不会导出白图；长内容自动降为 1 倍像素比
- html2canvas 1.4.1（MIT）随插件分发在 `static/lib`，首次保存时才动态加载；宿主项目放在 `static/lib/html2canvas.min.js` 时优先用宿主的

#### 初始功能
- 首个版本，按 uni_modules 规范发布，支持插件市场一键导入与从市场更新
- 透明覆盖批注画板：页面内容上手写，多色画笔 / 粗细 / 撤销 / 清空，画笔设置本地持久化
- 保存管线：内容快照 → 铺底色 → 合成笔迹 → 再次快照存相册；快照失败降级为 `toDataURL` + `FileSystemManager` 落临时文件
- **不依赖任何第三方插件**：撤销了对 `lime-file-utils` 的依赖，鸿蒙端改用 uni 内置 `FileSystemManager.writeFile`（HBuilderX 4.61+ 支持）写 base64
- 导航栏四个图标随插件分发（`static`），导入后无需再往项目 static 里拷图
- 颜色面板按可用宽度现算色块尺寸（每行固定 10 个，18~32px），窄屏不再出现最后一个色块换行错位
