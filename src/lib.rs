//! 《金瓶梅》Rust 全百回重写：类型规则、强校验状态机、全卷重放与单步试演。
//!
//! 小说情节写成 `Event` 指令流，人物、死法、铺面、靠山与官阶各有专属类型，不能混填。
//! 所有规则只用标准库实现，离线可编译、可测试、可导出静态站点。

pub mod book;
pub mod index;
pub mod journey;
pub mod rehearsal;
pub mod rules;
pub mod state;

pub use book::{Chapter, Scene};
pub use index::{SceneRef, StoryThread};
pub use journey::{Frame, Journey, Record, TraceError};
pub use rehearsal::{Rehearsal, Verdict};
pub use rules::{Event, Patron, Person, Rank, Shop, Status};
pub use state::{JpmFates, State};

/// 把任意 UTF-8 文本转义为 JSON 字符串字面量，供导出器与状态快照使用。
pub fn json_str(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    out.push('"');
    for ch in s.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            '<' => out.push_str("\\u003c"),
            '>' => out.push_str("\\u003e"),
            '&' => out.push_str("\\u0026"),
            c if (c as u32) < 0x20 => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
    out
}
