# czh-signature 签名画板（uni-app x）

Vue 3 组合式 API、uvue 和 UTS 实现。`uni_modules/czh-signature/components/czh-signature/czh-signature.uvue` 是 easycom 入口，无需注册。支持全屏手写签名和原有的透明批注两种场景。

## 手写签名

```vue
<template>
    <view>
        <button @tap="visible = true">横屏签名</button>
        <image v-if="image != ''" :src="image" mode="aspectFit"></image>
        <czh-signature :visible="visible" orientation="landscape"
            @close="visible = false" @finish="onFinish"></czh-signature>
    </view>
</template>

<script setup lang="uts">
    const visible = ref(false)
    const image = ref('')
    const onFinish = (url : string) => {
        image.value = url
        visible.value = false
    }
    onResize(() => uni.$emit('appWindowResize'))
</script>
```

`pages/index/index.uvue` 演示了直接打开、取消、签名回显和重新签名。推荐将组件放在页面根容器下，使用自定义导航。App 页面请按上例转发 `onResize`，Web 和微信小程序也会直接监听窗口变化。

竖屏手机点「横屏」后，将手机逆时针横放即可书写，不要求开启系统自动旋转。已是横向窗口时不再旋转。切换方向时签名等比缩放，批注按内容区宽高分别缩放。预览、保存和完成均按书写方向导出 PNG，不含控件、提示或辅助线。空白签名不能提交。

## 参数

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| visible | boolean | false | 打开画板；关闭后再打开会清空笔迹 |
| mode | string | auto | `signature` 签名；`annotation` 批注；`auto` 在传入非空内容 id、文本或正数 `scroll-height` 时启用批注，其余为签名 |
| orientation | string | auto | 签名方向：`auto` 跟随窗口，`portrait` 竖签，`landscape` 横签（也接受 `abeam`） |
| bg-color | string | #ffffff | 签名纸及导出底色；签名传 `transparent` 可导出透明底 PNG。批注模式下只用于合成 |
| stroke-style | string | 空 | 画笔初始颜色，未指定时优先使用上次设置，首次为黑色 |
| line-width | number | 0 | 画笔粗细，1 到 20 px；0 读取上次设置，首次为 3 |
| open-smooth | boolean | true | 签名模式按笔速调整线宽；关闭后使用固定粗细 |
| scroll-height | number | 0 | 批注内容区的高度，单位 px，包括 45px 工具栏，默认取安全区高度减 44px |
| content-element-id | string | 空 | 批注保存时参与合成的页面内容元素 id |
| content-text | string | 空 | 微信小程序和 Web 截图失败时，用于重绘的纯文本 |

| 事件 | 参数 | 说明 |
| --- | --- | --- |
| finish | string | 「完成签名」返回 `data:image/png;base64,...`，不下载、不写相册。页面按需将 `visible` 设为 `false` |
| save | 无 | 「保存」成功写入相册或浏览器开始下载后触发，不关闭画板 |
| close | 无 | 用户取消，页面需要同步将 `visible` 设为 `false` |
| orientationChange | string | 点击切换方向后返回 `portrait` 或 `landscape` |

## 透明批注

原画板接入方将组件标签改为 `czh-signature`，其余属性和 `close`、`save` 事件不变。仅使用 `visible`、未传内容或高度的旧调用需指定 `mode="annotation"`。

```html
<czh-signature mode="annotation" :visible="showCanvas" :scroll-height="scrollHeight"
    content-element-id="demo-content" :content-text="canvasText" bg-color="#ffffff"
    @close="onCanvasClose" @save="onCanvasSave"></czh-signature>
```

参见 `pages/annotation/annotation.uvue`。批注覆盖层从 `statusBarHeight + 44px` 开始，需自绘等高导航，内容容器与覆盖层等宽同高。批注与底层内容保持同一方向，横屏时跟随页面重排。

- App：对内容元素 `takeSnapshot`，按工具栏高度裁剪，叠加笔迹后保存；内容不可用时退回纯笔迹。iOS 使用 `toDataURL` 写临时文件。
- Web：按需加载 html2canvas 1.4.1（MIT），优先宿主 `/static/lib`，其次插件自带 `static/lib`。选取可见 swiper 项，按滚动位置裁切，再叠加笔迹下载。远端图片需要 CORS 授权；截图失败或空白时按文本重绘。
- 微信小程序：以 `content-text` 合成底图，保存未获授权时退回图片预览，可长按保存。

## 资源与数据

组件不上传签名。画笔色盘及粗细沿用 `canvas_stroke_style` 和 `canvas_line_width` 缓存键。App 和小程序保存图片时可能请求相册授权，单独使用 `finish` 无需相册权限。静态资源随插件分发，签名工具图标来自 Lucide，授权见 `static/LICENSE-lucide.txt`。
