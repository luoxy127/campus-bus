# 校车接送任务管理系统

福建师范大学校车接送任务的全流程管理：**管理端派单 → 司机扫码认定 → 地图跟踪与偏离报警 → 手写签名完成 → AI 智能查询**。
两个操作端（后台管理员 PC 端 + 司机移动端）+ 一个后端服务，前后端分离：Node.js + TypeScript 后端、Vue3 后台管理端、uni-app x 司机移动端。

---

## 一、功能对照（需求 → 实现）

| # | 功能要求 | 实现情况 | 位置 |
| --- | --- | --- | --- |
| 1 | 司机端与后台端 | 管理端 PC 网页 + 司机端 App（uni-app x，Android 真机） | `admin/`、`driver/` |
| 2 | 校车、司机管理 | 增删改查、状态维护（空闲/运行/维修）、司机账号与密码重置 | 管理端「校车管理」「司机管理」 |
| 3 | 路线管理 | 路线增删改查、坐标点编辑、里程与时长自动计算、地图预览 | 管理端「路线管理」 |
| 4 | 任务创建 | 校车 + 司机 + 路线 + 起止时间 + 备注，创建时校验车辆时间冲突 | 管理端「接送任务 - 新建」 |
| 5 | 查看路线运行情况 | 任务详情：规划路线 + 实际轨迹 + 偏离路段回放 | 管理端「任务详情」/ 司机端详情 |
| 6 | 司机扫码认定 | 扫描车窗二维码 `campusbus://bus/<车辆编码>`，后端校验是否派车一致 | 司机端「扫码认定」 |
| 7 | 地图跟踪 + 偏离报警 | 轨迹点上报，点到路线折线最短距离 > 150 m 且连续 3 点 → 生成报警（5 分钟冷却） | 后端 `reportTrack` + 管理端「报警中心」 |
| 8 | 手写签名 | czh-signature 横屏签名板，base64 上传存 PNG，签名可回看 | 司机端「手写签名」 |
| 9 | AI 智能查询 | DeepSeek Agent（function calling）调用任务接口；无 Key 自动降级为规则解析 | 后端 `/api/agent/chat`，司机端 & 管理端均有入口 |
| 10 | 身份认证与受限操作 | JWT 登录，`admin` / `driver` 角色隔离：司机只能读写自己的任务 | 后端 `middleware/auth.ts` |

技术性要求：前后端分离（Express + Vue3 / uni-app x）、Node.js + TypeScript 全链路类型、SQLite 持久化、Agent 通过工具调用数据库接口（不直接写 SQL）、Vue3 + TailwindCSS + Pinia + 高德地图、uni-app x + TypeScript。

---

## 二、目录结构

```
校车接送管理系统/
├─ server/                 后端：Express + TypeScript + SQLite（better-sqlite3）
│  ├─ src/
│  │  ├─ app.ts            应用装配（中间件、路由）
│  │  ├─ server.ts         启动入口
│  │  ├─ config/env.ts     环境变量
│  │  ├─ db/               schema / 连接 / 种子数据
│  │  ├─ middleware/       JWT 鉴权、角色校验、统一错误处理
│  │  ├─ modules/          auth / bus / driver / route / task / alarm / stats / agent
│  │  └─ utils/            统一响应、地理计算（点到折线距离）
│  ├─ data/                bus.db（运行时生成）、signatures/（签名 PNG）
│  └─ .env.example
├─ admin/                  后台管理端：Vue3 + TS + Vite + TailwindCSS + Pinia + 高德地图
│  └─ src/
│     ├─ api/              http 封装、接口函数、类型
│     ├─ stores/auth.ts    Pinia 登录态
│     ├─ router/           路由与登录守卫
│     ├─ components/       布局、状态徽标、弹窗、地图（高德 + 无 Key 兜底）、AI 助手抽屉
│     └─ views/            登录 / 总览 / 任务 / 任务详情 / 校车 / 司机 / 路线 / 报警
└─ driver/                 司机端：uni-app x + TypeScript（HBuilderX 打开）
   ├─ pages/login          登录（可改服务器地址）
   ├─ pages/task/list      我的任务
   ├─ pages/task/detail    任务详情：地图 + 轨迹 + 模拟上报 + 偏离演示
   ├─ pages/scan           扫码认定（uni.scanCode + 手动兜底）
   ├─ pages/signature      手写签名（czh-signature）
   ├─ pages/ai             AI 智能查询对话
   └─ utils/              请求封装 / 类型映射 / 格式化
```

---

## 三、快速启动

### 1. 后端（必需）

```bash
cd server
npm install           # 首次
cp .env.example .env  # 首次：Windows 可直接复制文件改名
npm run seed          # 初始化演示数据（重建用 npm run seed -- --force）
npm run dev           # http://localhost:3001 ，健康检查 /api/health
```

### 2. 管理端

```bash
cd admin
npm install           # 首次
npm run dev           # http://localhost:5173 ，已把 /api 与 /uploads 代理到 3001
```

浏览器打开 <http://localhost:5173>，账号 `admin / admin123`。

### 3. 司机端（uni-app x，需 HBuilderX + Android 真机）

1. HBuilderX → 文件 → 导入 → 从本地目录导入 `driver/`，项目类型选 **uni-app x**。
2. 签名插件 **czh-signature 已随工程放在 `driver/uni_modules/czh-signature/`**（v1.0.0，easycom 免注册，直接可用）；如需重新导入：HBuilderX 菜单「工具 → 插件市场」搜索 `czh-signature` → 导入到项目。本项目不强依赖其它插件。
3. 服务器地址：`driver/utils/config.uts` 的 `DEFAULT_BASE_URL` 已填 `http://192.168.43.106:3001`（本机热点 IP）；换网络后改这里，或登录页展开“服务器地址”直接填。
4. **首次运行先取 AppID**：HBuilderX 打开 `manifest.json` → 基础配置 → 点「重新获取 AppID」（需已登录 DCloud 账号）。当前是占位值 `__UNI__CAMPUSBUS`，不换会提示缺少 AppID。
5. 手机开启 USB 调试 → HBuilderX「运行 → 运行到 Android App 基座」，首次运行会往手机装标准基座并编译本工程。
6. 用 `driver1 / 123456` 登录。

> 手机与电脑必须同一 Wi-Fi；真机不能用 `localhost`，Android 模拟器用 `http://10.0.2.2:3001`；电脑防火墙需放行 3001 端口。
> uni-app x 需在 HBuilderX 内编译（命令行无法编译 uvue），首次运行若提示类型报错，按提示微调即可，逻辑与接口调用方式与文档一致。

### 4. 正式部署（单端口，答辩用这个）

上面的 `npm run dev` + `vite` 是开发模式（两个进程、两个端口）。**部署/演示改成单端口**：管理端构建产物由后端同端口托管，只有 `node dist/server.js` 一个进程。

项目根目录：

```powershell
.\deploy.ps1 -Seed     # 构建 admin + 编译 server + 重建演示数据 + 启动
```

- 管理端：`http://localhost:3001/`（不再是 5173）
- 手机端：`http://电脑IP:3001/api`（手机与电脑同一 Wi-Fi，防火墙放行 3001）
- 参数：`-SkipBuild` 只重启不构建，`-Port 8080` 换端口

配置项在 `server/.env` 的 `ADMIN_DIST=../admin/dist`（存在 index.html 才托管），前端 history 路由的刷新 404 已由后端 index.html 回退处理。完整步骤、云服务器、开机自启、故障排查见 [`docs/部署文档.md`](docs/部署文档.md)。

---

## 四、演示账号与数据

| 角色 | 账号 | 说明 |
| --- | --- | --- |
| 管理员 | `admin / admin123` | 管理端全部功能 |
| 司机 | `driver1 ~ driver5 / 123456` | driver1=陈明、driver2=林芳、driver3=黄志强、driver4=王海、driver5=郑小雨 |

种子数据：5 辆校车（含 1 辆维修中）、5 名司机、3 条路线（旗山校区→福州南站 / 大学城地铁站 / 仓山校区）、6 个任务——1 个进行中（23 个轨迹点 + 1 条待处理偏离报警）、1 个已完成（带签名 PNG）、1 个已取消、其余待认定/已认定。

**任务归属（2026-12-29 这一天的种子）**

| 时间 | 任务 | 状态 | 司机 | 车辆 |
| --- | --- | --- | --- | --- |
| 今天 07:30–08:20 | `TSK…001` | 进行中（带轨迹+报警） | 陈明 driver1 | 闽A12345 |
| 今天 11:30–12:10 | `TSK…002` | 待认定 | 陈明 driver1 | 闽A23456 |
| 今天 16:30–17:20 | `TSK…003` | 已认定 | 黄志强 driver3 | 闽A34567 |
| 明天 07:30 | `TSK…001` | 待认定 | 林芳 driver2 | 闽A12345 |
| 昨天 | `TSK…001` / `002` | 已完成（含签名）/ 已取消 | 王海 / 郑小雨 | 闽A45678 / 闽A56789 |

司机端演示只需要登录 `driver1`：他名下今天既有「进行中」也有「待认定」，扫码认定 → 开始 → 模拟偏离 → 签名完成可以一条线走完，不用来回切账号。
车辆编码（二维码内容）每次 `npm run seed` 随机生成，在「校车管理」列表里查看。

---

## 五、需要你补的两个 Key

### DeepSeek（AI 查询）

`server/.env`：

```ini
DEEPSEEK_API_KEY=sk-你的key
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-chat
```

不填也能演示：Agent 自动降级为**规则解析**（识别“今天/本周/进行中/待认定/某任务编号”等关键词直接查库），回答里会标注走的是兜底模式。

### 高德地图（管理端地图）

注意区分两种 Key，别拿同一个混用：

| Key 类型 | 服务平台选择 | 有没有安全密钥 | 用在哪 |
| --- | --- | --- | --- |
| Web 端（JS API） | Web端(JS API) | **有**（列表里单独一列） | 管理端浏览器地图 |
| Android 平台 | Android平台 | **没有**（显示 `—`） | 司机端 App 的 `<map>` |

`admin/.env`（已建好，直接填值后**重启** `npm run dev`）：

```ini
VITE_AMAP_KEY=Web端(JS API)的Key
VITE_AMAP_SECURITY_CODE=该Key对应的安全密钥
```

不填也能演示：地图组件自动降级为 **SVG 示意图**（按经纬度等比投影画路线/轨迹/偏离点），页面会显示“未配置高德 Key · 示意图”。

司机端 `<map>` 组件：**HBuilderX 标准基座自带地图 Key，真机运行时通常直接能看到底图**，不必先申请 Android Key；只有做自定义基座或正式打包 apk 时，才需要在 HBuilderX 的 manifest → App 模块配置 → Maps 填自己的 **Android 平台 Key**，并在高德控制台给它绑定 PackageName 与 SHA1（标准基座的包名是 `io.dcloud.HBuilder`，SHA1 用你自己签名证书的）。无论如何，地图能否显示都不影响**轨迹上报、偏离判定与报警**（距离由后端算）。

---

## 六、5 分钟演示脚本

1. **管理端总览**：`http://localhost:5173` 登录 → 今日任务 3、进行中 1、待认定 2、已认定 1、未处理报警 1，近 7 天柱状图、状态分布、最近报警、司机排行。
2. **新建任务**：接送任务 → 新建 → 选校车/司机/路线/时间 → 若该车时段冲突会提示「校车 闽A12345 在该时段已有任务」，换车后可创建成功。
3. **任务详情看跟踪**：点进行中的任务（陈明 闽A12345）→ 规划路线（蓝）+ 实际轨迹（绿）+ 偏离点（红）、偏离报警卡片、操作记录时间线。
4. **报警处理**：报警中心 → 标记已处理 → 总览未处理数减少。
5. **司机端扫码认定**：司机端登录 `driver1` → 打开今天 11:30 的「待认定」任务（车辆 闽A23456）→ 扫码认定 → 扫错车（别的车二维码/手动粘贴别的编码）会被拦下并提示应扫车辆；扫对后状态变「已认定」。
6. **开始任务 + 轨迹上报**：详情 → 开始任务 → “模拟偏离 3 点” → 提示已触发偏离报警 → 管理端报警中心出现新报警。
7. **手写签名完成**：详情 → 结束任务并签名 → 横屏手写 → 提交 → 任务变「已完成」，管理端任务详情能看到签名图。
8. **AI 助手**：管理端右下角「AI 助手」→ 点快捷提问「现在有几条未处理的报警？」「本周一共有多少任务？」，回答下方会显示 `deepseek` 标签和「工具：任务统计 / 查询任务」，能直接证明模型是真调了库而不是瞎编；司机端「AI 查询」页问“我今天有哪些任务”，只会返回自己的任务。

---

## 七、常见问题

- **演示前一天记得刷数据**：`cd server && npm run seed -- --force`。种子任务按“相对今天”生成（今天 3 条、明天 1 条、昨天 2 条），隔几天不重跑，“今日任务”会变成 0，AI 问今天也会答“没有任务”。
- **管理端接口 401/401 跳登录**：token 存 localStorage（`campus_bus_token`），过期 12 小时，重新登录即可。
- **司机端请求失败**：先看 `utils/config.uts` 的 IP 是否正确、手机与电脑同网、后端是否 `npm run dev`、Windows 防火墙是否放行 3001。
- **二维码扫不对**：二维码内容是 `campusbus://bus/车辆编码`，编码在「校车管理」列表实时查看；也可在司机端扫码页手动粘贴内容兜底。
- **地图空白**：见第五节，管理端为 SVG 示意图属正常现象。
- **AI 回答日期不对 / 查不到今天**：先确认后端是刚重启的（改了 `.env` 必须重启），再 `curl http://localhost:3001/api/health` 看 `agent` 是否为 `deepseek`；日期由后端注入提示词并在 `dateRange` 参数里换算，正常不会再让模型自己猜日期。
- **重置演示数据**：`cd server && npm run seed -- --force`（会清空任务、轨迹、报警、签名）。
