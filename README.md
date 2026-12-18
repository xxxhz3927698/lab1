# 二手交易平台（实验三实现）

本目录是实验二 UML 设计的可运行实现，采用 Node.js + Express + SQLite，
按“接口层 → 应用服务层 → 仓储层 → 领域模型层”分层组织。

## 1. 技术栈

- Node.js 24（使用内置 `node:sqlite`）
- Express 4
- 原生 HTML / CSS / JavaScript
- Node.js 内置测试运行器 `node --test`
- ESLint 9（代码风格检查）

## 2. 运行

```bash
cd app
npm install --include=dev
npm start
```

打开：

- 登录页：http://localhost:3000/login.html
- 工作台：http://localhost:3000/

修改端口：

```bash
PORT=3100 npm start
```

默认管理员：

- 账号：`admin`
- 密码：`Admin@12345`

可通过环境变量覆盖：

```bash
ADMIN_ACCOUNT=admin ADMIN_PASSWORD='你的密码' npm start
```

演示数据：

```bash
npm run seed:demo
```

演示账号：`seller_demo / Demo12345`、`buyer_demo / Demo12345`。

## 3. 构建、检查与测试

```bash
npm run lint    # ESLint 代码风格检查
npm test        # 20 个自动化测试
npm run build   # 语法检查并输出 dist/ 可运行构建
npm run check   # lint + test
```

构建完成后可运行：

```bash
node dist/server.js
```

## 4. 分层结构

```text
app/
├── server.js                     # 进程入口：启动 HTTP 服务、定时过期任务
├── src/
│   ├── container.js              # 依赖装配（仓储 → 服务）
│   ├── domain/                   # 领域模型与状态机
│   │   ├── User.js               # User / Buyer / Seller / Admin
│   │   ├── Product.js            # 商品实体、版本校验、状态转换
│   │   ├── Reservation.js        # 预约实体、有效期与参与方校验
│   │   ├── OperationLog.js
│   │   ├── enums.js              # 角色、商品状态、预约状态及转换表
│   │   └── errors.js             # 应用异常
│   ├── infrastructure/           # 数据库、密码/令牌、校验器
│   │   ├── db.js                 # SQLite 连接、建表、事务、管理员种子
│   │   ├── security.js           # scrypt 密码哈希、会话令牌、时间工具
│   │   └── validators.js         # 输入校验与分页/价格解析
│   ├── repositories/             # 数据访问接口实现
│   │   ├── UserRepository.js
│   │   ├── SessionRepository.js
│   │   ├── ProductRepository.js
│   │   ├── ReservationRepository.js
│   │   ├── CategoryRepository.js
│   │   ├── ModerationRepository.js
│   │   └── OperationLogRepository.js
│   ├── services/                 # 应用服务（业务规则与事务边界）
│   │   ├── AuthService.js
│   │   ├── ProductService.js
│   │   ├── ReviewService.js
│   │   ├── SearchService.js
│   │   ├── ReservationService.js
│   │   ├── StatsService.js
│   │   └── LogService.js
│   └── web/                      # 接口层
│       ├── app.js                # Express 应用装配
│       ├── http.js               # 统一异常响应
│       ├── middleware/auth.js    # 会话、认证、角色中间件
│       └── routes/               # 买家/卖家/管理员/统计控制器
├── public/                       # 原生 HTML/CSS/JS 页面
├── test/                         # 集成测试 + 领域单元测试
└── scripts/                      # 演示数据与构建脚本
```

## 5. UML 到代码的对应

| UML 元素 | 代码位置 |
|---|---|
| `User` / `Buyer` / `Seller` / `Admin` | `src/domain/User.js` |
| `Product` 状态机 | `src/domain/Product.js` + `src/domain/enums.js` |
| `Reservation` 状态机 | `src/domain/Reservation.js` + `src/domain/enums.js` |
| `AuthService` | `src/services/AuthService.js` |
| `ProductService` | `src/services/ProductService.js` |
| `ReviewService` | `src/services/ReviewService.js` |
| `SearchService` | `src/services/SearchService.js` |
| `ReservationService` | `src/services/ReservationService.js` |
| `StatsService` | `src/services/StatsService.js` |
| `LogService` | `src/services/LogService.js` |
| `UserRepository` | `src/repositories/UserRepository.js` |
| `ProductRepository` | `src/repositories/ProductRepository.js` |
| `ReservationRepository` | `src/repositories/ReservationRepository.js` |
| `CategoryRepository` | `src/repositories/CategoryRepository.js` |
| `ModerationRepository` | `src/repositories/ModerationRepository.js` |
| `OperationLogRepository` | `src/repositories/OperationLogRepository.js` |
| `AuthController` 等控制器 | `src/web/routes/*.js` |

## 6. 关键实现

- 用户密码使用 scrypt 加盐哈希；会话使用随机令牌，数据库只存 SHA-256 摘要。
- HttpOnly Cookie 会话，默认 2 小时过期；连续 5 次登录失败锁定 15 分钟。
- 商品与预约均使用显式状态机，未列出的状态转换一律拒绝。
- 旧页面操作使用 `version` 乐观锁，冲突返回 409 和最新版本/状态。
- 预约确认在 `BEGIN IMMEDIATE` 事务中完成：锁定商品、更新预约、
  自动拒绝其他待确认预约，并写入操作日志。
- 同一商品最多一条 `CONFIRMED` 预约，同一买家同一商品最多一条
  `PENDING` 或 `CONFIRMED` 预约，由部分唯一索引保证。
- 待确认预约 24 小时过期；已确认预约 7 天未完成自动过期并释放商品。
- 管理员违规移除商品时联动取消相关预约；已售出商品不受影响。
- 操作日志与关键状态变更在同一事务中写入，日志只追加不修改。

## 7. 代码规模

统计口径：不计空行和纯注释行，排除 `node_modules`、`dist`、`data`。

| 部分 | 文件数 | 代码行 |
|---|---:|---:|
| 后端 `src/` | 46 | 3705 |
| 前端 `public/` | 26 | 3584 |
| 测试 `test/` | 5 | 917 |
| 构建/演示脚本 | 2 | 166 |
| 入口与配置 | 2 | 74 |
| **合计** | **81** | **8446** |

后端核心实现 3705 行，已超过实验要求的 1500 行；前端页面不计入
GUI 自动生成代码，因为全部为手写 HTML/CSS/JavaScript。

## 8. 测试覆盖

- 领域单元测试：价格解析、商品/预约状态转换、版本冲突、角色权限、分页。
- 认证：健康检查、注册、重复账号、管理员禁止注册、登录、退出、失败锁定。
- 商品：草稿 → 提交审核 → 通过 → 修改重审 → 驳回 → 再提交 → 下架。
- 预约：多人待确认、幂等重放、重复预约、并发确认、自动拒绝、完成、取消、
  拒绝、待确认/已确认过期释放。
- 管理：违规移除联动取消预约、用户禁用/启用、日志查询、卖家/平台统计。
