# 金瓶梅.rs · 用 Rust 状态机重写《金瓶梅》百回

> **Jin Ping Mei as a Rust State Machine.** A Ming-dynasty classic rewritten as a strongly typed Rust DSL: 100 chapters, 1,485 verifiable instructions, full-book replay, counterfactual rehearsal, and two self-contained offline web viewers.

[![CI](https://github.com/WibCoder/rust-jinpingmei/actions/workflows/check.yml/badge.svg)](https://github.com/WibCoder/rust-jinpingmei/actions/workflows/check.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Pure Rust std](https://img.shields.io/badge/Rust-pure%20std-orange.svg)

**在线试玩（GitHub Pages，无需安装任何东西）：**

- [源码与状态查看器（IDE 风格）](https://wibcoder.github.io/rust-jinpingmei/)
- [纸感阅读器与试演台](https://wibcoder.github.io/rust-jinpingmei/jinpingmei.html)

完整英文说明见 [README.en.md](README.en.md)。

![局面 State 与试演](screenshots/viewer-state.png)

## 这是什么

仿照 [rust-potter](https://rust-potter.monouma.com/)（用 Rust 状态机重写《哈利·波特》）的思路，把明代世情小说《金瓶梅》（崇祯本百回回目）重写成一个**真实可编译、可逐幕重放、可单步反事实试演的 Rust 强类型状态机**，而不是把小说文本简单包一层网页。

- **十卷百回**：全书分为十卷（每卷十回，对应界面 `I–X` 快捷跳转），共 100 回、400 幕、**1,485 条中文 DSL 指令**。
- **21 个强类型指令**：`转身`、`入门`、`出门`、`掌家`、`宠爱`、`定签`、`进银`、`使银`、`开铺`、`闭铺`、`靠山`、`失靠山`、`授官`、`罢官`、`害命`、`自裁`、`超度`、`索命`、`托梦`、`起因`、`了结`。
- **强类型边界**：人物、身份状态、死法、铺面、靠山、官阶各自是独立的 Rust `enum`，铺面参数填不进人物位置（有 `compile_fail` 测试验证）。
- **纯 Rust `std`、零第三方 crate 依赖**：离线即可编译、测试、导出，导出器本身不到几秒跑完全书重放并预算 2,970 组试演结论。
- **两个单文件离线 HTML**：导出的 `index.html` 与 `jinpingmei.html` 内嵌了全部数据、样式、脚本和引擎，直接双击在浏览器打开就能用，不需要服务器或网络。

## 两个页面能干什么

### 1. 源码与状态查看器（`index.html`）

![源码视图与指令试演](screenshots/viewer-file.png)

- **`局面 State`**：以 `src/state.rs` 的 `pub struct State` 形式展示当前回末的 14 个字段快照，和上一回相比变化的字段以黄色 **`Δ`** 高亮；点击任意字段展开明细（人物卡片与生死身份、六房名序槽位、宠爱榜、柜上现银与铺面掌柜、官阶与靠山、掌家人、未了伏笔与因果起点、冤魂索命簿、孽业值、「金·瓶·梅」三人命数签、托梦题签、孝哥出家标志）。
- **本章事件流**：按幕列出本章指令，点任意一条就能查看「删去这步」或「参数微调」的预计算试演结论，支持一键跳到后文冲突发生的那一回，或直接打开对应的源码行。
- **`源码 src/`**：真实 `src/` 源码文件树（引擎 + 十卷书稿），行首绿色 `▶` 就地试演该指令；「折叠正文」把每幕散文折叠成一行注释只留 Rust 代码；支持全局源码搜索与行号跳转。
- **`规则 Event`**：查看 21 个指令变体的类型签名、规则源码片段（真实文件行号）与全书调用出处。
- 底部固定步进条支持滑块、`I–X` 十卷跳转、`←`/`→` 键翻回、`/` 全局搜索、深浅主题切换与 URL 深链（如 `#state/79`、`#file/src/book/j01.rs:137`、`#rule/blood`）。

### 2. 纸感阅读器与试演台（`jinpingmei.html`）

![阅读器试演台](screenshots/reader-lab.png)

- **纸感阅读体验**：纸感 / 暮色 / 夜读三种配色，宋体 / 黑体 / 楷体，16–30 字号调节，自动记忆阅读位置与设置。
- **`Rust 对照` 与 `只看指令`**：在每幕正文上方并排显示本幕的 Rust 指令与状态变动摘要；切到「只看指令」时隐藏散文只看代码和状态。
- **`命数簿`**：由浏览器内的状态机实时重放到你正在读的那一回，显示此刻的金瓶梅三人命数签、内宅六房在册、靠山官阶、在营铺面与未了/已结伏笔。
- **`试演台`（核心玩法）**：
  - 8 个预置名场面（如武大命案、瓶儿入门、官哥夭亡、西门庆丧命、杀嫂祭兄）一键试演；
  - 每步可选「删去这步」「参数微调」预计算变体；
  - **自由自定义指令**：用表单下拉拼装任意一种指令，或直接在文本框输入 `转身(潘金莲, 侧室, 正室)`、`使银("添置药材", 300)` 这样的中文表达式，现场从选位向后重放全书直到第一次冲突或 `finish()` 终审，并一键「跳到冲突那一幕」定位高亮冲突指令。
- 四种试演判定：
  - `Rejected · 当场拒绝`：这一步本身违反状态规则，未写入任何改动；
  - `Conflict · 后续冲突`：这一步写入了，但后文某条原指令因此无法执行；
  - `Unfinished · 合卷未过`：后文指令全部跑通，但第 100 回末通不过 `finish()` 大结局终审；
  - `Consistent · 全部通过`：后文重放与合卷终审全部通过。

例如：删去第 5 回 `害命(西门庆, 武大, 毒死)`，第 5 回当下不会报错，但重放到第 12 回时 `托梦(武大, "武大夜泣紫石街")` 会当场拒绝——因为武大根本没死。

## 状态机设计了哪些约束

`State` 共 14 个字段（字段名为英文、值为中文枚举，方便源码阅读）：

| 字段 | 含义 |
|---|---|
| `people` | 72 个人物的当前身份或处境（含 34 种状态、其中 7 种死亡状态不可复还） |
| `wives` | 西门内宅六房册（房次槽位 1–6 唯一、不可重复入门、死亡自动除名） |
| `favor` | 人物宠爱值（0..=100，越界截断） |
| `silver` | 柜上现银（使银、开铺本金不得透支，失败分文不扣） |
| `shops` | 在营铺面及掌柜（同一铺面不可重复开，闭铺须有在营铺面） |
| `rank` / `patrons` | 西门庆官阶（白身→副千户→正千户，须至少有靠山）与朝中靠山集合（不可重复结交、失靠山须在簿上） |
| `steward` | 内宅掌家人（须在六房册且存活） |
| `threads` | 未了伏笔集合（`起因` 不可重名未结、`了结` 必须先有未结伏笔，`finish()` 要求全部清零） |
| `blood` | 冤魂索命簿（命案记录「亡魂→凶手」，只有簿上的仇人才可被索命） |
| `karma` | 孽业值（害命加 3，超度消减且不得超过现有孽业，索命减 2） |
| `jpm` | 「金·瓶·梅」命数签三格：金（潘金莲）、瓶（李瓶儿）、梅（庞春梅） |
| `dreams` | 亡魂托梦题签（仅亡魂可托梦，题签不可重复） |
| `xiaoge_out` | 孝哥儿是否已被度脱出家（第 100 回 `finish()` 硬条件） |

`finish()` 在合卷时检查大结局条件：武大、西门庆、潘金莲、李瓶儿、庞春梅、官哥儿均已按宿命死亡，吴月娘存世善后，孝哥儿随普静出家，伏笔清零，掌家人在位。

## 本地构建与验证

环境要求：Rust（MSVC 或 GNU 工具链均可，edition 2021，纯 `std` 无第三方依赖）；验证脚本另需 `python`（3.10+）与 `node`（18+，仅标准库）。

```bash
# 1. 编译并运行导出器：重放全书 100 回 + finish() 终审 + 预算 2,970 组试演，生成静态站点
cargo run --release --bin jpm-export
#    输出位置：site/（本地自测用）与 docs/（GitHub Pages 发布目录）

# 2. 针对本引擎的测试（事务性、死亡不可逆、房次、银库、索命、试演冲突链）与强类型 doc 测试
cargo test --release --test engine
cargo test --doc

# 3. 跨语言一致性核验：JS 引擎与 Rust 真机逐字节比对 100 回末全量 State 与 2,970 组试演
node tests/verify-js-engine.mjs

# 4. 章回格式自检（可只查某一卷，如 python scripts/check_book.py j03）
python scripts/check_book.py
```

导出完成后直接双击 `site/index.html` 或 `site/jinpingmei.html` 即可离线使用。如果刚从 GitHub 克隆仓库、不想先编译，也可以直接双击根目录的 `打开源码与状态.cmd` 或 `打开阅读器.cmd` 打开 `docs/` 中已构建好的页面。GitHub Pages 直接从仓库 `main` 分支的 `/docs` 目录提供这两个页面。

## 项目结构

```text
src/
  lib.rs               crate 入口与 JSON 字符串转义工具
  rules.rs             Person / Status / Shop / Patron / Rank / Event 类型、permits 与指令元数据
  state.rs             State 14 字段、act 事务性强校验、finish() 合卷终审
  journey.rs           Journey 全书逐幕重放与每幕末状态快照
  rehearsal.rs         Journey::rehearse 单步替换/删去后的反事实重放
  index.rs             SceneRef 与伏笔起因/了结因果索引
  book/mod.rs          十卷装订、回!/幕! 宏定义、卷名
  book/j01.rs..j10.rs  第 1–100 回正文与 DSL 指令
  bin/export.rs        导出离线 HTML、预算试演、生成跨语言一致性基准
  bin/diagnose.rs      不停顿收集全书所有状态错误的辅助诊断工具
web/                   查看器与阅读器的 HTML/CSS/JS 模板，以及浏览器端 JS 引擎
scripts/check_book.py  章回宏格式与标点自检脚本
tests/                 Rust 引擎测试、JS↔Rust 一致性测试、浏览器 E2E 测试脚本
docs/                  写作契约说明与 Pages 静态发布目录（index.html / jinpingmei.html）
screenshots/           README 界面截图
```

## 数据真实性说明与内容边界

- **试演结果真实可复现**：页面上的预计算试演由 Rust `Journey::rehearse` 实际运行产生；阅读器内自由自定义指令的试演由 `web/js-engine.js` 在浏览器执行。`tests/verify-js-engine.mjs` 会把 JS 引擎的 100 回逐章末 14 字段完整状态与全部 2,970 组预计算试演结果和 Rust 真机输出逐字节对照。
- **文本性质**：回目采用崇祯本 100 回（简体中文），正文为围绕状态机重写而创作的浓缩白话改写（每段约 60–120 字），不是原著逐字文本数据库。情欲与私通情节只作世情叙事上的含蓄概括，不含露骨性描写。
- **抽象取舍**：状态机对复杂人情做了模型化概括。例如第 79 回西门庆服春药暴亡用 `索命(武大, 西门庆, 暴亡)` 收束，既表达贪欲丧命的暴亡结局，也呼应第 5 回埋下的命案债与第 100 回普静荐拔群冤的结构。部分次要人物（如开棺验尸的仵作）只写进叙事正文，未全部纳入 72 人枚举。
- **分工创作**：各卷 DSL 与改写文本由 AI 辅助分卷起草，再由本仓库统一的 Rust 状态机和全书重放校验跨卷一致性、人物生死与伏笔闭合。

## 致谢与参考

- 设计灵感与「源码与状态 + 阅读器试演台」的交互思路参考自 [rust-potter](https://rust-potter.monouma.com/)（用 Rust 重写《哈利·波特》的项目）。本项目为独立实现，未复制其代码。
- 原著《金瓶梅》（明代，兰陵笑笑生）及崇祯本回目属于公有领域。本项目改写正文与全部代码按 [MIT License](LICENSE) 发布。

欢迎 Fork 成你自己的「《三国》.rs」「《红楼》.rs」——换掉 `src/rules.rs` 的状态模型与 `src/book/` 指令流，就能得到一台新名著的状态机。详见 [CONTRIBUTING.md](CONTRIBUTING.md)。
