<div align="center">

# 🍳 做菜啦

### 手头有啥，今天就吃啥 ✨

一个会「看你冰箱」的家常菜推荐小程序 —— 勾几样食材，立刻告诉你今天能做什么、还差哪几样。

[![Taro](https://img.shields.io/badge/Taro-4.1.9-07C160?style=flat-square)](https://taro.zone/)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.4-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Sass](https://img.shields.io/badge/Sass-1.75-CC6699?style=flat-square&logo=sass&logoColor=white)](https://sass-lang.com/)
[![WeChat](https://img.shields.io/badge/WeChat-小程序-07C160?style=flat-square&logo=wechat&logoColor=white)](#)
[![Cloud](https://img.shields.io/badge/云开发-已接入-4B8BF5?style=flat-square)](#-云开发配置)

</div>

---

## 🥕 这是个什么项目

冰箱里躺着半颗土豆、两个番茄、一盒鸡蛋，却不知道能做什么？

**做菜啦** 把这件事变成三步：选食材 → 看能做什么 → 开火做饭。
它不只是"搜索菜谱"，而是先算清楚 **你手上有什么、还缺什么**，再按"能直接做"的程度给你排好队。

> 🌟 核心指标：让「选食材 → 看到推荐 → 做饭 → 回来晒作品」这条链路真正跑通。

---

## 🍱 功能一览

### 🧊 食材与冰箱

| 功能 | 说明 |
| --- | --- |
| 🛒 选食材 | 8 大类 127 种食材，支持正名/别名搜索，勾选即算 |
| 🧊 我的冰箱 | 独立的库存页，长期维护家里有什么；未登录不展示，避免串号 |
| 🍽 今天想吃什么 | 临时备菜区，冷启动自动清空，冰箱库存不受影响 |
| 🔍 菜名搜索 | 按菜名、口味、菜系模糊匹配，也能从首页直达 |

### 🍲 推荐与菜谱

| 功能 | 说明 |
| --- | --- |
| 🎯 能做什么 | 按主料覆盖率、缺失数、耗时排序，明确标注「可以直接做 / 差 1-2 样 / 差 3 样以上」 |
| 🧾 菜谱详情 | 全出血头图 + 视差、食材分组（已有 / 需买 / 常备 / 可选）、编号步骤时间轴 |
| 🎨 口味档案 | 辣度、忌口、烹饪水平、饮食目标；命中忌口只降权并打角标，绝不偷偷隐藏 |
| 🎲 发现模式 | 没选食材也能逛：按菜系 × 难度均衡轮换，「换一批」永远有新菜 |
| 🔥 做饭模式 | 一屏一步、环形倒计时、最后 10 秒变红震动、屏幕常亮、退出可续做 |
| 🛍 购物清单 | 按超市动线分区，合并多道菜的同类食材，一键复制发给家人 |

### 👤 账号与个性

| 功能 | 说明 |
| --- | --- |
| 🔐 微信登录 | 云函数直接拿 OPENID，前端碰不到密钥；头像昵称可编辑 |
| ☁️ 云同步 | 收藏 / 冰箱 / 清单 / 口味四域同步，按域「最近修改者获胜」，升级期自动回退并集 |
| 🖼 我的作品 | 发布做菜照片（1-9 张）+ 文字 + 关联菜谱，先做私有作品集，为社区预留 |
| 🎨 外观主题 | 10 套预设 + 自定义色相、圆角档位、背景染色，改完整 app 立刻换装 |
| 🌙 暗色模式 | 令牌级亮暗双套，骨架屏、分隔线、徽标全部适配 |

---

## 🧭 使用流程

```
① 勾食材 🥔🍅🥚
        ↓
② 看推荐 🍲  「番茄炒蛋 · 可以直接做」
        ↓
③ 补缺口 🛒  「还差：小葱」→ 一键进清单
        ↓
④ 开火 🔥  倒计时 + 常亮 + 震动提醒
        ↓
⑤ 晒作品 📸  拍照记录，进我的作品集
```

---

## 🛠 技术栈

| 层 | 选型 |
| --- | --- |
| 框架 | Taro 4.1.9 + React 18 + TypeScript 5.4 |
| 样式 | Sass（设计令牌 + CSS 变量派生） |
| 端 | 微信小程序（主）/ H5（保留可运行） |
| 后端 | 微信云开发（云函数 + 云数据库 + 云存储） |
| 质量 | ESLint + Stylelint + Vitest + 自研数据校验/对比度校验 |

---

## 🚀 快速开始

### 0. 环境要求 🍀

- Node.js **18+**
- npm **9+**
- 微信开发者工具（稳定版即可）

### 1. 安装依赖 📦

```bash
git clone https://gitee.com/cyrus2002/food_recommend-miniapp.git
cd food_recommend-miniapp
npm install
```

### 2. 本地开发 🔧

```bash
# 微信小程序（监听构建）
npm run dev:weapp

# H5 预览
npm run dev:h5
```

### 3. 打开小程序 🐣

1. 微信开发者工具 → 导入项目
2. 目录选 **项目根目录**（`food-recommend-miniapp`，不是 `dist`）
3. AppID 填你自己的，或先用测试号体验本地功能
4. 点「编译」，产物在 `dist/weapp/`

### 4. 常用命令 🧰

| 命令 | 作用 |
| --- | --- |
| `npm run build:weapp` | 构建微信小程序 |
| `npm run build:h5` | 构建 H5 |
| `npm run typecheck` | TypeScript 类型检查 |
| `npm run lint` / `lint:style` | 代码 / 样式规范 |
| `npm run test` | 运行单元测试 |
| `npm run validate:data` | 校验 174 道菜谱数据 |
| `npm run check:contrast` | WCAG 对比度校验 |
| `npm run verify` | 一条命令跑完全部检查 + 构建 |

---

## ☁️ 云开发配置

登录与云同步依赖微信云开发，**不配置也能正常使用本地功能**（会有明确提示，不会白屏）。

### 1. 创建环境 🌥

微信开发者工具 → 顶部「云开发」→ 开通并创建环境，复制环境 ID。

### 2. 填入环境 ID 🔑

编辑 `.env.development` 与 `.env.production`：

```dotenv
TARO_APP_CLOUD_ENV="你的云环境ID"
```

> 构建时该变量会注入代码，无需手动改源码。

### 3. 建集合 🗂

云开发控制台 → 数据库 → 新建集合：

| 集合 | 权限建议 | 用途 |
| --- | --- | --- |
| `users` | 仅创建者可读写 | 用户档案 + 数据快照 + 埋点 |
| `posts` | 仅创建者可读写（M1 私有作品） | 作品集 |

### 4. 部署云函数 🚀

在资源管理器里右键 `cloudfunctions` 根目录，先**选择云环境**，然后分别右键：

- `login` →「上传并部署：云端安装依赖（不上传 node_modules）」
- `syncData` → 同上
- `community` → 同上

### 5. 云存储目录 🖼

作品图片会上传到 `posts/{openid}/` 目录，请在云存储中确保该目录可读。
菜品专属配图使用 `dish-images/` 目录（由脚本上传）。

---

## 🎨 设计系统

整个 UI 按 Apple HIG + iOS Liquid Glass 的思路重做过一遍：

- **令牌驱动**：颜色不是写死 hex，而是由 `--accent-h/s/l` 三个原语经 `hsl()` 派生，改一个数值就能换掉全站强调色
- **可换主题**：10 套预设 + 自定义色相，圆角由 `--radius-scale` 缩放，背景由 `--tint-s` 染色
- **玻璃与降级**：悬浮控件用半透明 + `backdrop-filter`，但每处都带足够不透明的底色，低端机不糊
- **动效纪律**：只动 `transform` / `opacity`，统一缓动曲线，按压必有反馈
- **可访问性**：19 组色对全部通过 WCAG AA，触控目标 ≥ 88rpx

```scss
// 一个颜色，派生出整族
--c-accent:        hsl(var(--accent-h), var(--accent-s), var(--accent-l));
--c-accent-solid:  hsl(var(--accent-h), calc(var(--accent-s) * 0.76), calc(var(--accent-l) - 9%));
--c-accent-text:   hsl(var(--accent-h), calc(var(--accent-s) * 0.8), calc(var(--accent-l) - 19%));
```

---

## 🧠 推荐算法

不是"搜索"，是"核算"。核心在 `src/utils/recommend.ts`：

1. **归一**：正名/别名统一成规范 id，丢弃不存在的食材
2. **分组**：每道菜的食材分成「你已有 / 还需购买 / 家中常备 / 可选辅料」
3. **算覆盖**：主料匹配数 ÷ 主料总数
4. **排序**：口味适配 → 主料覆盖率 → 缺失数 → 耗时 → id（纯函数，同输入必同输出）

忌口命中不会隐藏菜谱，只降权并打上「含忌口」角标 —— **尊重用户，也不替用户做决定**。

---

## 🔄 云同步机制

```
本地写入 → 写域时间戳 → 发变更事件 → 3 秒去抖 → 静默同步
                                              ↓
                          拉云端 → 按域合并 → 需要则落盘 → 有差异再回推
```

- **按域 LWW**：收藏、冰箱、清单、口味各自独立裁决，谁新谁赢，删除也能同步
- **升级兜底**：任一方没时间戳（旧版本/首装）时退回并集，绝不丢数据
- **防回声**：应用云端数据期间抑制变更事件，避免「同步 → 触发 → 再同步」死循环
- **节流**：前台 60 秒窗口，连续操作最长等 15 秒强制同步一次

---

## 📁 目录结构

```
food-recommend-miniapp/
├── cloudfunctions/          ☁️ 云函数
│   ├── login/               登录：OPENID 换档案、更新头像昵称
│   ├── syncData/            同步：快照推拉 + 埋点上报
│   └── community/           作品：发布/列表/删除（含纯校验 logic.js）
├── config/                  ⚙️ Taro 构建配置与自定义插件
├── scripts/                 🛠 数据校验、对比度校验、图标与菜品图生成
├── src/
│   ├── components/          🧩 DishCard / EmptyState / LightToast
│   │                        CollapsingHeader / RollingNumber / SegmentedTabs
│   ├── custom-tab-bar/      🫧 悬浮玻璃 Dock
│   ├── data/                📚 菜谱 174 道 / 食材 127 种 / 类型 / 对应图
│   ├── pages/               📱 13 个页面（含冰箱 / 社区 / 做饭 / 清单…）
│   ├── styles/              🎨 tokens.scss / icons.scss
│   └── utils/               🧠 推荐、同步、登录、做饭、主题、埋点…
├── tests/                   🧪 22 个测试文件
├── project.config.json      📦 小程序项目配置（含云函数目录）
└── theme.json               🌗 原生导航亮暗配色
```

---

## 🧪 质量保障

- ✅ **22 个测试文件**：推荐算法、同步合并、存储迁移、做饭会话、社区校验…
- ✅ **数据门禁**：菜谱 id 唯一、食材引用合法、步骤时长与总时长口径一致
- ✅ **配色门禁**：19 组前景/背景对比度自动校验
- ✅ **构建门禁**：`npm run verify` 一次跑完 lint → 类型 → 数据 → 测试 → 构建

```bash
npm run verify   # 提交前跑这一条就够了 ✨
```

---

## ❓ 常见问题

<details>
<summary>🫥 点登录提示「当前环境暂不支持登录」</summary>

1. 在开发者工具里点一次「编译」
2. 确认 `.env.*` 里填了正确的 `TARO_APP_CLOUD_ENV`
3. 确认已在开发者工具中开通云开发
</details>

<details>
<summary>🧱 提示「云函数未部署」</summary>

先右键 `cloudfunctions` 根目录选择云环境，再右键每个函数上传并部署（选「云端安装依赖」）。
</details>

<details>
<summary>🖼 菜品图不显示 / 显示的是分类占位图</summary>

专属图存在云存储 `dish-images/`，没生成或没权限时会自动回退到 12 张分类图，功能不受影响。
</details>

<details>
<summary>🌐 H5 能用登录吗</summary>

不能。H5 没有微信身份与云开发能力，登录/同步入口会提示，其余本地功能均可正常使用。
</details>

<details>
<summary>📦 为什么 `dist/` 和 `node_modules/` 不在仓库里</summary>

都在 `.gitignore` 中。`dist` 是构建产物，`node_modules` 由 `npm install` 生成。
</details>

---

## 🗺 路线图

- [x] 🥕 选食材 + 智能推荐
- [x] 🔥 做饭模式（计时 / 常亮 / 会话恢复）
- [x] 🛍 购物清单（超市分区 / 一键复制）
- [x] 🎨 可换主题 + 暗色模式
- [x] 🔐 微信登录 + 云同步
- [x] 📸 私有作品集
- [ ] 🫂 公开社区（评论 / 点赞 / 关注，需企业主体资质）
- [ ] 🏅 做饭打卡与成就体系
- [ ] 📅 每周菜单计划

---

## 📄 许可

本项目仅用于学习与个人实践，菜谱内容仅供参考。
下厨请确保食材新鲜、彻底加热 🔥

<div align="center">

**如果这个项目帮你想出了一顿饭，点个 Star 吧 ⭐**

🍚 🥢 🍲 🥘 🍜 🍛

</div>
