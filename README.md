# 个人商学院 BizSchool

一个「个人商学院」式的商业模式学习网站：用主流商业知识框架搭骨架，用案例和实操模板练手，并把自己的 HTML 资料归档进来，从看懂生意到做出自己的生意。

**在线访问**：https://www.luliming.xyz/businessEducation

前端是零依赖、零构建的静态 SPA（原生 HTML/CSS/JavaScript），可直接托管在任意静态服务器上；管理员登录与文件上传另配一个 Node 零依赖后端，把原件写入腾讯云 COS。完整需求见 [商业模式学习网站需求文档.md](./商业模式学习网站需求文档.md)。

## 功能

| 模块 | 内容 |
| --- | --- |
| 框架体系 | 4 层 × 9 模块 × 24 框架 × 17 条关系的结构骨架；体系骨架图（SVG 关系连线 + 图例）、认知路径、关系清单、按层级/模块分组的框架列表、模块详情与框架详情 |
| 内容中心 | 6 篇内置文章、8 个案例拆解、管理员上传内容；默认 3 列九宫格（可切列表）、一行筛选（类型 / 展示方式 / 框架 + 计数）、目录、阅读进度、框架关联、笔记与收藏；仅管理员可上传 |
| 内容上传 | `.html/.htm/.md/.markdown/.zip`；拖拽上传、元数据自动提取、框架绑定、预览、发布/草稿、审核状态机、版本回滚、审计日志 |
| 跟谁学 | 上传大咖头像、名字与 HTML 文档；同一位大咖可有多份文档，支持添加/编辑/删除，带 2 个只读内置示例 |
| 实操工具 | 按「4 层 → 9 环节 → 24 工具」归类：体系地图、使用顺序（9 步）、工具清单三视图 + 层级/类型筛选；1 份结构化画布、1 个计算器、22 份填写工作表，成果可保存与导出 Markdown |
| 学习路径 | 初级 / 中级 / 高级 3 阶段 · 3 条路径 · 41 节点 · 12 项关键学习任务；每阶段含目标、适合谁、前置要求、学完产出与晋级标准，并明确对应体系层级与模块；节点进度与实操成果可保存 |
| 双主题 | 漫画清新风（默认）与赛博朋克，共用设计令牌，支持主题切换、动效偏好与 `prefers-reduced-motion` |
| 管理员与云端 | 真实管理员账号登录（服务端 HMAC 签名会话 + HttpOnly Secure Cookie）、登录限流；HTML/图片等原件上传到 COS `lyman-1258661753`，后台可查看与删除云端文件 |
| 其他 | 全站搜索（别名映射）、我的学习空间、数据导出/清空、后台审核队列与统计 |

## 本地运行

```bash
git clone https://github.com/lui2015/businessEducation.git
cd businessEducation
python3 -m http.server 8931
```

打开 `http://localhost:8931`。也可以用任意静态服务器托管整个目录。

> 请通过 HTTP 访问，不要直接双击 `index.html`：`file://` 下部分浏览器会限制 `localStorage` 与 iframe `srcdoc`。

只启动静态服务器时，前端探测不到 `/api/healthz`，自动降级为**离线原型模式**：设置页创建本地昵称档案，功能与旧版一致。要启用管理员登录与 COS 上传，需要按下方「部署」启动 `server/server.js`。

## 项目结构

```
index.html                 单页应用外壳、首屏主题注入（防闪烁）
assets/styles.css          双主题设计令牌、组件与响应式样式
assets/data.js             体系骨架（layers / modules / relations / cognitivePath + toolTypes / toolStages / pathStages）+ 框架 / 案例 / 文章 / 三阶段路径 / 内置示例
assets/store.js            localStorage 持久化：内容、导师、版本、进度、成果、笔记、审计日志
assets/sanitize.js         上传解析、HTML 白名单净化、iframe 沙箱文档、zip 读取与资源内嵌、头像校验
assets/api.js              云端 API 客户端：会话探测、登录/登出、base64 上传、COS 记录列表与删除
assets/app.js              hash 路由、全部视图与交互
server/server.js           管理员登录 + COS 上传后端（Node 内置模块，零依赖）
server/.env.example        后端部署配置示例
商业模式学习网站需求文档.md   PRD / 需求规格说明
```

## 体系骨架（结构先行）

框架库以「层级 → 模块 → 框架」三级组织，先定骨架与关系，再按模块逐步补充内容：

| 层级 | 回答什么 | 模块（框架数） | 产出 |
| --- | --- | --- | --- |
| L1 环境与产业结构 | 机会在哪？行业结构允许谁赚钱？ | 宏观与行业结构(3)、竞争位置与壁垒(2) | 机会与约束清单、价值分布 |
| L2 价值与模式设计 | 为谁创造什么价值？钱从哪来？ | 客户与需求(3)、商业模式与收入(4)、平台与生态结构(1) | 价值主张、商业模式与定价假设 |
| L3 验证与单位经济 | 需求真不真？账算不算得过来？ | 需求验证(3)、单位经济与财务(2) | 实验结果、LTV/CAC 与盈亏平衡 |
| L4 增长与持续经营 | 怎么放大？怎么跑得久？ | 增长机制与度量(4)、经营与效率(2) | 增长机制、指标树与经营护栏 |

模块间共 17 条关系，分三类：`flow` 主线流向（实线，7 条）、`support` 支撑输入（虚线，7 条）、`feedback` 反馈回流（回环虚线，3 条）。骨架图用 SVG 按模块卡片实际坐标绘制曲线，悬停连线可看逻辑说明；`#/frameworks` 提供四个视图：体系骨架、认知路径（9 步「输入 → 问题 → 产出 → 衔接」）、关系清单（含各模块上下游）、框架列表（按层级/模块分组），以及 `#/frameworks/module/:id` 模块详情。四个视图与层级筛选合并为一行「视图 › 该视图内 · 层级」，右侧显示当前组合的范围；层级只作用于体系骨架与框架列表，认知路径与关系清单看完整链路时会提示不按层级收窄，并自动清除无效的 `layer` 参数。框架少于 3 个的模块标注「骨架已定 · 内容待补充」，保留结构位置供后续扩展。

## 实操工具的分类方式

工具不单独维护一份目录，而是由每个框架的 `template` 派生（`canvas` / `unit` / `generic`），再通过 `moduleOf()` 挂到它所属的模块，因此工具与知识体系始终同源：

| 视图 | 看什么 |
| --- | --- |
| 体系地图 | 4 条层级泳道 → 每层标注工具焦点与验收产出 → 9 个环节卡（问题、输入、产出）→ 环节内的工具卡（类型、用途、成果状态） |
| 使用顺序 | 沿认知路径 9 步，每步列出「输入 → 该用哪些工具 → 产出 → 与下一步的衔接」 |
| 工具清单 | 24 个工具的扁平表格，可按层级/类型筛选 |

三类工具：结构化画布（商业模式画布，L2 商业模式与收入）、计算器（单位经济计算器，L3 单位经济与财务）、填写工作表（其余 22 个框架模板，`#/tools/t/:frameworkId` 工作台）。工作表显示所在环节、为什么用它、使用步骤、常见误区、同环节其他工具与下一步推荐，填写结果和画布/计算器一样存到「我的 → 实操成果」。

## 学习路径三阶段

`#/paths` 按「看懂生意 → 做出一门小生意 → 放大与持续经营」组织，阶段与四层九模块体系同源，逐级递进：

| 阶段 | 对应层级与模块 | 关键学习任务 | 学完产出 |
| --- | --- | --- | --- |
| 初级 · 看懂生意（12 节点 / 120 min） | L1 环境与产业结构、L2 价值与模式设计 | 读懂行业结构、拆一家公司的商业模式、看懂收入与真实案例、第一次算账 | 画布 + 收入模式对照笔记 + 一次 LTV/CAC 试算 |
| 中级 · 做出一门小生意（14 节点 / 180 min） | L2 价值与模式设计、L3 验证与单位经济 | 锁定人群与真实任务、写出可收钱的方案、设计最便宜的实验、算账并做决策 | 精益画布 + 带阈值的实验设计 + 单位经济测算 |
| 高级 · 放大与持续经营（15 节点 / 210 min） | L4 增长与持续经营，并回流 L3 / L2 | 建立指标树、设计增长机制、建立经营护栏、让数据回流 | 指标树 + 飞轮与护城河诊断 + 季度目标与成本护栏 |

每个阶段列出 4 项关键学习任务（含具体做法与产出）、学完能做到的目标、晋级标准、适合谁与前置要求，以及「衔接下一阶段」说明；页面可直达对应层级骨架、模块详情、框架详情与实操工具。节点类型包括框架、文章、案例、计算器与工作表；勾选节点即记录进度。

## 实现要点

**HTML 安全管线**：预览与正式发布共用 `Sanitize.cleanHtml()` → `Sanitize.srcdoc()`，以 `iframe sandbox="allow-same-origin"` + `srcdoc`（不含 `allow-scripts`）渲染，并附带 `CSP: script-src 'none'`。

- 标签/属性白名单；移除 `script/iframe/form/meta/link`、所有 `on*` 属性、`javascript:` 协议与危险 CSS。
- CSS 选择器统一加 `.biz-user-content` 作用域前缀，拦截 `position:fixed`、`@import`、外链 `url()`。
- 外部图片降级为占位图；zip 内本地图片转 data URL、本地 CSS 内联后再过滤。
- zip 防护：条目数与解压体积上限、路径规范化（忽略 `../`、盘符）、符号链接跳过、`deflate-raw` 解压（需较新 Chrome/Safari）。
- 头像仅接受 PNG/JPEG/GIF/WebP（≤ 2 MB），并校验文件头。

**数据**：净化后的正文、元数据、版本、路径进度、实操成果、笔记与审计日志存于浏览器 `localStorage`（键 `bizschool.v1`）；**上传原件（HTML / Markdown / 图片）写入 COS**，本地只保留 COS 记录 `cos` 与用于沙箱渲染的净化正文。设置页可导出 JSON 备份或清空数据。不同主题只影响表现层，不改变信息架构与数据。

**管理员会话**：`POST /api/login` 校验账号密码后签发 HMAC-SHA256 签名令牌，写入 `HttpOnly; Secure; SameSite=Lax; Path=/businessEducation` Cookie（8 小时有效），登录失败按 IP 限流（5 分钟 8 次）。`/api/upload`、`/api/uploads`、`/api/uploads/:id` 在服务端强制校验会话，并校验 Origin 同源，前端登录态不能绕过。

## 部署

线上部署为 nginx 静态直出，站点文件位于服务器 `/opt/businessEducation/`（`index.html` + `assets/`），在 `www.luliming.xyz` 的 443 server 块中增加：

```nginx
location = /businessEducation { return 301 /businessEducation/; }
location /businessEducation/ {
    alias /opt/businessEducation/;
    index index.html;
    add_header Cache-Control "no-cache, must-revalidate" always;
    add_header X-Content-Type-Options "nosniff" always;
}
```

站点使用 hash 路由（`#/frameworks`、`#/mentors` 等），不需要 SPA fallback。

### 管理端 API 与 COS 上传

`server/server.js` 监听 `127.0.0.1:3312`，仅通过 nginx 反代暴露，无需开放公网端口。部署配置参考 `server/.env.example`，真实 `.env`（权限 600）放在 `/opt/businessEducation-api/`：

```ini
PORT=3312
ADMIN_USER=luli
ADMIN_PASSWORD=<管理员密码>
SESSION_SECRET=<openssl rand -hex 32>
SESSION_TTL_SECONDS=28800
DATA_DIR=/opt/businessEducation-api/data
COS_ENV_FILE=/opt/experience/backend/.env
COS_PYTHON=/opt/experience/backend/.venv/bin/python
COS_UPLOAD_HELPER=/root/HealthManagement/scripts/cos_upload.py
COS_BUCKET=lyman-1258661753
COS_REGION=ap-guangzhou
COS_PREFIX=businessEducation/uploads
```

`COS_UPLOAD_HELPER` 是服务器上已有的通用 COS 脚本（读 stdin 上传、public-read、支持 `--delete`），凭据只从 `COS_ENV_FILE` 读取、不进入前端。用 systemd 以 `EnvironmentFile=/opt/businessEducation-api/.env` 启动 `node /opt/businessEducation-api/server.js`，并在 443 server 块的静态配置**之前**加入：

```nginx
location /businessEducation/api/ {
    proxy_pass http://127.0.0.1:3312/api/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    client_max_body_size 12m;
    proxy_read_timeout 120s;
    add_header Cache-Control "no-store" always;
}
```

接口：`GET /api/healthz`、`GET /api/session`、`POST /api/login`、`POST /api/logout`、`POST /api/upload`（JSON `{name, data}`，`data` 为 base64）、`GET /api/uploads?limit=`、`DELETE /api/uploads/:id`。上传限制单文件 6 MB、类型白名单 `.html/.htm/.md/.markdown/.txt/.json/.png/.jpg/.jpeg/.gif/.webp/.avif`；zip 不直接上传，改为上传净化后的 HTML 版本。COS 键按 `businessEducation/uploads/YYYYMM/<随机>-<文件名>` 生成，上传记录在服务端 `DATA_DIR/uploads.json`。

## 实现边界

这是学习用的轻量实现，按需求文档推荐默认值做了取舍：

| 决策 | 采用 |
| --- | --- |
| 界面风格 | 两套可切换，默认漫画清新风 |
| 上传可见性 | 默认仅自己可见，公开需后台审核 |
| HTML 脚本 | 不允许 |
| 账号 | 单管理员账号（默认 `luli`），服务端鉴权 + 签名 Cookie；无注册、无多角色，密码仅存服务端 `.env` |
| 上传存储 | 原件存 COS；净化正文与学习数据仍存 `localStorage`，无跨设备同步 |
| 付费 / 社区 | 不涉及 |

其余边界：PDF / URL 快照（P1/P2）未实现；可通过导出 JSON 备份迁移本地数据；单篇净化正文建议 ≤ 1 MB；骨架连线为按卡片坐标生成的贝塞尔曲线（非力导向布局），反馈关系走底部回环；无 SSR/SEO、i18n 多语言与自动化测试脚本。

## 快速验证

1. `#/frameworks` 查看体系骨架（悬停连线看关系说明），依次切换「认知路径」「关系清单」「框架列表」与层级筛选；点击模块进 `#/frameworks/module/:id` 看上下游。
2. 顶栏圆形按钮切换两套主题；`#/settings` 用管理员账号登录，顶栏会显示「luli · 管理员」，可关闭动效、导出/清空数据。
3. `#/admin` 的「云端文件」面板列出 COS 上的原件，可打开或删除；未登录时服务端接口返回 401。
4. `#/tools` 依次切换「体系地图」「使用顺序」「工具清单」，再用 L1–L4 与类型筛选；点开 `#/tools/t/pest` 填表保存，回到地图能看到「✓ 已有成果」。
5. `#/tools/unit` 把流失率改成 `0` 或负数会显示行内校验；`#/tools/canvas` 保存后到「我的 → 实操成果」查看。
6. `#/upload` 上传含 `<script>`、`onerror`、`javascript:` 链接、`position:fixed` 的 HTML，查看清洗提示与预览（脚本不执行、布局不被覆盖）；原件会存入 COS，出现「云端原件（COS）」入口。
7. 上传 zip（含 `index.html`、`assets/*.css`、`assets/*.png`）验证资源内嵌与 `../` 路径被忽略（zip 以净化后的 HTML 版本上传 COS）。
8. 上传时选择「公开」后到 `#/admin` 审核通过，内容才出现在内容中心。
9. `#/mentors/new` 上传头像 + 名字 + HTML 文档，头像与文档原件写入 COS，保存后在详情页阅读；可继续添加文档或编辑资料，内置示例只读。
10. `#/contents` 默认九宫格，一行内可切类型、展示方式与框架筛选；未登录时看不到「+ 上传内容」且 `#/upload` 显示登录引导，以 `luli` 登录后按钮出现、上传页可用。
11. `#/paths` 依次查看初级 / 中级 / 高级三阶段的关键学习任务、晋级标准与体系模块；进入任一路径勾选节点，返回列表可看到进度更新。
