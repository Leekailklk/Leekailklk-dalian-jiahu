# 大连麻将 · 夹胡练习

一个按大连本地玩法实现的单机麻将练习游戏。**只能夹胡（只胡一张）**：赢牌必须由坎张或边张补成顺子，两面张不算胡。提供网页版（PWA）与安卓 APK，分**无声版**与**有声版**两条独立产品线，可同时安装、互不覆盖。

> 作者：李开　抖音：Xiaokai27629　·　使用 WorkBuddy 生成

---

## 目录

- [玩法与规则](#玩法与规则)
- [两个版本](#两个版本)
- [在线体验与下载](#在线体验与下载)
- [本地运行](#本地运行)
- [安卓打包](#安卓打包)
- [仓库结构](#仓库结构)
- [版本迭代](#版本迭代)
- [统计与隐私说明](#统计与隐私说明)
- [版权与许可](#版权与许可)

---

## 玩法与规则

本游戏按大连本地确认的口径实现，核心是**只能夹胡（只胡一张）**。

### 胡牌门槛（必须同时满足）

| 条件 | 说明 |
| --- | --- |
| 已开门 | 吃过、碰过或杠过，禁止门清胡 |
| 三色全 | 条、饼、万三门都有 |
| 有幺九 | 含 1 或 9；有风牌字牌可免 |
| 至少一刻子 | 中、发、白做将可免 |
| 至少一顺子 | — |
| 2、8 不能做将 | 2万/2条/2饼、8万/8条/8饼不能当将牌，也不能靠它们听牌胡牌；风牌字牌不受限 |
| 不能手把一 | 最多 3 组吃碰杠，不能四副全亮，也不允许手里只剩一张牌 |

### 只夹胡

- **合法**：坎张（如 5、7 夹 6）、边张（1、2 胡 3 或 8、9 胡 7）。
- **非法**：两面张（如 5、6 听 4 或 7；2、3 听 1 或 4）、单钓、手把一、纯碰碰胡。

### 三种杠

- **暗杠**：自己摸牌后手里凑齐 4 张相同，点「暗杠」。
- **补杠**：已碰出刻子后又摸到第 4 张相同，点「补杠」升级。
- **明杠**：对手打出一张、自己手里有 3 张相同，点「杠」直接杠。
- 杠后从牌墙补一张再出牌；中、发、白不能杠。
- 上家打出的牌若既能吃又能碰（或杠），会同时列出多种选择由你挑选。

### 宝牌

- 第一个报夹听的人掷骰定宝，自己报听后不能再换听。
- 宝牌正好是听的牌 → 冲宝胡牌，+2 番。
- 报听后摸到宝牌 → 摸宝胡牌，+1 番（部分玩法记 +2）。
- 宝牌共 4 张：打出或被吃碰杠公开满 3 张，加上定宝翻出的 1 张，四张全部现面时由听牌者重新摸宝；新宝若正好是听牌则直接冲宝。

### 杠分与计分

- 明杠、补杠：三家各付 1 倍底分；暗杠：三家各付 2 倍底分。杠分不即时结算，只有胡牌者通收；荒庄流局时杠分不计。
- 底番 1 番，夹胡 +1，冲宝 +2，自摸 +1。得分 = 2^(番数−1) × 底分。点炮只有放炮家赔，自摸三家都赔。牌墙剩 7 墩荒庄，庄家连庄。

完整的规则说明也内置在游戏「关于 → 规则」中，另有可打印的 Word 速查手册：[docs/manual/大连麻将夹胡打法速查手册.docx](docs/manual/大连麻将夹胡打法速查手册.docx)。

---

## 两个版本

| | 无声版 `silent/` | 有声版 `sound/` |
| --- | --- | --- |
| 报牌语音 | 无 | 本地内置 39 个 MP3，打牌报牌名、吃/碰/听/胡 |
| 背景音乐 | 无 | 4 首本地游戏音乐，每次打开随机播放一首 |
| 发音风格 | — | 晓伊 zh-CN-XiaoyiNeural、风格 C、1.8 倍速；一条=幺机、中=红中、发=发财、白=白脸、风牌=东风/南风/西风/北风，「听」读第四声 |
| 游戏逻辑 | 完全相同 | 完全相同 |
| 安卓包名 | `com.dalian.jiahu.practice` | `com.dalian.jiahu.sound` |

两版共用同一套核心逻辑（`logic.js`），有声版额外增加 `sound.js`（音频串行队列）与 `bgm.js`（背景音乐管理）。音频全部本地离线内置，不依赖网络语音服务。

---

## 在线体验与下载

固定线上入口（长期维护同一链接）：

| 版本 | 入口 | 链接 |
| --- | --- | --- |
| ① 无声版 | 网页版 | https://dalian-jiahu.app.workbuddy.host/?sharecode=GTQUK4EJ6D |
| ② 无声版 | 安卓 APK | https://dalian-jiahu.app.workbuddy.host/apk/dalian-jiahu.apk?sharecode=GTQUK4EJ6D |
| ③ 有声版 | 网页版 | https://dalian-jiahu-sound.app.workbuddy.host/?sharecode=3PZLVTLDPE |
| ④ 有声版 | 安卓 APK | https://dalian-jiahu-sound.app.workbuddy.host/apk/dalian-jiahu-sound.apk?sharecode=3PZLVTLDPE |

仓库内也附带了 APK 安装包：

- [无声版 APK](silent/dalian-jiahu-silent.apk)
- [有声版 APK](sound/dalian-jiahu-sound.apk)

### 安装方法

- **iPhone / iPad**：用 Safari 打开网页版 → 分享 → 添加到主屏幕，即可全屏使用。
- **安卓手机 / 平板**：直接下载 APK 安装；若提示「未知来源」，到 设置 → 安全/隐私 → 安装未知应用 给浏览器开启后返回安装。
- 两个版本包名不同，可以同时安装，互不覆盖。

### 界面截图

![有声版横屏对局](docs/screenshots/01-有声版-横屏对局.png)

<details>
<summary>查看更多截图</summary>

| 背景音乐列表 | 规则页面 | 关于与版本入口 |
| --- | --- | --- |
| ![背景音乐](docs/screenshots/02-背景音乐列表.png) | ![规则](docs/screenshots/03-规则页面.png) | ![关于](docs/screenshots/04-关于与版本入口.png) |

| 设置菜单 | 竖屏布局 | 无声版竖屏对局 |
| --- | --- | --- |
| ![设置](docs/screenshots/05-设置菜单.png) | ![竖屏](docs/screenshots/06-竖屏布局.png) | ![无声版](docs/screenshots/07-无声版-竖屏对局.png) |

</details>

---

## 本地运行

两种方式：

1. **直接打开**：双击 `silent/index.html` 或 `sound/index.html` 在浏览器打开即可玩（无需联网，音频与图标全部本地内置）。
2. **本地服务器**（推荐，PWA 体验更完整）：

```bash
# 在版本目录下启动任意静态服务器，例如
cd sound
python -m http.server 8080
# 然后浏览器访问 http://localhost:8080
```

> 说明：访问统计与登录验证仅在固定的 https 线上域名启用，本地打开时会自动跳过，不影响游戏。

---

## 安卓打包

项目使用 Capacitor 6 封装为安卓应用，需 JDK 17 + Android SDK 34 + Gradle 8.2.1。核心步骤：

```bash
npm install
npx cap sync android
cd android
./gradlew assembleDebug
```

生成的 APK 位于 `android/app/build/outputs/apk/debug/`。仓库已附带构建好的 APK，一般无需自行打包。

---

## 仓库结构

```
dalian-jiahu/
├── README.md                    本文件
├── CHANGELOG.md                 完整版本迭代历史
├── LICENSE                      MIT 许可
├── .gitignore                   Git 忽略规则
├── docs/
│   ├── manual/                  可打印 Word 速查手册
│   └── screenshots/             界面截图
├── silent/                      无声版（PWA 源码 + APK）
│   ├── index.html app.js logic.js stats.js sw.js manifest.json icon.svg
│   └── dalian-jiahu-silent.apk
└── sound/                       有声版（PWA 源码 + APK + 音频）
    ├── index.html app.js logic.js sound.js bgm.js stats.js sw.js manifest.json icon.svg
    ├── audio/                   39 个报牌 MP3 + manifest
    ├── bgm/                     4 首背景音乐 MP3
    └── dalian-jiahu-sound.apk
```

---

## 版本迭代

完整迭代历史见 [CHANGELOG.md](CHANGELOG.md)。版本节点概要：

- **v0.1.0**（2026-12-11）：规则整理与 Word 速查手册
- **v1.0.0**（2026-12-12）：网页版初版 PWA
- **v1.1.0**（2026-12-13）：真实麻将牌面、吃碰杠、APK、横竖屏适配
- **v1.2.0**（2026-12-14）：2/8 不做将、禁止手把一、界面精简
- **v2.0.0**（2026-12-14）：有声版首发（39 个离线报牌音频）
- **v2.1.0**（2026-12-14）：4 首背景音乐接入
- **v2.2.0**（2026-12-14）：设置菜单收纳、关于页四标签、更换游戏音乐
- **v2.3.0**（2026-12-14）：背景音乐每次打开随机播放

---

## 统计与隐私说明

网页版包含一个轻量访问统计模块（`stats.js`），**仅在固定 https 线上域名启用**，本地打开不会加载。它记录访问时间、次数、IP 与设备信息，明细查看需要账号密码登录，凭据通过云端校验、不明文存于页面。配置中使用的是 WorkBuddy 云服务的 **publishable key**（公开可发布密钥，非私密密钥）。

若你 fork 本仓库自行部署且不希望启用统计，可移除 `index.html` 中 `stats.js` 与 `workbuddy-analytics` 的脚本引用即可，不影响游戏功能。

---

## 版权与许可

- 项目代码：基于 [MIT License](LICENSE) 开源。
- 报牌语音：由 Edge TTS（晓伊 zh-CN-XiaoyiNeural）生成，仅用于本练习项目。
- 背景音乐：4 首免费可商用的现成游戏音乐（垂樱朦胧月夜 / 妖精音乐会 / 活力满满 / 暑假冒险），随应用离线内置。
- 麻将牌面 SVG：真实麻将图案，离线内联于 `app.js`。
- 本项目为单机练习用途，非商业产品。
