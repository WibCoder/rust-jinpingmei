# rust-jinpingmei 项目约定

- 纯 Rust `std` 零外部 crate 依赖，Rust 1.85+（edition 2021）即可构建；Python 辅助脚本使用 `python`（Python 3.10+，仅标准库）。
- 章回内容位于 `src/book/j01.rs`–`j10.rs`（每文件一卷 10 回，使用 `回!` / `幕!` 宏）。修改状态类指令前先读 `docs/dsl-spec.md` 与 `src/state.rs` 规则；每条指令单独一行、末尾英文逗号、字符串外禁止全角标点。
- 不要直接手改 `site/*.html` 或 `docs/*.html`（均为生成产物），改 `web/` 模板或 `src/bin/export.rs` 后运行 `cargo run --release --bin jpm-export` 重新生成。
- 提交前最小验证：
  1. `cargo run --release --bin jpm-export`（含全书 100 回状态机重放与 `finish()` 终审）
  2. `cargo test --release --test engine` 与 `cargo test --doc`
  3. `node tests/verify-js-engine.mjs`（JS 与 Rust 状态机逐字节一致性核验）
- 网页实机检查可用本机后台无头浏览器打开 `site/index.html` 与 `site/jinpingmei.html`，验证后关闭本轮打开的页面与实例。
