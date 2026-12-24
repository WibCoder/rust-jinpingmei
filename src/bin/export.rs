//! 全卷重放、预算全部试演并导出两个离线静态网页：
//! - site/index.html（仿 IDE 的局面 State / 源码 src/ / 规则 Event）
//! - site/jinpingmei.html（纸感阅读器，带 Rust 对照与试演台）
//! 同时写入 docs/index.html 与 docs/jinpingmei.html 供 GitHub Pages 直接发布。
//! 同时输出 site/jpm-live.json 与 target/jpm-golden.json 供 JS 状态机一致性对照测试。
use jpm::book::{PART_TITLES, ROMAN};
use jpm::rules::OPS_META;
use jpm::{Event, Journey, Patron, Person, Rank, Rehearsal, Shop, State, Status, Verdict};
use std::collections::{BTreeMap, HashMap};
use std::fmt::Write as _;
use std::path::PathBuf;

fn root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
}

fn html_escape(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

fn str_list_json<'a, I: Iterator<Item = &'a str>>(it: I) -> String {
    let v: Vec<String> = it.map(jpm::json_str).collect();
    format!("[{}]", v.join(","))
}

fn state_snapshot_json(s: &State, prev: Option<&State>) -> String {
    let mut people = Vec::new();
    for (&p, &st) in s.people() {
        if st != Status::未现 {
            people.push(format!("{}:{}", jpm::json_str(p.as_str()), jpm::json_str(st.as_str())));
        }
    }
    let mut wives: Vec<_> = s.wives().iter().map(|(&p, &n)| (p, n)).collect();
    wives.sort_by_key(|x| x.1);
    let wives_json: Vec<String> = wives
        .iter()
        .map(|(p, n)| format!("{}:{}", jpm::json_str(p.as_str()), n))
        .collect();
    let mut favor: Vec<_> = s.favor().iter().map(|(&p, &n)| (p.as_str(), n)).collect();
    favor.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(b.0)));
    let favor_json: Vec<String> = favor
        .iter()
        .map(|(p, n)| format!("{}:{}", jpm::json_str(p), n))
        .collect();
    let mut shops: Vec<_> = s.shops().iter().map(|(&k, v)| (k.as_str(), *v)).collect();
    shops.sort_by(|a, b| a.0.cmp(b.0));
    let shops_json: Vec<String> = shops
        .iter()
        .map(|(k, v)| format!("{}:{}", jpm::json_str(k), jpm::json_str(v)))
        .collect();
    let mut patrons: Vec<&str> = s.patrons().iter().map(|p| p.as_str()).collect();
    patrons.sort_unstable();
    let mut threads: Vec<&str> = s.threads().iter().copied().collect();
    threads.sort_unstable();
    let mut blood = Vec::new();
    for (g, set) in s.blood() {
        let mut ks: Vec<&str> = set.iter().map(|p| p.as_str()).collect();
        ks.sort_unstable();
        blood.push(format!("{}:{}", jpm::json_str(g.as_str()), str_list_json(ks.into_iter())));
    }
    let mut dreams: Vec<&str> = s.dreams().iter().copied().collect();
    dreams.sort_unstable();
    let changed: Vec<String> = match prev {
        Some(p) => {
            let mut v: Vec<&str> = s.changed_fields(p).into_iter().collect();
            v.sort_unstable();
            v.into_iter().map(jpm::json_str).collect()
        }
        None => Vec::new(),
    };
    format!(
        concat!(
            "{{\"people\":{{{}}},\"wives\":{{{}}},\"favor\":{{{}}},\"silver\":{},\"shops\":{{{}}},",
            "\"rank\":{},\"patrons\":{},\"steward\":{},\"threads\":{},\"blood\":{{{}}},\"karma\":{},",
            "\"jpm\":{{\"jin\":{},\"ping\":{},\"mei\":{}}},\"dreams\":{},\"xiaoge_out\":{},\"changed\":[{}]}}"
        ),
        people.join(","),
        wives_json.join(","),
        favor_json.join(","),
        s.silver(),
        shops_json.join(","),
        match s.rank() {
            Some(r) => jpm::json_str(r.as_str()),
            None => "null".into(),
        },
        str_list_json(patrons.into_iter()),
        jpm::json_str(s.steward().as_str()),
        str_list_json(threads.into_iter()),
        blood.join(","),
        s.karma(),
        jpm::json_str(&s.jpm().jin),
        jpm::json_str(&s.jpm().ping),
        jpm::json_str(&s.jpm().mei),
        str_list_json(dreams.into_iter()),
        s.xiaoge_out(),
        changed.join(",")
    )
}

fn trial_json(r: &Rehearsal, line_lookup: &HashMap<(u16, usize, usize), usize>) -> String {
    let mut stop = String::new();
    let mut where_arr = "null".to_string();
    let mut where_line = 0usize;
    let (code, why) = match &r.verdict {
        Verdict::Rejected(why) => (r.source.to_string(), why.clone()),
        Verdict::Conflict(err) => {
            stop = format!("第{}回 · 第{}幕第{}条", err.chapter, err.scene, err.step);
            where_arr = format!("[{},{},{}]", err.chapter, err.scene, err.step);
            where_line = line_lookup
                .get(&(err.chapter, err.scene, err.step))
                .copied()
                .unwrap_or(0);
            (norm_ws(err.code), err.reason.clone())
        }
        Verdict::Unfinished(why) => ("finish()".to_string(), why.clone()),
        Verdict::Consistent => (String::new(), String::new()),
    };
    if let Verdict::Unfinished(_) = r.verdict {
        stop = "合卷 finish() 终审".to_string();
    }
    format!(
        "{{\"result\":{},\"followed\":{},\"stop\":{},\"where\":{},\"whereLine\":{},\"code\":{},\"why\":{},\"before\":{},\"after\":{}}}",
        jpm::json_str(r.verdict.kind()),
        r.followed,
        jpm::json_str(&stop),
        where_arr,
        where_line,
        jpm::json_str(&code),
        jpm::json_str(&why),
        jpm::json_str(&r.before.headline()),
        jpm::json_str(&r.after.headline()),
    )
}

fn to_s(x: &str) -> String { x.to_string() }
fn norm_ws(x: &str) -> String { x.split_whitespace().collect::<Vec<_>>().join(" ") }

fn alt_for(ev: Event) -> (String, Event) {
    match ev {
        Event::转身(w, _o, n) if n.is_death() => {
            let target = if n != Status::病故 { Status::病故 } else { Status::暴亡 };
            (format!("死法改为「{target}」"), Event::转身(w, _o, target))
        }
        Event::转身(w, o, _n) => {
            let target = if _n != Status::孀居 { Status::孀居 } else { Status::平民 };
            (format!("改为「{target}」"), Event::转身(w, o, target))
        }
        Event::入门(w, slot) => {
            let s = if slot != 3 { 3 } else { 6 };
            (format!("改入第{s}房"), Event::入门(w, s))
        }
        Event::出门(..) => (to_s("换作孟玉楼出门"), Event::出门(Person::孟玉楼, "试演替换出门人选")),
        Event::掌家(..) => (to_s("改由吴月娘掌家"), Event::掌家(Person::吴月娘)),
        Event::宠爱(w, d) => {
            let nd: i8 = if d > 0 { -10 } else { 10 };
            (to_s("宠爱增减反向"), Event::宠爱(w, nd))
        }
        Event::定签(w, _) => (to_s("改写命数判词"), Event::定签(w, "命数改写")),
        Event::进银(r, a) => (to_s("进项金额减半"), Event::进银(r, (a / 2).max(1))),
        Event::使银(r, a) => (to_s("多支五百两"), Event::使银(r, a + 500)),
        Event::开铺(s, _, c) => (to_s("换由吴月娘掌柜"), Event::开铺(s, "吴月娘", c)),
        Event::闭铺(s, r) => (to_s("回款减半"), Event::闭铺(s, (r / 2).max(1))),
        Event::靠山(_) => (to_s("改结交李邦彦"), Event::靠山(Patron::李邦彦)),
        Event::失靠山(_) => (to_s("改失靠山李邦彦"), Event::失靠山(Patron::李邦彦)),
        Event::授官(_r) => (to_s("跳级授正千户"), Event::授官(Rank::正千户)),
        Event::罢官 => (to_s("改授副千户"), Event::授官(Rank::副千户)),
        Event::害命(k, v, d) => {
            let nd = if d != Status::暴亡 { Status::暴亡 } else { Status::毒死 };
            (format!("死法改为「{nd}」"), Event::害命(k, v, nd))
        }
        Event::自裁(w, d) => {
            let nd = if d != Status::暴亡 { Status::暴亡 } else { Status::自缢 };
            (format!("自裁改为「{nd}」"), Event::自裁(w, nd))
        }
        Event::超度(l, a) => (to_s("消业数翻倍"), Event::超度(l, a * 2)),
        Event::索命(g, t, d) => {
            let nd = if d != Status::病故 { Status::病故 } else { Status::暴亡 };
            (format!("索命死法改「{nd}」"), Event::索命(g, t, nd))
        }
        Event::托梦(g, _) => (to_s("改写梦境题签"), Event::托梦(g, "试演梦中另起一语")),
        Event::起因(_) => (to_s("改埋另一条伏笔"), Event::起因("试演另起新端")),
        Event::了结(n, _) => (to_s("只改结果文字"), Event::了结(n, "另有一段因果收束")),
    }
}

struct SrcFile {
    path: &'static str,
    group: &'static str,
    range: String,
    text: &'static str,
}

fn snip(file_path: &str, text: &str, needle: &str, max_lines: usize) -> String {
    let lines: Vec<&str> = text.lines().collect();
    let start = lines
        .iter()
        .position(|l| l.contains(needle))
        .unwrap_or_else(|| panic!("snippet needle not found in {file_path}: {needle}"));
    let mut depth = 0i32;
    let mut seen = false;
    let mut end = start;
    for (i, line) in lines.iter().enumerate().skip(start) {
        for ch in line.chars() {
            if ch == '{' {
                depth += 1;
                seen = true;
            } else if ch == '}' {
                depth -= 1;
            }
        }
        end = i;
        if seen && depth <= 0 {
            break;
        }
        if i - start + 1 >= max_lines {
            break;
        }
    }
    let code = lines[start..=end].join("\n");
    format!(
        "{{\"file\":{},\"line\":{},\"code\":{}}}",
        jpm::json_str(file_path),
        start + 1,
        jpm::json_str(&code)
    )
}

fn scene_note(journey: &Journey, ch: u16, scene_idx: usize) -> String {
    let rec = journey.record(ch).unwrap();
    let cur = &rec.frames[scene_idx].state;
    let prev: State = if scene_idx == 0 {
        journey.before(ch)
    } else {
        rec.frames[scene_idx - 1].state.clone()
    };
    let chg: Vec<&str> = cur.changed_fields(&prev).into_iter().collect();
    format!("本幕变动 {} 项 · 现银 {} 两 · 六房 {} 人 · 未了伏笔 {}", chg.len(), cur.silver(), cur.wives().len(), cur.threads().len())
}

fn main() {
    let r = root();
    let book_srcs: [(&str, &'static str); 10] = [
        ("src/book/j01.rs", include_str!("../book/j01.rs")),
        ("src/book/j02.rs", include_str!("../book/j02.rs")),
        ("src/book/j03.rs", include_str!("../book/j03.rs")),
        ("src/book/j04.rs", include_str!("../book/j04.rs")),
        ("src/book/j05.rs", include_str!("../book/j05.rs")),
        ("src/book/j06.rs", include_str!("../book/j06.rs")),
        ("src/book/j07.rs", include_str!("../book/j07.rs")),
        ("src/book/j08.rs", include_str!("../book/j08.rs")),
        ("src/book/j09.rs", include_str!("../book/j09.rs")),
        ("src/book/j10.rs", include_str!("../book/j10.rs")),
    ];

    // 校验十卷各十回、回号 1..=100 连续、stringify 与 Event::code 一致
    let mut total_expected = 0usize;
    for (v, (_, txt)) in book_srcs.iter().enumerate() {
        let chs = jpm::book::BOOK[v];
        if chs.len() != 10 {
            panic!("j{:02}.rs 应有 10 回，实际 {}", v + 1, chs.len());
        }
        for (i, ch) in chs.iter().enumerate() {
            let want_num = (v * 10 + i + 1) as u16;
            assert_eq!(ch.number, want_num, "{} 第 {} 个回号不对", book_srcs[v].0, i);
        }
        for ch in chs {
            for sc in ch.scenes {
                total_expected += sc.events.len();
            }
        }
        let _ = txt;
    }

    let journey = Journey::replay(jpm::book::BOOK).unwrap_or_else(|e| {
        panic!("全书状态机重放失败：\n{e}\n  原因：{}", e.reason);
    });
    assert_eq!(journey.records.len(), 100, "全书必须为 100 回");
    journey.finish().unwrap_or_else(|why| panic!("合卷 finish() 终审未通过：{why}"));
    println!("全书重放通过：100 回，{} 条指令，finish() 终审通过", total_expected);

    // 源码行号映射
    let mut ch_file = HashMap::new();
    let mut ch_line = HashMap::new();
    let mut ev_line: HashMap<(u16, usize, usize), usize> = HashMap::new();
    for (v, (path, txt)) in book_srcs.iter().enumerate() {
        let lines: Vec<&str> = txt.lines().collect();
        let ch_heads: Vec<usize> = lines
            .iter()
            .enumerate()
            .filter(|(_, l)| l.trim_start().starts_with("回!("))
            .map(|(i, _)| i + 1)
            .collect();
        assert_eq!(ch_heads.len(), 10, "{path} 回! 行数 {}", ch_heads.len());

        let mut expected: Vec<(u16, usize, usize, String)> = Vec::new();
        for ch in jpm::book::BOOK[v].iter() {
            for (si, sc) in ch.scenes.iter().enumerate() {
                for (ei, &(ev, code)) in sc.events.iter().enumerate() {
                    assert_eq!(norm_ws(code), norm_ws(&ev.code()), "stringify 与 code() 不一致: {code} vs {}", ev.code());
                    expected.push((ch.number, si + 1, ei + 1, ev.code()));
                }
            }
        }
        let mut ptr = 0usize;
        for (i, l) in lines.iter().enumerate() {
            let t = l.trim();
            if let Some(inner) = t.strip_suffix(',') {
                if ptr < expected.len() && inner == expected[ptr].3 {
                    let (cn, sn, st, _) = &expected[ptr];
                    ev_line.insert((*cn, *sn, *st), i + 1);
                    ptr += 1;
                }
            }
        }
        if ptr != expected.len() {
            let miss = &expected[ptr];
            panic!("{path} 源码行匹配仅 {ptr}/{}，首条未匹配：第{}回第{}幕第{}条 `{}`（请确保每条指令单独一行）", expected.len(), miss.0, miss.1, miss.2, miss.3);
        }
        for (ci, ch) in jpm::book::BOOK[v].iter().enumerate() {
            ch_file.insert(ch.number, *path);
            ch_line.insert(ch.number, ch_heads[ci]);
        }
    }

    // 预算全部试演：删去这步 + 一个参数微调备选
    let mut trials_json = String::from("{");
    let mut op_counts: BTreeMap<&str, usize> = BTreeMap::new();
    let mut op_first_codes: BTreeMap<&str, Vec<String>> = BTreeMap::new();
    let mut trials_count = 0usize;
    for rec in &journey.records {
        let cn = rec.chapter.number;
        for (si, frame) in rec.frames.iter().enumerate() {
            let sn = si + 1;
            for (ei, &(ev, _)) in frame.scene.events.iter().enumerate() {
                let st = ei + 1;
                let id = format!("c{cn}-s{sn}-e{st}");
                let d = journey.rehearse(cn, sn, st, None).unwrap();
                let (cap, alt_ev) = alt_for(ev);
                let a = journey.rehearse(cn, sn, st, Some(alt_ev)).unwrap();
                trials_count += 2;
                if trials_json.len() > 1 {
                    trials_json.push(',');
                }
                let alt_code = alt_ev.code();
                write!(
                    trials_json,
                    "{}:{{\"d\":{},\"altCaption\":{},\"altCode\":{},\"a\":{}}}",
                    jpm::json_str(&id),
                    trial_json(&d, &ev_line),
                    jpm::json_str(&cap),
                    jpm::json_str(&alt_code),
                    trial_json(&a, &ev_line)
                )
                .unwrap();
                *op_counts.entry(ev.op_name()).or_default() += 1;
                let entry = op_first_codes.entry(ev.op_name()).or_default();
                if entry.len() < 4 && !entry.contains(&ev.code()) {
                    entry.push(ev.code());
                }
            }
        }
    }
    trials_json.push('}');

    // META
    let meta_json = format!(
        "{{\"persons\":{},\"statuses\":{},\"shops\":{},\"patrons\":{},\"ranks\":{},\"deaths\":{},\"parts\":[{}],\"roman\":[{}],\"jpmPersons\":[\"潘金莲\",\"李瓶儿\",\"庞春梅\"]}}",
        str_list_json(Person::ALL.iter().map(|p| p.as_str())),
        str_list_json(Status::ALL.iter().map(|s| s.as_str())),
        str_list_json(Shop::ALL.iter().map(|s| s.as_str())),
        str_list_json(Patron::ALL.iter().map(|p| p.as_str())),
        str_list_json(Rank::ALL.iter().map(|r| r.as_str())),
        str_list_json(["病故", "夭亡", "毒死", "自缢", "暴亡", "刑死", "战死"].into_iter()),
        PART_TITLES.iter().map(|s| jpm::json_str(s)).collect::<Vec<_>>().join(","),
        ROMAN.iter().map(|s| jpm::json_str(s)).collect::<Vec<_>>().join(",")
    );

    let ops_json = OPS_META
        .iter()
        .map(|m| {
            let count = op_counts.get(m.name).copied().unwrap_or(0);
            let examples = op_first_codes
                .get(m.name)
                .map(|v| v.iter().map(|s| jpm::json_str(s)).collect::<Vec<_>>().join(","))
                .unwrap_or_default();
            format!(
                "{{\"name\":{},\"variant\":{},\"group\":{},\"summary\":{},\"argKinds\":{},\"count\":{},\"examples\":[{}]}}",
                jpm::json_str(m.name),
                jpm::json_str(m.variant),
                jpm::json_str(m.group),
                jpm::json_str(m.summary),
                str_list_json(m.arg_kinds.iter().copied()),
                count,
                examples
            )
        })
        .collect::<Vec<_>>()
        .join(",");

    // threads 因果链（含起讫位置）
    let threads_json = journey
        .threads()
        .iter()
        .map(|t| {
            let (ech, ehow) = match &t.resolution {
                Some((at, how)) => (at.number.to_string(), jpm::json_str(how)),
                None => ("null".to_string(), "null".to_string()),
            };
            format!(
                "{{\"name\":{},\"startCh\":{},\"startScene\":{},\"startPlace\":{},\"endCh\":{},\"endHow\":{}}}",
                jpm::json_str(t.name),
                t.start.number,
                t.start.scene,
                jpm::json_str(t.start.place),
                ech,
                ehow
            )
        })
        .collect::<Vec<_>>()
        .join(",");

    // mechanisms 源码片段
    let state_txt = include_str!("../state.rs");
    let rules_txt = include_str!("../rules.rs");
    let reh_txt = include_str!("../rehearsal.rs");
    let mechs: Vec<String> = vec![
        format!("{{\"id\":\"permits\",\"title\":\"Status::permits\",\"subtitle\":\"身份流转与生死铁律\",\"ops\":[\"转身\"],\"snips\":[{}]}}", snip("src/rules.rs", rules_txt, "pub fn permits(", 20)),
        format!("{{\"id\":\"court\",\"title\":\"六房名分与掌家\",\"subtitle\":\"入门、出门、掌家与宠爱\",\"ops\":[\"入门\",\"出门\",\"掌家\",\"宠爱\"],\"snips\":[{},{}]}}", snip("src/state.rs", state_txt, "入门(who, slot) =>", 22), snip("src/state.rs", state_txt, "出门(who, reason) =>", 10)),
        format!("{{\"id\":\"jpm\",\"title\":\"「金瓶梅」命数签\",\"subtitle\":\"金（潘金莲）· 瓶（李瓶儿）· 梅（庞春梅）\",\"ops\":[\"定签\"],\"snips\":[{},{}]}}", snip("src/state.rs", state_txt, "pub struct JpmFates", 8), snip("src/state.rs", state_txt, "定签(who, label) =>", 14)),
        format!("{{\"id\":\"silver\",\"title\":\"柜上现银与铺面\",\"subtitle\":\"收支平衡与铺面开闭\",\"ops\":[\"进银\",\"使银\",\"开铺\",\"闭铺\"],\"snips\":[{},{}]}}", snip("src/state.rs", state_txt, "使银(reason, amount) =>", 14), snip("src/state.rs", state_txt, "开铺(shop, keeper, cost) =>", 20)),
        format!("{{\"id\":\"official\",\"title\":\"朝中靠山与官阶\",\"subtitle\":\"靠山结交倒台与提刑升迁\",\"ops\":[\"靠山\",\"失靠山\",\"授官\",\"罢官\"],\"snips\":[{},{}]}}", snip("src/state.rs", state_txt, "靠山(p) =>", 16), snip("src/state.rs", state_txt, "授官(r) =>", 20)),
        format!("{{\"id\":\"blood\",\"title\":\"命案、索命与超度\",\"subtitle\":\"冤魂索命簿与孽业消减\",\"ops\":[\"害命\",\"自裁\",\"索命\",\"超度\"],\"snips\":[{},{}]}}", snip("src/state.rs", state_txt, "害命(killer, victim, death) =>", 18), snip("src/state.rs", state_txt, "索命(ghost, target, death) =>", 26)),
        format!("{{\"id\":\"dreams\",\"title\":\"幽梦托兆\",\"subtitle\":\"亡魂入梦与梦境去重\",\"ops\":[\"托梦\"],\"snips\":[{}]}}", snip("src/state.rs", state_txt, "托梦(ghost, label) =>", 12)),
        format!("{{\"id\":\"threads\",\"title\":\"伏笔起因与了结\",\"subtitle\":\"未了伏笔集合的开合守恒\",\"ops\":[\"起因\",\"了结\"],\"snips\":[{},{}]}}", snip("src/state.rs", state_txt, "起因(name) =>", 14), snip("src/index.rs", include_str!("../index.rs"), "pub fn apply(", 30)),
        format!("{{\"id\":\"finish\",\"title\":\"State::finish\",\"subtitle\":\"第100回合卷终审条件\",\"ops\":[],\"snips\":[{}]}}", snip("src/state.rs", state_txt, "pub fn finish(&self)", 36)),
        format!("{{\"id\":\"rehearse\",\"title\":\"Journey::rehearse\",\"subtitle\":\"在独立状态里替换或删去一条指令后重放全书\",\"ops\":[],\"snips\":[{}]}}", snip("src/rehearsal.rs", reh_txt, "pub fn rehearse(", 85)),
    ];
    let mechanisms_json = mechs.join(",");

    // 文件清单与 chapters JSON
    let mut files = vec![
        SrcFile { path: "src/lib.rs", group: "engine", range: String::new(), text: include_str!("../lib.rs") },
        SrcFile { path: "src/rules.rs", group: "engine", range: String::new(), text: rules_txt },
        SrcFile { path: "src/state.rs", group: "engine", range: String::new(), text: state_txt },
        SrcFile { path: "src/journey.rs", group: "engine", range: String::new(), text: include_str!("../journey.rs") },
        SrcFile { path: "src/rehearsal.rs", group: "engine", range: String::new(), text: reh_txt },
        SrcFile { path: "src/index.rs", group: "engine", range: String::new(), text: include_str!("../index.rs") },
        SrcFile { path: "src/book/mod.rs", group: "engine", range: String::new(), text: include_str!("../book/mod.rs") },
    ];
    for (v, (path, txt)) in book_srcs.iter().enumerate() {
        let label = format!("第{}–{}回", v * 10 + 1, (v + 1) * 10);
        files.push(SrcFile { path, group: "book", range: label, text: txt });
    }
    let files_json = files
        .iter()
        .map(|f| {
            format!(
                "{{\"path\":{},\"group\":{},\"range\":{},\"text\":{}}}",
                jpm::json_str(f.path),
                jpm::json_str(f.group),
                jpm::json_str(&f.range),
                jpm::json_str(f.text)
            )
        })
        .collect::<Vec<_>>()
        .join(",");

    let mut chapters_json_parts = Vec::new();
    let mut live_chapters = Vec::new();
    let mut golden_chapter_states = Vec::new();
    let mut static_articles = String::new();
    let mut presets: Vec<(String, String)> = Vec::new();

    for rec in &journey.records {
        let ch = rec.chapter;
        let cn = ch.number;
        let part = ch.part();
        let pc = ch.part_chapter();
        let fpath = ch_file[&cn];
        let cline = ch_line[&cn];
        let part_title = format!("卷{} · {}", ROMAN[(part - 1) as usize], PART_TITLES[(part - 1) as usize]);
        let scene_names = ch.scenes.iter().map(|s| jpm::json_str(s.place)).collect::<Vec<_>>().join(",");

        let prev = if cn > 1 { journey.after(cn - 1) } else { None };
        let state_snap = state_snapshot_json(&rec.frames.last().unwrap().state, prev);

        let mut ch_events_flat = Vec::new();
        let mut live_scenes = Vec::new();

        write!(
            static_articles,
            "<article id=\"c{cn}\" data-number=\"{cn}\" data-part=\"{part}\" data-bc=\"{part}.{pc}\" aria-labelledby=\"t{cn}\">\
            <header class=\"mast\"><div class=\"seal\" aria-hidden=\"true\">梅</div><div class=\"heading\">\
            <p class=\"folio\">{pt} · {part}.{pc} · 总第{cn}回</p><h1 id=\"t{cn}\" tabindex=\"-1\">{title}</h1><p class=\"subtitle\">{sub}</p></div></header>",
            pt = html_escape(&part_title),
            title = html_escape(ch.title),
            sub = html_escape(ch.subtitle)
        )
        .unwrap();

        for (si, frame) in rec.frames.iter().enumerate() {
            let sn = si + 1;
            let sc = frame.scene;
            write!(
                static_articles,
                "<section class=\"scene\" id=\"c{cn}-s{sn}\"><h2><a href=\"#c{cn}-s{sn}\"><span>{:02}</span>{}</a></h2>",
                sn,
                html_escape(sc.place)
            )
            .unwrap();
            write!(
                static_articles,
                "<aside class=\"trace\" aria-label=\"本幕 Rust 指令\"><header><span>Rust 对照</span><span>第 {} 幕 · {} 条指令</span></header>",
                sn,
                sc.events.len()
            )
            .unwrap();

            let mut live_evs = Vec::new();
            for (ei, &(ev, code)) in sc.events.iter().enumerate() {
                let stp = ei + 1;
                let id = format!("c{cn}-s{sn}-e{stp}");
                let ln = ev_line[&(cn, sn, stp)];
                write!(
                    static_articles,
                    "<div class=\"instruction\" id=\"{id}\" data-id=\"{id}\"><div class=\"inst-top\"><code class=\"rust-code\">{}</code>\
                    <button type=\"button\" class=\"try\" data-id=\"{id}\" title=\"在试演台改动此步\">试演</button></div></div>",
                    html_escape(code)
                )
                .unwrap();
                ch_events_flat.push(format!(
                    "{{\"id\":{},\"scene\":{},\"step\":{},\"op\":{},\"code\":{},\"args\":{},\"line\":{}}}",
                    jpm::json_str(&id),
                    sn,
                    stp,
                    jpm::json_str(ev.op_name()),
                    jpm::json_str(&ev.code()),
                    ev.args_json(),
                    ln
                ));
                live_evs.push(format!("{{\"op\":{},\"args\":{},\"code\":{}}}", jpm::json_str(ev.op_name()), ev.args_json(), jpm::json_str(&ev.code())));

                // preset 候选：挑名场面
                let cstr = ev.code();
                let is_preset = matches!(
                    cstr.as_str(),
                    c if c.starts_with("害命(西门庆, 武大")
                        || c.starts_with("入门(李瓶儿, 6")
                        || c.starts_with("自裁(宋蕙莲")
                        || c.starts_with("授官(副千户")
                        || c.starts_with("转身(官哥儿, 幼童, 夭亡")
                        || c.starts_with("转身(李瓶儿, 侧室, 病故")
                        || c.starts_with("索命(武大, 西门庆")
                        || c.starts_with("害命(武松, 潘金莲"),
                );
                if is_preset && presets.len() < 16 {
                    presets.push((id.clone(), cstr.clone()));
                }
            }
            static_articles.push_str("</aside>");
            let snote = scene_note(&journey, cn, si);
            write!(static_articles, "<p class=\"scene-state\">{}</p>", html_escape(&snote)).unwrap();
            for p in sc.paragraphs {
                write!(static_articles, "<p>{}</p>", html_escape(p)).unwrap();
            }
            static_articles.push_str("</section>");
            live_scenes.push(format!(
                "{{\"place\":{},\"events\":[{}]}}",
                jpm::json_str(sc.place),
                live_evs.join(",")
            ));
        }

        // chapter footer prev/next
        let prev_link = if cn > 1 {
            format!("<a href=\"#c{}\">‹ 第{}回</a>", cn - 1, cn - 1)
        } else {
            "<span></span>".to_string()
        };
        let next_link = if cn < 100 {
            format!("<a href=\"#c{}\">第{}回 ›</a>", cn + 1, cn + 1)
        } else {
            "<a href=\"#c1\">回到第一回 ›</a>".to_string()
        };
        write!(static_articles, "<footer class=\"ch-nav\">{prev_link}{next_link}</footer></article>\n").unwrap();

        chapters_json_parts.push(format!(
            "{{\"number\":{},\"part\":{},\"bc\":{},\"title\":{},\"subtitle\":{},\"part_title\":{},\"file\":{},\"line\":{},\"scenes\":[{}],\"state\":{},\"events\":[{}]}}",
            cn,
            part,
            pc,
            jpm::json_str(ch.title),
            jpm::json_str(ch.subtitle),
            jpm::json_str(&part_title),
            jpm::json_str(fpath),
            cline,
            scene_names,
            state_snap,
            ch_events_flat.join(",")
        ));
        live_chapters.push(format!(
            "{{\"number\":{},\"part\":{},\"partChapter\":{},\"title\":{},\"subtitle\":{},\"scenes\":[{}]}}",
            cn,
            part,
            pc,
            jpm::json_str(ch.title),
            jpm::json_str(ch.subtitle),
            live_scenes.join(",")
        ));
        golden_chapter_states.push(format!("\"{}\":{}", cn, rec.frames.last().unwrap().state.to_json()));
    }
    // 合并相邻 presets 到最多 8 个且尽量分布在不同回
    let mut chosen_presets: Vec<(String, String)> = Vec::new();
    for (id, label) in presets {
        let ch_num: u32 = id.trim_start_matches('c').split('-').next().unwrap().parse().unwrap();
        if chosen_presets.iter().all(|(pid, _)| {
            let pnum: u32 = pid.trim_start_matches('c').split('-').next().unwrap().parse().unwrap();
            (pnum as i32 - ch_num as i32).abs() >= 3
        }) {
            chosen_presets.push((id, label));
            if chosen_presets.len() == 8 {
                break;
            }
        }
    }
    let presets_json = chosen_presets
        .iter()
        .map(|(id, code)| {
            // 短标签
            format!("{{\"id\":{},\"label\":{}}}", jpm::json_str(id), jpm::json_str(code))
        })
        .collect::<Vec<_>>()
        .join(",");

    let initial_snap = state_snapshot_json(&State::default(), None);
    let data_json = format!(
        "{{\"meta\":{meta},\"ops\":[{ops}],\"mechanisms\":[{mechs}],\"threads\":[{threads}],\"initial\":{init},\"files\":[{files}],\"chapters\":[{chapters}],\"presets\":[{presets}]}}",
        meta = meta_json,
        ops = ops_json,
        mechs = mechanisms_json,
        threads = threads_json,
        init = initial_snap,
        files = files_json,
        chapters = chapters_json_parts.join(","),
        presets = presets_json
    );

    let live_json = format!("{{\"meta\":{meta},\"chapters\":[{}],\"presets\":[{presets}]}}", live_chapters.join(","), meta = meta_json, presets = presets_json);
    let golden_json = format!(
        "{{\"end\":{},\"chapters\":{{{}}}}}",
        journey.end.to_json(),
        golden_chapter_states.join(",")
    );

    let app_css = include_str!("../../web/app.css");
    let app_js = include_str!("../../web/app.js");
    let app_html = include_str!("../../web/app.html");
    let index_html = app_html
        .replace("__APP_CSS__", app_css)
        .replace("__JPM_DATA__", &data_json)
        .replace("__JPM_TRIALS__", &trials_json)
        .replace("__APP_JS__", app_js);
    assert!(!index_html.contains("__JPM_DATA__"), "app template placeholder leftover");

    let reader_css = include_str!("../../web/reader.css");
    let reader_js = include_str!("../../web/reader.js");
    let js_engine = include_str!("../../web/js-engine.js");
    let reader_html_tpl = include_str!("../../web/reader.html");
    let reader_html = reader_html_tpl
        .replace("__READER_CSS__", reader_css)
        .replace("__READER_ARTICLES__", &static_articles)
        .replace("__JPM_TRIALS__", &trials_json)
        .replace("__JPM_LIVE__", &live_json)
        .replace("__JS_ENGINE__", js_engine)
        .replace("__READER_JS__", reader_js);
    assert!(!reader_html.contains("__JPM_TRIALS__"), "reader template placeholder leftover");

    std::fs::create_dir_all(r.join("site")).unwrap();
    std::fs::create_dir_all(r.join("target")).unwrap();
    std::fs::create_dir_all(r.join("docs")).unwrap();
    std::fs::write(r.join("site/index.html"), &index_html).unwrap();
    std::fs::write(r.join("site/jinpingmei.html"), &reader_html).unwrap();
    std::fs::write(r.join("docs/index.html"), &index_html).unwrap();
    std::fs::write(r.join("docs/jinpingmei.html"), &reader_html).unwrap();
    std::fs::write(r.join("site/jpm-live.json"), &live_json).unwrap();
    std::fs::write(r.join("site/jpm-trials.json"), &trials_json).unwrap();
    std::fs::write(r.join("target/jpm-golden.json"), &golden_json).unwrap();

    // 简单 Rust 指令高亮检查（确保模板替换未把 </script> 带进来）
    assert!(!js_engine.contains("</script>"));
    println!(
        "导出完成：\n  {}\n  {}\n试演预算共 {} 组；预置名场面 {} 个",
        r.join("site/index.html").display(),
        r.join("site/jinpingmei.html").display(),
        trials_count,
        chosen_presets.len()
    );
}
