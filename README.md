# 湖北鸿萌新材料科技有限公司 · 网站 + 管理后台

完整的「数据驱动」企业官网与管理后台。管理后台可可视化配置整站所有内容（站点设置、Banner、公司简介、产品中心、企业发展、新闻动态、联系我们、页脚、子页面），保存后即时反映到前台官网。

## 项目简介

本项目是 **湖北鸿萌新材料科技有限公司官网（hmnmt.com）的逐字 1:1 复刻**。

- **核心原则**：「复印机，不是编辑」——页面内容、布局、产品目录树的层级与条目均与原站**逐字一致**，不美化、不臆造。
- **数据规模**：156 款产品，与原站严格 1:1（零缺漏 / 零虚构 / 零命名残留 / 三存储一致）。
- **验收标准**：结构 / 视觉 / 容器三层对齐原站，并由独立零漂移校验脚本把关（数据库值 vs 原站权威包，一字不同即判 FAIL）。
- **当前状态**：✅ 1:1 复刻完成，基础版本 **v1.0**。

> 原站：https://hmnmt.com ｜ 复刻源码：本仓库 `main` 分支

## 技术架构

| 层       | 技术                                                                                    |
| -------- | --------------------------------------------------------------------------------------- |
| 后端     | Node.js 22 内置 `node:sqlite`（单文件数据库，零外部依赖）+ Express + Multer（图片上传） |
| 管理后台 | Vue 3 + Element Plus + Vite + Vue Router + Axios                                        |
| 官网前台 | Vue 3 + Element Plus + Vite + Vue Router（数据由后端 API 驱动）                         |
| 数据     | 单一 SQLite 库 `backend/site.db`，通过 `/api/site/full` 聚合输出整站配置                |

> 后端同时托管「管理后台(/admin)」与「官网(/)」的构建产物，部署只需启动一个 Node 进程。

## 目录结构

```
.
├── backend/            # 后端服务 + 数据库
│   ├── server.js       # Express 入口（API / 上传 / 静态托管）
│   ├── db.js           # SQLite Schema + 真实文案种子 + 通用 CRUD
│   ├── site.db         # 自动生成的数据库文件
│   └── uploads/        # 管理后台上传的图片
├── admin/              # 管理后台前端（Vue3 + Element Plus）
├── frontend/           # 官网前台（Vue3 + Element Plus，数据驱动）
├── site/               # 原始静态复刻首页（参考用，已被 frontend/ 取代）
└── start.sh            # 一键启动脚本（生产模式）
```

## 快速开始

### 方式一：生产模式（推荐部署）

```bash
# 1. 安装并构建前端（首次或改代码后）
cd admin    && npm install && npm run build
cd ../frontend && npm install && npm run build
cd ..

# 2. 安装并启动后端（会自动托管两个前端）
cd backend && npm install
node --experimental-sqlite server.js
# 或直接使用 ./start.sh
```

访问：

- 官网首页 http://localhost:3001/
- 管理后台 http://localhost:3001/admin （默认账号 `admin` / 密码 `admin123456`）

### 方式二：开发模式（热更新）

```bash
# 终端 1：后端
cd backend && npm install
node --experimental-sqlite server.js

# 终端 2：管理后台（默认 http://localhost:5173）
cd admin && npm install && npm run dev

# 终端 3：官网前台（默认 http://localhost:5174）
cd frontend && npm install && npm run dev
```

> 开发模式下前端通过 Vite 代理 `/api` 请求到后端 3001，无需跨域配置。

## 管理后台使用

登录后左侧菜单包含：

- **站点设置**：站点名/Logo/备案号/版权/SEO/电话/邮箱/地址/社交链接
- **Banner 管理**：首页轮播图（标题/副标题/图片/链接/排序）
- **公司简介**：首页标语、简介、优势卡片
- **产品中心**：分类、名称、标签、图片、描述（支持上传）
- **企业发展**：里程碑时间轴
- **愿景使命**：企业愿景 / 使命 / 核心定位
- **新闻动态**：标题、日期、分类、封面、正文
- **联系我们**：地址、电话、邮箱、微信、地图嵌入
- **页脚链接**：分组链接管理
- **子页面**：关于我们 / 产品中心 / 申请样品 / 联系我们

所有修改通过 REST API 写入 SQLite，官网前台实时读取展示。

## 认证与权限

后台采用**真实账号体系**（非占位密码）：

- 密码以 `scrypt` + 随机盐哈希存储（无外部依赖），登录签发 **JWT**（HMAC-SHA256，有效期 24h）。
- 所有**写接口**（PUT/POST/DELETE）与图片上传均需 `Authorization: Bearer <token>`，未携带或过期返回 `401`。
- 公开**读接口**（含 `/api/site/full`、`/api/*` 的 GET）无需鉴权，以供官网前台渲染。
- 后台右上角支持「修改密码」；首次使用请尽快修改默认密码。

可通过环境变量覆盖默认账号与密钥（启动时生效）：

| 变量                 | 说明                                      | 默认值                         |
| -------------------- | ----------------------------------------- | ------------------------------ |
| `ADMIN_USERNAME`     | 默认管理员用户名                          | `admin`                        |
| `ADMIN_PASSWORD`     | 默认管理员密码（仅当 users 表为空时写入） | `admin123456`                  |
| `ADMIN_DISPLAY_NAME` | 默认显示名                                | `管理员`                       |
| `JWT_SECRET`         | JWT 签名密钥（**生产务必修改**）          | `hmnmt-admin-secret-change-me` |

## 数据接口

| 方法                | 路径                                                                                          | 说明                                      | 鉴权                  |
| ------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------- | --------------------- |
| POST                | `/api/auth/login`                                                                             | 登录，返回 `{ token, user }`              | 公开                  |
| GET                 | `/api/auth/me`                                                                                | 获取当前登录用户                          | 需登录                |
| POST                | `/api/auth/change-password`                                                                   | 修改密码（`old_password`/`new_password`） | 需登录                |
| GET                 | `/api/site/full`                                                                              | 聚合返回整站配置（前台渲染用）            | 公开                  |
| GET/PUT             | `/api/settings` `/api/about` `/api/contact` `/api/enterprise_info`                            | 单行表读写                                | GET 公开 / PUT 需登录 |
| GET/POST/PUT/DELETE | `/api/banners` `/api/products` `/api/milestones` `/api/news` `/api/footer_links` `/api/pages` | 列表表增删改查                            | GET 公开 / 其余需登录 |
| POST                | `/api/upload` (form-data, 字段 `file`)                                                        | 图片上传，返回 `/uploads/xxx`             | 需登录                |

## 部署说明

1. 生产环境执行上述「方式一」构建前端后，仅需运行后端 `node --experimental-sqlite server.js`。
2. 如需外网访问，用 Nginx 反向代理 3001 端口即可；`uploads/` 与两个前端 `dist/` 均由后端直接提供，无需额外静态服务。
3. 数据库为单文件 `backend/site.db`，备份/迁移直接复制该文件；`users` 表即后台账号，密码为哈希存储。
4. **生产务必设置 `JWT_SECRET` 环境变量**（否则使用内置默认值，存在被伪造风险）；并通过后台「修改密码」或环境变量将默认账号 `admin / admin123456` 改为强密码。
