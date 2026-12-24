use jpm::{Event, Journey, Patron, Person, Shop, State, Status, Verdict};

fn norm(s: &str) -> String {
    s.split_whitespace().collect::<Vec<_>>().join(" ")
}

#[test]
fn full_book_replays_and_passes_finish() {
    let j = Journey::replay(jpm::book::BOOK).expect("全书 100 回必须重放通过");
    assert_eq!(j.records.len(), 100);
    for v in jpm::book::BOOK {
        assert_eq!(v.len(), 10);
    }
    let total: usize = j.records.iter().flat_map(|r| r.frames.iter().map(|f| f.scene.events.len())).sum();
    assert!(total > 1200, "指令总数应充足，实际 {total}");
    j.finish().expect("finish() 终审须通过");
    assert!(j.end.threads().is_empty(), "伏笔须全部了结");
    assert_eq!(j.end.status(Person::孝哥儿), Status::出家);
    assert!(j.end.xiaoge_out());
}

#[test]
fn stringify_code_matches_canonical_code() {
    for ch in jpm::book::all_chapters() {
        for sc in ch.scenes {
            for &(ev, code) in sc.events.iter() {
                assert_eq!(norm(code), norm(&ev.code()), "回 {} 指令排版不一致", ch.number);
            }
        }
    }
}

#[test]
fn failed_act_is_atomic_and_death_is_irreversible() {
    let mut s = State::default();
    let snap = s.clone();
    assert!(s.act(Event::使银("超额支用", 99999)).is_err());
    assert_eq!(s, snap, "失败的使银不得扣减分文");

    assert!(s.act(Event::转身(Person::武大, Status::未现, Status::平民)).is_ok());
    assert!(s.act(Event::害命(Person::西门庆, Person::武大, Status::毒死)).is_ok());
    assert_eq!(s.status(Person::武大), Status::毒死);
    assert!(s.act(Event::转身(Person::武大, Status::毒死, Status::平民)).is_err());
    assert_eq!(s.status(Person::武大), Status::毒死, "死亡不可复还");

    assert!(s.act(Event::宠爱(Person::武大, 10)).is_err());
    assert!(s.act(Event::托梦(Person::武大, "测试幽梦一则")).is_ok());
}

#[test]
fn inner_court_slots_and_threads_rules() {
    let mut s = State::default();
    // 槽位 3 空，槽位 2 有李娇儿
    assert!(s.act(Event::入门(Person::潘金莲, 2)).is_err());
    assert!(s.act(Event::入门(Person::潘金莲, 3)).is_err(), "未出场不可入门");
    assert!(s.act(Event::转身(Person::潘金莲, Status::未现, Status::平民)).is_ok());
    assert!(s.act(Event::入门(Person::潘金莲, 3)).is_ok());
    assert_eq!(s.status(Person::潘金莲), Status::侧室);
    assert!(s.act(Event::入门(Person::潘金莲, 5)).is_err(), "不可重复入门");
    assert!(s.act(Event::出门(Person::潘金莲, "试演义")).is_ok());
    assert!(s.act(Event::出门(Person::潘金莲, "再走一次")).is_err());

    assert!(s.act(Event::了结("未埋的线", "结果")).is_err());
    assert!(s.act(Event::起因("测一因")).is_ok());
    assert!(s.act(Event::起因("测一因")).is_err());
    assert!(s.act(Event::了结("测一因", "已收")).is_ok());
}

#[test]
fn patrons_rank_and_blood_rehearsal_chain() {
    let mut s = State::default();
    assert!(s.act(Event::授官(jpm::Rank::副千户)).is_err(), "无靠山不能授官");
    assert!(s.act(Event::靠山(Patron::蔡京)).is_ok());
    assert!(s.act(Event::授官(jpm::Rank::正千户)).is_err(), "白身不可直授正千户");
    assert!(s.act(Event::授官(jpm::Rank::副千户)).is_ok());
    assert!(s.act(Event::靠山(Patron::蔡京)).is_err(), "重复结交拒绝");

    // 全书：删去第1回「靠山(杨提督)」若后文失靠山依赖它，或者删去第5回武大害命必使第79回索命卡壳
    let j = Journey::replay(jpm::book::BOOK).unwrap();
    // 找到 ch5 的 害命(西门庆, 武大, 毒死) 并试演删去
    let mut found = None;
    if let Some(rec) = j.record(5) {
        for (si, f) in rec.frames.iter().enumerate() {
            for (ei, &(ev, _)) in f.scene.events.iter().enumerate() {
                if matches!(ev, Event::害命(Person::西门庆, Person::武大, _)) {
                    found = Some((si + 1, ei + 1));
                }
            }
        }
    }
    let (sn, stp) = found.expect("第5回应有武大命案指令");
    let r = j.rehearse(5, sn, stp, None).expect("rehearse 存在");
    assert_eq!(r.verdict.kind(), "conflict", "删去武大命案后第79回索命与finish应引发后续冲突");
}

#[test]
fn shop_capital_links_open_and_close() {
    let mut s = State::default();
    let base = s.silver();
    assert!(s.act(Event::开铺(Shop::当铺, "测试掌柜", base + 1)).is_err());
    assert!(s.act(Event::开铺(Shop::当铺, "测试掌柜", 500)).is_ok());
    assert_eq!(s.silver(), base - 500);
    assert!(s.act(Event::开铺(Shop::当铺, "另一人", 500)).is_err(), "不可重复开铺");
    assert!(s.act(Event::闭铺(Shop::当铺, 200)).is_ok());
    assert_eq!(s.silver(), base - 300);
    assert!(s.act(Event::闭铺(Shop::当铺, 100)).is_err());
}
