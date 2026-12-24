use jpm::{State, Event};
fn main() {
    let mut st = State::default();
    let mut errs = Vec::new();
    for ch in jpm::book::all_chapters() {
        for (si, sc) in ch.scenes.iter().enumerate() {
            for (ei, &(ev, code)) in sc.events.iter().enumerate() {
                if let Err(reason) = st.act(ev) {
                    errs.push(format!("第{}回 第{}幕 第{}条 [{}] {} -> {}", ch.number, si + 1, ei + 1, ev.op_name(), code, reason));
                }
            }
        }
        if ch.number % 10 == 0 {
            println!("第{:>3}回末: 现银={} 孽业={} 未了伏笔={:?}", ch.number, st.silver(), st.karma(), {
                let mut t: Vec<&str> = st.threads().iter().copied().collect();
                t.sort_unstable();
                t
            });
        }
    }
    println!("=== 全书非中途退出状态错误共 {} 处 ===", errs.len());
    for e in &errs {
        println!("{}", e);
    }
    match st.finish() {
        Ok(()) => println!("FINISH_OK"),
        Err(e) => println!("FINISH_ERR: {}", e),
    }
    let _ = Event::罢官;
}
