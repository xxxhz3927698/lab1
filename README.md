# 实验四：软件分析、测试与修复

本目录是实验三二手交易平台在实验四中的分析与测试对象，当前分支为
`lab4`，托管在 `xxxhz3927698/lab1` 仓库的 `lab4` 分支。

## 1. 运行

```bash
npm install --include=dev
npm start
```

浏览器打开 http://localhost:3000/login.html。

默认管理员：`admin / Admin@12345`。
演示数据：`npm run seed:demo`（`seller_demo / Demo12345`、`buyer_demo / Demo12345`）。

## 2. 质量检查

```bash
npm run lint        # ESLint 代码风格检查
npm test            # 25 个自动化测试
npm run coverage    # c8 覆盖率报告
npm run build       # 语法检查并输出 dist/
npm run check       # lint + test
```

## 3. 实验四新增内容

### 3.1 静态分析

- `npm run analyze:eslint`：使用 ESLint + `eslint-plugin-security` +
  `eslint-plugin-no-unsanitized` 扫描 `src/` 和 `public/`，原始结果输出到
  `analyze/ESLint/raw-results.json`。
- Semgrep：使用 `semgrep --config p/javascript` 扫描，原始结果在
  `analyze/Semgrep/`。
- `analyze/ChatGPT/`：大模型分析 Prompt、真实报告和误报记录。

### 3.2 测试

- 单元/集成测试：`test/*.test.js`
  - `domain.test.js`：领域对象、状态机、价格解析
  - `auth.test.js`、`products.test.js`、`reservations.test.js`、`admin.test.js`
  - `security.test.js`：注入缺陷回归测试
  - `integration.flow.test.js`：覆盖认证、商品、审核、查询、预约、统计、日志 7 个模块的集成测试
- 覆盖率报告：`test/coverage/coverage-summary.json`、`test/coverage/coverage.txt`
- 模糊测试：`test/fuzz/auth-login.fuzz.js`
  - 使用 Jazzer.js（覆盖率引导的 Node.js 模糊测试工具）
  - 缺陷版本崩溃输入保存在 `test/fuzz/crash-inputs/`
  - 修复前后日志：`test/fuzz/jazzer-crash.log`、`test/fuzz/jazzer-repro-after-fix.log`

### 3.3 持续集成

- `.github/workflows/ci.yml`：推送 `lab4` 分支时自动安装依赖、运行 ESLint、测试和构建。
- GitHub Actions 运行页面：https://github.com/xxxhz3927698/lab1/actions

### 3.4 主动植入的缺陷与修复

| 编号 | 缺陷 | 位置（缺陷版本） | 修复 |
|---|---|---|---|
| 1 | 空指针解引用 | `src/services/AuthService.js:103` | 恢复 `if (!user) throw unauthorized(...)` |
| 2 | SQL 注入 | `src/repositories/ProductRepository.js:170` | 恢复参数化查询 `LIKE ?` |
| 3 | DOM XSS | `public/market.js:102` | 删除 URL 参数写入 `innerHTML` 的代码 |
| 4 | 路径穿越 | `src/web/routes/catalog.js:27` | 删除不安全的 `/api/debug/file` 路由 |
| 5 | eval 代码注入 | `src/web/routes/catalog.js:33` | 删除不安全的 `/api/debug/eval` 路由 |

缺陷版本提交为 `805dc4f`，修复提交见 `git log`。

## 4. 目录说明

```text
.
├── .github/workflows/ci.yml
├── analyze/
│   ├── ESLint/
│   ├── Semgrep/
│   └── ChatGPT/
├── public/
├── scripts/
├── src/
└── test/
    ├── coverage/
    └── fuzz/
```
