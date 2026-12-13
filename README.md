# NextTV

<div align="center">
  <img src="./public/logo.png" alt="NextTV Logo" width="50" height="50" />

  <p><strong>现代化的视频流媒体播放平台</strong></p>

  <p>
    一个功能丰富的视频流媒体应用，支持多源搜索、智能播放、弹幕互动和历史记录管理
  </p>
</div>

<div align="center">

![Next.js](https://img.shields.io/badge/Next.js-16.4.6-000?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19.3.0-61dafb?logo=react)
![TailwindCSS](https://img.shields.io/badge/TailwindCSS-4.3.3-38bdf8?logo=tailwindcss)
![ArtPlayer](https://img.shields.io/badge/ArtPlayer-5.4.0-ff6b6b)
![HLS.js](https://img.shields.io/badge/HLS.js-1.7.1-ec407a)
![License](https://img.shields.io/badge/License-MIT-green)
![Docker Ready](https://img.shields.io/badge/Docker-ready-blue?logo=docker)

</div>

---

## 特性

- 🔒 **密码登录** - 支持密码登录
- 🎬 **多源视频搜索** - 支持自定义多个视频源 API，聚合搜索电影和电视剧
- 🎬 **预测速** - 支持自定义多个视频源 API，聚合搜索电影和电视剧
- 🎥 **高级播放器** - 基于 Artplayer，支持 HLS/M3U8 流媒体播放
- 💬 **弹幕系统** - 实时弹幕显示，支持多个弹幕源配置
- 🚀 **去广告功能** - 自动过滤 M3U8 流中的广告片段
- ⏭️ **智能跳过** - 自动跳过片头片尾，可自定义跳过时间点
- 📝 **播放历史** - 自动保存观看进度，随时继续观看
- ⭐ **收藏管理** - 收藏喜爱的视频，方便快速访问
- 🎯 **豆瓣推荐** - 集成豆瓣 API，展示热门和高分影视内容
- 🎯 **红果短剧推荐** - 基于红果短剧数据，展示热门和高分短剧内容
- 🔗 **自定义豆瓣代理** - 自定义豆瓣 API 代理和图片代理，防止连接问题
- ⚙️ **灵活配置** - 可视化管理视频源和弹幕源，支持导入导出
- 📡 **数据源订阅** - 订阅 LibreTV、DecoTV 或 NextTV 远程 JSON 配置，按订阅合并更新视频源
- 📲 **PWA 支持** - 可安装到桌面/主屏幕，缓存静态资源与已访问页面，提供基础离线回退
- ⌨️ **快捷键支持** - 丰富的键盘快捷键，提升观看体验
- 🔔 **首页剧集更新提醒** - 首页继续观看区域展示剧集更新提醒
- 🔗 **直链播放** - 支持直链播放(尝试使用openlist的链接播放高清视频)，支持 MP4，m3u8 等多种格式
- 🔗 **视频源探索** - 直接探索视频源内容

---

<details>
  <summary>点击查看项目截图</summary>
  <img src="https://tncache1-f1.v3mh.com/image/2026/11/17/855d434e431be1ec3439677ceae24aff.jpg" alt="主页截图" style="max-width:600px">
  <img src="https://tncache1-f1.v3mh.com/image/2026/11/17/7ce964454a711a29661e707086856456.jpg" alt="源浏览截图" style="max-width:600px">
  <img src="https://tncache1-f1.v3mh.com/image/2026/11/17/e9c452f4a585e4f45bc64f8899e5e17b.jpg" alt="播放截图" style="max-width:600px">
  <img src="https://tncache1-f1.v3mh.com/image/2026/11/17/e138bb4ff94e35d85fbb431d282b066a.jpg" alt="设置截图" style="max-width:600px">
</details>

---

---

### 重要说明：

- **本项目为空壳播放器，自带唯一播放源不稳定，仅供学习使用，请自行更换播放源**
- **本项目不添加用户登录以及认证功能**
- **本项目完全由 Claude Code 生成，仅作为学习参考，请勿用于商业用途**

---

## 技术栈

### 核心框架

- **Next.js** 16.3.3 - React 服务端渲染框架
- **React** 19.2.8 - 用户界面构建库
- **Tailwind CSS** 4.3.3 - 现代化 CSS 框架

### 播放器相关

- **Artplayer** 5.4.0 - 功能丰富的 HTML5 视频播放器
- **HLS.js** 1.7.1 - HTTP Live Streaming 支持
- **artplayer-plugin-danmuku** 5.3.0 - 弹幕插件

### 状态管理

- **Zustand** 5.0.15 - 轻量级状态管理库

---

## 快速开始

### 前置要求

- Node.js 18.0 或更高版本
- npm 或 yarn 包管理器

### 安装

```bash
# 克隆项目
git clone https://github.com/yourusername/NextTV.git
cd NextTV

# 安装依赖
bun install

# 创建.env.local文件并写入以下内容
SESSION_SECRET=<your secret>
PASSWORD=<your password>

# 启动开发服务器
bun dev
```

访问 [http://localhost:3000](http://localhost:3000) 查看应用。

也可以通过局域网 HTTP 地址（例如 `http://192.168.0.5:3000`）访问。登录会话的
Cookie 会根据当前请求协议自动设置：HTTPS 使用 `Secure`，HTTP 不使用
`Secure`。通过反向代理部署时，请确保代理正确传递 `X-Forwarded-Proto`。

### 构建生产版本

```bash
# 构建项目
bun run build

# 启动生产服务器
bun start
```

---

## 主要功能

### 1. 视频搜索

- 支持多个视频源聚合搜索
- 分页浏览搜索结果
- 展示视频封面、标题和简介

### 2. 视频播放

- **HLS 流媒体支持**：原生 HLS 和 HLS.js 自动降级
- **自动去广告**：通过过滤 M3U8 中的 `#EXT-X-DISCONTINUITY` 标签去除广告
- **片头片尾跳过**：可配置自动跳过的起止时间
- **剧集切换**：上一集/下一集快速切换
- **进度保存**：自动保存播放进度（每 5 秒）
- **弹幕显示**：实时加载和显示弹幕评论

### 3. 如何设置弹幕播放源

请基于以上两个项目自行搭建弹幕源：

- [danmu_api](https://github.com/SeqCrafter/danmu_api)

对于`danmu_api`来说

```
https://<搭建地址>/{token}/api/v2/douban?douban_id=36481469&episode_number=1
```

在 NextTV 的设置中，弹幕源应该为`/api`之前的地址，例如：

```
https://<搭建地址>
```

或者

```
https://<搭建地址>/{token}
```

### 4. 播放历史

- 自动记录观看历史（最多 20 条）
- 显示观看进度和剧集信息
- 快速跳转到历史记录
- 支持删除单条或清空全部历史

### 5. 收藏管理

- 收藏喜爱的影视作品
- 查看收藏列表
- 快速访问收藏内容

### 6. 豆瓣推荐

- 首页展示豆瓣热门和高分内容
- 支持按标签筛选（热门、最新、经典、豆瓣高分等）
- 自定义标签管理（添加、编辑、删除）
- 分页浏览推荐内容

### 7. 设置管理

- **视频源管理**：
  - 添加/编辑/删除视频源
  - 启用/禁用视频源
  - 调整源优先级
  - 导入/导出配置
  - 添加、编辑、检查和取消数据源订阅

- **弹幕源管理**：
  - 类似视频源的管理功能
  - 支持多个弹幕源配置

---

### 8. 导入导出功能

除了手动添加源外，如果你非要添加大量源，可以使用导入功能，格式如下：

```json
{
  "videoSources": [
    {
      "name": "xx资源",
      "key": "xxxx",
      "url": "https://xxxx/api.php/provide/vod",
      "description": ""
    }
  ],
  "danmakuSources": [
    {
      "name": "xxxx",
      "url": "https://xxxx/api/v2/douban"
    }
  ]
}
```

### 9. 数据源订阅

在“设置 → 视频源 → 数据源订阅”中添加公开的 HTTP(S) JSON 配置 URL。添加后需要手动点击“检查”，也可使用“全部检查”并发检查所有已启用订阅；不会在页面刷新、后台或服务端定时自动拉取。

支持以下配置结构，解析时会自动识别：

```json
{
  "sources": [
    { "name": "示例资源", "key": "example", "api": "https://example.com/api.php/provide/vod" }
  ]
}
```

```json
[
  { "name": "数组源", "url": "https://example.org/api.php/provide/vod" }
]
```

DecoTV 的 `api_site` 键值结构也可直接使用：

```json
{
  "api_site": {
    "example": {
      "name": "示例资源",
      "api": "https://example.com/api.php/provide/vod"
    }
  }
}
```

NextTV 设置导出中的 `{ "videoSources": [...] }` 同样受支持。源地址字段支持 `url`、`api`、`apiUrl`、`baseUrl`，名称字段支持 `name`、`title`、`siteName`；只导入 HTTP(S) 视频源，不导入直播源和弹幕源。

**限制与重试**

| 项目 | 限制/行为 |
| --- | --- |
| 订阅数量 | 最多 50 个；规范化后相同的 URL 不可重复注册 |
| 单个配置 | 最多 100 个有效、按 URL 去重后的视频源 |
| 响应大小 | 最大 512 KiB |
| 请求与读取超时 | 每次尝试 8 秒，包含响应体读取 |
| 重定向 | 最多 5 次，并逐跳校验目标 |
| 失败重试 | 网络错误、超时、429、5xx 最多 3 次请求尝试（2 次退避等待）；确定性 4xx 不重试 |
| 并发 | 同一订阅的进行中检查复用同一 Promise；全部检查最多 3 个并发 |
| 失败处理 | 保留上次成功快照和已导入源，记录连续失败与错误信息 |
| 登录与安全 | 拉取接口需要有效会话；禁止凭据 URL、localhost、内网/保留 IP 及解析到这些地址的域名 |

> 由于上述 SSRF 防护，不能订阅 `http://127.0.0.1`、局域网地址或仅在内网可访问的配置服务。请使用部署环境可公开解析和访问的 HTTPS 地址。DNS 重绑定的完整固定连接防护需要自定义网络 Agent，当前版本会在连接前校验全部 DNS 结果。

**合并、冲突和取消语义**

- 订阅 URL 会统一主机大小写、默认端口、查询参数顺序、空查询和非根路径尾斜杠；例如 `/config` 与 `/config/` 视为同一订阅地址。
- 来源以规范化 URL 为身份。同一逻辑 `key` 更换 API URL 会按“删除旧 URL、新增新 URL”处理，因此原来源 ID、排列位置和本地启用状态不会沿用到新 URL。
- 每个导入源带有 `subscriptionId` 和 `sourceKey`。更新只增删改该订阅拥有的源，不覆盖手动源或其他订阅。
- 更新时保留已有源 ID、排列位置和用户设置的启用状态；远程名称和 key 会同步。
- 同一 URL 已被手动源或其他订阅占用时，不创建重复条目，并在检查结果中报告冲突。占用释放后，后续检查可补入该源。
- 手动删除某个已导入源后，只要远程内容没有删除或修改它，后续检查不会反复将其加回；远程新增条目仍会正常导入。
- 取消订阅时可选择“保留已导入源”（移除订阅归属并转为手动源）或“移除订阅及来源”。
- “恢复默认视频源”或导入不含 `subscriptions` 的旧配置会清除已应用快照基线，下一次检查按首次导入重新合并。
- 设置导出包含订阅和来源归属；导入新备份会恢复订阅及最近成功快照，不会自动发起网络请求。

**编程调用**

以下 API 均在客户端使用：

```js
import {
  checkSubscription,
  checkAllSubscriptions,
  previewSubscription,
} from "@/lib/subscriptions/clientRuntime";
import {
  subscribeToSubscriptionEvents,
} from "@/lib/subscriptions/events";
import { useSubscriptionsStore } from "@/store/useSubscriptionsStore";

const store = useSubscriptionsStore.getState();
const subscription = store.addSubscription({
  name: "我的订阅",
  url: "https://example.com/sources.json",
});

const unsubscribe = subscribeToSubscriptionEvents((event) => {
  // subscription.added / updated / created / unchanged / error / removed
  console.log(event.type, event.subscriptionId, event.counts);
});

const result = await checkSubscription(subscription.id);
const allResults = await checkAllSubscriptions();

// 只拉取并计算差异，不修改订阅或视频源。
const preview = await previewSubscription(subscription.id);
console.log(preview.diff, preview.previewSources, preview.conflicts);

store.setSubscriptionEnabled(subscription.id, false);
store.updateSubscription(subscription.id, { name: "新名称" });
store.removeSubscription(subscription.id); // 仅删除订阅，来源处理见 merge.js

unsubscribe(); // 组件卸载时必须调用，避免残留监听器
```

取消订阅时如需同时处理视频源：

```js
import { useSettingsStore } from "@/store/useSettingsStore";
import { detachSubscriptionSources } from "@/lib/subscriptions/merge";

const { videoSources, setVideoSources } = useSettingsStore.getState();
setVideoSources(detachSubscriptionSources(videoSources, subscription.id, true));
useSubscriptionsStore.getState().removeSubscription(subscription.id);
```

`detachSubscriptionSources` 的第三个参数为 `false` 时保留来源并转为手动源，为 `true` 时移除该订阅拥有的来源。

**扩展新格式**

在解析入口加载的模块中注册适配器即可，网络、重试、事件和合并流程无需修改：

```js
import { registerSubscriptionAdapter } from "@/lib/subscriptions/adapters";

const unregister = registerSubscriptionAdapter("my-format", (data) => {
  if (data?.my_sources === undefined) return null;
  return data.my_sources.map((item) => ({
    name: item.title,
    url: item.api,
    key: item.id,
    enabled: true,
    type: "video",
  }));
});

// 卸载扩展时：unregister();
```

适配器返回 `null` 表示不匹配当前格式；返回数组（包括空数组）表示匹配。最终 URL 规范化、去重、数量限制和空源校验由统一解析器完成。

**测试**

```powershell
# 如已安装 Bun
bun test

# Windows 环境也可通过临时 Bun 运行器执行，无需新增项目依赖
npx --yes bun@1.3.5 test
```

测试中的远程请求、DNS、时钟和并发均为注入或模拟，不访问真实第三方配置或内网地址。

### 10. PWA 与离线访问

项目使用 `@serwist/turbopack` + `serwist`，兼容当前 Next.js 16 Turbopack 构建，无需把 `next dev` 或 `next build` 切换为 Webpack。

**安装要求**

- 生产环境，且通过 HTTPS 或 `localhost` 访问；普通 HTTP 局域网地址无法注册 Service Worker。
- 使用支持 Web App Manifest 和 Service Worker 的 Chrome、Edge、Safari 或 Firefox。
- 桌面浏览器可从地址栏安装图标选择“安装”；iOS Safari 使用“分享 → 添加到主屏幕”。
- Manifest 位于 `/manifest.json`，包含 192/512 普通图标和 maskable 图标、Apple touch icon、`standalone` 启动模式及明暗主题颜色。

**缓存边界**

| 请求类型 | 策略 |
| --- | --- |
| `/_next/static/` 构建资源 | Cache First，最多 128 条、30 天未使用后过期 |
| 同源静态图片（不含 `/api/*` 图片代理和 `/_next/image`） | Stale While Revalidate，最多 64 条、7 天未使用后过期 |
| `/` 与 `/help` 文档导航 | Network First，5 秒网络超时，最多 32 条、7 天未使用后过期；设置、搜索、浏览和播放页不写入文档缓存 |
| RSC 数据载荷、`/api/*`、Server Action | 不写入 PWA 运行时缓存，始终走网络 |
| 跨域图片、视频、字幕和弹幕接口 | 不缓存，避免第三方响应及流媒体范围请求异常 |
| POST 等非 GET 请求 | 不缓存 |
| 重定向、非 200、`Cache-Control: no-store` 页面 | 不写入页面缓存，避免保存登录重定向或敏感响应 |

首次安装会预缓存离线页、Manifest、图标和公开静态资源。已经在线成功访问的首页或帮助页可在断网时重新打开；其他页面及从未访问且没有缓存的导航会显示 `/offline.html`。离线只提供基础外壳，搜索、播放、设置、登录及数据源更新仍需网络。

**更新与清理**

- Service Worker 位于 `/serwist/sw.js`，注册时使用 `updateViaCache: "none"`，避免浏览器缓存 SW 脚本本身。
- 新版本安装后 `skipWaiting` 并接管客户端，Serwist 清理旧预缓存，激活时还会清理 `nexttv-pwa-*` 下的旧版本运行时缓存。
- 不会在检测到更新时强制刷新正在使用的页面；下次重新加载或重新打开应用即可使用新版本。
- 开发环境不注册 SW；如浏览器中残留旧版本，可在开发者工具 → Application → Service Workers 中注销，并清除站点 Cache Storage。

**验证**

```powershell
npm run lint
npx --yes bun@1.3.5 test lib/pwa
npm run build
```

生产构建后，可在 Chrome/Edge DevTools 的 **Application → Manifest / Service Workers / Cache Storage** 检查安装信息、SW 状态和缓存；在 **Network** 中选择 Offline 后刷新，验证已缓存页面与离线回退。Lighthouse 的 PWA 检查可用于本地生产地址，但不同版本 Lighthouse 对 PWA 类别的评分项可能不同，且实际安装能力还取决于浏览器、HTTPS 和设备。

## 快捷键

播放器支持以下快捷键操作：

| 快捷键    | 功能       |
| --------- | ---------- |
| `空格`    | 播放/暂停  |
| `←`       | 快退 10 秒 |
| `→`       | 快进 10 秒 |
| `Alt + ←` | 上一集     |
| `Alt + →` | 下一集     |
| `↑`       | 增加音量   |
| `↓`       | 减少音量   |
| `F`       | 全屏切换   |

---

## 开发

### 启动开发服务器

```bash
bun dev
```

### 代码检查

```bash
bun run lint
```

### 构建项目

```bash
bun run build
```

---

## 部署方案

### 1. 使用 Vercel 部署（推荐）

Fork 项目后，点击 Vercel 按钮即可部署。
需要设置`SESSION_SECRET`和`PASSWORD`环境变量。
你可以使用[该网站](https://randomkeygen.com/secret-key)生成`SESSION_SECRET`。
密码按照你需要设置的设置即可


### 2. 其他支持 Next.js 的云函数都可以尝试
需要设置`SESSION_SECRET`和`PASSWORD`环境变量。
你可以使用[该网站](https://randomkeygen.com/secret-key)生成`SESSION_SECRET`。
密码按照你需要设置的设置即可

## 许可证

本项目采用 MIT 许可证 - 详见 [LICENSE](LICENSE) 文件。

---

## 致谢

- [Artplayer](https://github.com/zhw2590582/ArtPlayer) - 优秀的 HTML5 视频播放器
- [LunaTV](https://github.com/SzeMeng76/LunaTV) - 功能复杂的 Next.js 的播放器
- [LibreTV](https://github.com/LibreSpark/LibreTV) - 简易但不简单的播放器，本项目修改自 LibreTV
- [豆瓣](https://movie.douban.com/) - 提供影视推荐数据
- [CMLiussss](https://github.com/cmliu) - 感谢 CMLiussss 的 douban 代理
- [Next.js](https://nextjs.org/) - React 服务端渲染框架
- [Tailwind CSS](https://tailwindcss.com/) - 现代化 CSS 框架

---

<div align="center">
  <p>Made with ❤️ by Xiaoguang </p>
</div>
