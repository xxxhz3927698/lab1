# 实验三：软件实现与构建

- 学号：241220039
- 姓名：徐梓皓
- 项目：校园/社区二手交易平台
- 实现语言：JavaScript（Node.js 24）
- 架构：接口层 → 应用服务层 → 仓储层 → 领域模型层

## 快速开始

```bash
cd app
npm install --include=dev
npm start
```

浏览器打开 http://localhost:3000/login.html。

默认管理员：`admin / Admin@12345`。

## 质量检查

```bash
cd app
npm run check   # ESLint + 20 个自动化测试
npm run build   # 生成 dist/ 可运行构建
```

## 目录

```text
lab3-secondhand-trading/
├── app/          # 完整实现（源代码、页面、测试、构建脚本）
└── UML/          # 实验二 UML 图（类图、用例图、状态图、活动图、时序图、组件图）
```

## Git 远程仓库

```text
https://github.com/xxxhz3927698/lab1/tree/lab3
```

代码托管在已有 `lab1` 仓库的 `lab3` 分支，`main` 分支保持实验一/二材料不变。
本地仓库同时配置了 `lab1`（已推送）和 `origin`（预留独立 lab3 仓库）。
最终版本标签：`lab3-final`。

## 说明

实验报告单独提交，不包含在本仓库中。代码按实验二 UML 重新分层实现：
领域模型、应用服务、仓储接口和 Web 控制器均有显式对应类。
