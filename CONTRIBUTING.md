# Contributing / 参与贡献

欢迎 Fork、提 Issue 或 Pull Request。这是个轻量项目，流程保持简单：

## 想改什么最有意思

- **修正情节或人物状态**：指出某回改写与原著情节不符的地方（附回次），对应文件是 `src/book/j01.rs`–`j10.rs`。
- **换题材二次创作**：复制仓库改成《三国》《红楼》等其它名著的状态机——主要是改 `src/rules.rs` 的枚举与 `src/state.rs` 的状态约束，以及 `src/book/` 的指令流。
- **网页体验改进**：模板在 `web/`，不要直接改生成出来的 `docs/*.html`。

## 改书稿或规则时的硬约束

1. 每条指令在 `src/book/` 中**单独一行、行尾英文逗号**，字符串用英文双引号，代码括号与逗号用半角。可用 `python scripts/check_book.py` 检查。
2. 如果改动了影响其他人物状态、银钱、靠山或伏笔开合的指令，注意后续回目会按状态链连锁受影响——状态机会在重放时报出精确的「第 X 回第 Y 幕第 Z 条 + 原因」。
3. 修改 `src/state.rs` 的 `act` / `finish()` 规则时，必须同步修改 `web/js-engine.js` 中对应的逻辑，否则跨语言一致性测试会失败。

## 提交前跑一遍最小验证

```bash
cargo run --release --bin jpm-export
cargo test --release --test engine
cargo test --doc
node tests/verify-js-engine.mjs
```

第一条命令必须全部重放通过才会写出 HTML；跑完后再把更新后的 `docs/index.html` 和 `docs/jinpingmei.html` 一起提交（CI 会检查生成产物与源码是否同步）。

## Pull Request 小约定

- Commit 信息写清「做了什么」，一两句话说清动机。
- 一次 PR 聚焦一件事，别把格式化重排和功能改动混在一起。
- License 按仓库现有的 MIT License 贡献即可。

## Commit 信息格式（Conventional Commits 轻量约定）

后续新提交建议采用 Conventional Commits 轻量前缀格式：`<类型>: <一句话说明>`（类型后可带可选括号范围，如 `fix(reader): ...`）。常用前缀：

- `feat`：新功能或内容改进
- `fix`：缺陷修复
- `docs`：文档改动
- `chore`：杂项维护
- `test`：测试相关
- `ci`：CI 配置相关

这只是文档层面的轻量约定，不加 CI 强制拦截，也不追溯历史自由格式提交。
