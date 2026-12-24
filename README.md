# 个人商学院 BizSchool

一个「个人商学院」式的商业模式学习网站：用主流商业知识框架搭骨架，用案例和实操模板练手，并把自己的 HTML 资料归档进来，从看懂生意到做出自己的生意。

**在线访问**：https://www.luliming.xyz/businessEducation

零依赖、零构建的纯前端静态站点（原生 HTML/CSS/JavaScript），可直接托管在任意静态服务器上。完整需求见 [商业模式学习网站需求文档.md](./商业模式学习网站需求文档.md)。

## 功能

| 模块 | 内容 |
| --- | --- |
| 框架体系 | 4 层 × 9 模块 × 24 框架 × 17 条关系的结构骨架；体系骨架图（SVG 关系连线 + 图例）、认知路径、关系清单、按层级/模块分组的框架列表、模块详情与框架详情 |
| 内容中心 | 6 篇内置文章、8 个案例拆解、用户上传内容；目录、阅读进度、框架关联、笔记、收藏、标签与框架筛选 |
| 内容上传 | `.html/.htm/.md/.markdown/.zip`；拖拽上传、元数据自动提取、框架绑定、预览、发布/草稿、审核状态机、版本回滚、审计日志 |
| 跟谁学 | 上传大咖头像、名字与 HTML 文档；同一位大咖可有多份文档，支持添加/编辑/删除，带 2 个只读内置示例 |
| 学习路径 | 2 条路径、节点进度、商业模式画布（保存/导出 Markdown）、单位经济计算器、通用模板成果 |
| 双主题 | 漫画清新风（默认）与赛博朋克，共用设计令牌，支持主题切换、动效偏好与 `prefers-reduced-motion` |
| 其他 | 全站搜索（别名映射）、本地档案、我的学习空间、数据导出/清空、后台审核队列与统计 |

## 本地运行

```bash
git clone https://github.com/lui2015/businessEducation.git
cd businessEducation
python3 -m http.server 8931
```

打开 `http://localhost:8931`。也可以用任意静态服务器托管整个目录。

> 请通过 HTTP 访问，不要直接双击 `index.html`：`file://` 下部分浏览器会限制 `localStorage` 与 iframe `srcdoc`。

首次使用建议：顶栏「登录 / 设置」创建一个本地学习档案（昵称），之后即可上传内容、保存进度与实操成果。

## 项目结构

```
index.html                 单页应用外壳、首屏主题注入（防闪烁）
assets/styles.css          双主题设计令牌、组件与响应式样式
assets/data.js             体系骨架（layers / modules / relations / cognitivePath）+ 框架 / 案例 / 文章 / 路径 / 内置示例
assets/store.js            localStorage 持久化：内容、导师、版本、进度、成果、笔记、审计日志
assets/sanitize.js         上传解析、HTML 白名单净化、iframe 沙箱文档、zip 读取与资源内嵌、头像校验
assets/app.js              hash 路由、全部视图与交互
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

模块间共 17 条关系，分三类：`flow` 主线流向（实线，7 条）、`support` 支撑输入（虚线，7 条）、`feedback` 反馈回流（回环虚线，3 条）。骨架图用 SVG 按模块卡片实际坐标绘制曲线，悬停连线可看逻辑说明；`#/frameworks` 提供四个视图：体系骨架、认知路径（9 步「输入 → 问题 → 产出 → 衔接」）、关系清单（含各模块上下游）、框架列表（按层级/模块分组），以及 `#/frameworks/module/:id` 模块详情。框架少于 3 个的模块标注「骨架已定 · 内容待补充」，保留结构位置供后续扩展。

## 实现要点

**HTML 安全管线**：预览与正式发布共用 `Sanitize.cleanHtml()` → `Sanitize.srcdoc()`，以 `iframe sandbox="allow-same-origin"` + `srcdoc`（不含 `allow-scripts`）渲染，并附带 `CSP: script-src 'none'`。

- 标签/属性白名单；移除 `script/iframe/form/meta/link`、所有 `on*` 属性、`javascript:` 协议与危险 CSS。
- CSS 选择器统一加 `.biz-user-content` 作用域前缀，拦截 `position:fixed`、`@import`、外链 `url()`。
- 外部图片降级为占位图；zip 内本地图片转 data URL、本地 CSS 内联后再过滤。
- zip 防护：条目数与解压体积上限、路径规范化（忽略 `../`、盘符）、符号链接跳过、`deflate-raw` 解压（需较新 Chrome/Safari）。
- 头像仅接受 PNG/JPEG/GIF/WebP（≤ 2 MB），并校验文件头。

**数据**：全部状态存于浏览器 `localStorage`（键 `bizschool.v1`），包含主题、内容、版本、路径进度、实操成果、笔记与审计日志；设置页可导出 JSON 备份或清空数据。不同主题只影响表现层，不改变信息架构与数据。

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

站点使用 hash 路由（`#/frameworks`、`#/mentors` 等），无需 SPA fallback 或后端服务，也不需要额外开放端口。

## 实现边界

这是纯前端原型，按需求文档推荐默认值做了取舍：

| 决策 | 采用 |
| --- | --- |
| 界面风格 | 两套可切换，默认漫画清新风 |
| 上传可见性 | 默认仅自己可见，公开需后台审核 |
| HTML 脚本 | 不允许 |
| 账号 | 本地演示档案（昵称），**无服务端鉴权与密码**；正式环境须按 PRD §10 实现服务端权限校验 |
| 付费 / 社区 | 不涉及 |

其余边界：PDF / URL 快照（P1/P2）未实现；无跨设备同步，可通过导出 JSON 备份迁移；内容存 `localStorage`，单篇建议 ≤ 1 MB；骨架连线为按卡片坐标生成的贝塞尔曲线（非力导向布局），反馈关系走底部回环；无 SSR/SEO、i18n 多语言与自动化测试脚本。

## 快速验证

1. `#/frameworks` 查看体系骨架（悬停连线看关系说明），依次切换「认知路径」「关系清单」「框架列表」与层级筛选；点击模块进 `#/frameworks/module/:id` 看上下游。
2. 顶栏圆形按钮切换两套主题；`#/settings` 可关闭动效、导出/清空数据。
3. `#/tools/unit` 把流失率改成 `0` 或负数会显示行内校验；`#/tools/canvas` 保存后到「我的 → 实操成果」查看。
4. `#/upload` 上传含 `<script>`、`onerror`、`javascript:` 链接、`position:fixed` 的 HTML，查看清洗提示与预览（脚本不执行、布局不被覆盖）。
5. 上传 zip（含 `index.html`、`assets/*.css`、`assets/*.png`）验证资源内嵌与 `../` 路径被忽略。
6. 上传时选择「公开」后到 `#/admin` 审核通过，内容才出现在内容中心。
7. `#/mentors/new` 上传头像 + 名字 + HTML 文档，保存后在详情页阅读；可继续添加文档或编辑资料，内置示例只读。
