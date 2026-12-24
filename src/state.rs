//! 局面与状态机。所有检查先于写入，失败的状态变更不改动原状态。
use crate::rules::JPM_PERSONS;
use crate::{Event, Patron, Person, Rank, Shop, Status};
use std::collections::{BTreeMap, BTreeSet};

pub type Threads = BTreeSet<&'static str>;

/// 标题「金瓶梅」三字命数签：金（潘金莲）、瓶（李瓶儿）、梅（庞春梅）各存一格命数判词。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct JpmFates {
    pub jin: &'static str,
    pub ping: &'static str,
    pub mei: &'static str,
}

impl Default for JpmFates {
    fn default() -> Self {
        Self { jin: "未定", ping: "未定", mei: "未定" }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct State {
    people: BTreeMap<Person, Status>,
    wives: BTreeMap<Person, u8>,
    favor: BTreeMap<Person, u8>,
    silver: i64,
    shops: BTreeMap<Shop, &'static str>,
    rank: Option<Rank>,
    patrons: BTreeSet<Patron>,
    steward: Person,
    threads: Threads,
    blood: BTreeMap<Person, BTreeSet<Person>>,
    karma: u32,
    jpm: JpmFates,
    dreams: BTreeSet<&'static str>,
    xiaoge_out: bool,
}

impl Default for State {
    /// 第 1 回开场前的清河：西门庆生药铺起家，吴月娘正室，李娇儿居二，孙雪娥居四，三房与五六房尚虚位。
    fn default() -> Self {
        let mut people: BTreeMap<Person, Status> =
            Person::ALL.iter().map(|&p| (p, Status::未现)).collect();
        people.insert(Person::西门庆, Status::商贾);
        people.insert(Person::吴月娘, Status::正室);
        people.insert(Person::李娇儿, Status::侧室);
        people.insert(Person::孙雪娥, Status::侧室);

        let mut wives = BTreeMap::new();
        wives.insert(Person::吴月娘, 1);
        wives.insert(Person::李娇儿, 2);
        wives.insert(Person::孙雪娥, 4);

        let mut favor = BTreeMap::new();
        favor.insert(Person::吴月娘, 60);
        favor.insert(Person::李娇儿, 40);
        favor.insert(Person::孙雪娥, 20);

        let mut shops = BTreeMap::new();
        shops.insert(Shop::生药铺, "傅伙计");

        Self {
            people,
            wives,
            favor,
            silver: 3000,
            shops,
            rank: None,
            patrons: BTreeSet::new(),
            steward: Person::吴月娘,
            threads: Threads::new(),
            blood: BTreeMap::new(),
            karma: 0,
            jpm: JpmFates::default(),
            dreams: BTreeSet::new(),
            xiaoge_out: false,
        }
    }
}

impl State {
    pub fn status(&self, who: Person) -> Status {
        self.people[&who]
    }

    pub fn people(&self) -> &BTreeMap<Person, Status> {
        &self.people
    }

    pub fn wives(&self) -> &BTreeMap<Person, u8> {
        &self.wives
    }

    pub fn favor_of(&self, who: Person) -> u8 {
        self.favor.get(&who).copied().unwrap_or(50)
    }

    pub fn favor(&self) -> &BTreeMap<Person, u8> {
        &self.favor
    }

    pub fn silver(&self) -> i64 {
        self.silver
    }

    pub fn shops(&self) -> &BTreeMap<Shop, &'static str> {
        &self.shops
    }

    pub fn rank(&self) -> Option<Rank> {
        self.rank
    }

    pub fn patrons(&self) -> &BTreeSet<Patron> {
        &self.patrons
    }

    pub fn steward(&self) -> Person {
        self.steward
    }

    pub fn threads(&self) -> &Threads {
        &self.threads
    }

    pub fn blood(&self) -> &BTreeMap<Person, BTreeSet<Person>> {
        &self.blood
    }

    pub fn karma(&self) -> u32 {
        self.karma
    }

    pub fn jpm(&self) -> &JpmFates {
        &self.jpm
    }

    pub fn dreams(&self) -> &BTreeSet<&'static str> {
        &self.dreams
    }

    pub fn xiaoge_out(&self) -> bool {
        self.xiaoge_out
    }

    pub fn alive_on_stage(&self, who: Person) -> bool {
        let st = self.status(who);
        st != Status::未现 && !st.is_death()
    }

    fn mark_dead(&mut self, who: Person, death: Status) {
        self.people.insert(who, death);
        self.wives.remove(&who);
        if who == Person::孝哥儿 && death == Status::出家 {
            self.xiaoge_out = true;
        }
    }

    /// 执行一条强校验指令。任一条件不满足时返回原因，且原局面保持不变。
    pub fn act(&mut self, event: Event) -> Result<(), String> {
        use Event::*;
        use Person as P;
        use Status as S;
        match event {
            转身(who, old, new) => {
                let current = self.status(who);
                if current != old {
                    return Err(format!("{who}当前为「{current}」，不能按「{old}」转身"));
                }
                if !old.permits(who, new) {
                    return Err(format!("{who}不能从「{old}」转为「{new}」"));
                }
                self.people.insert(who, new);
                if new.is_death() {
                    self.wives.remove(&who);
                }
                if who == P::孝哥儿 && new == S::出家 {
                    self.xiaoge_out = true;
                }
            }
            入门(who, slot) => {
                if !(1..=6).contains(&slot) {
                    return Err(format!("第{slot}房越出 1..=6 房次"));
                }
                if self.wives.contains_key(&who) {
                    return Err(format!("{who}已在六房册中，不能重复入门"));
                }
                if self.wives.values().any(|&s| s == slot) {
                    return Err(format!("第{slot}房已有其主，不能同时安插{who}"));
                }
                let st = self.status(who);
                if st == S::未现 || st.is_death() {
                    return Err(format!("{who}未出场或已故（当前「{st}」），不能入门"));
                }
                self.wives.insert(who, slot);
                self.people.insert(
                    who,
                    if slot == 1 { S::正室 } else { S::侧室 },
                );
            }
            出门(who, reason) => {
                if reason.trim().is_empty() {
                    return Err("出门须写明去向缘由".into());
                }
                if self.wives.remove(&who).is_none() {
                    return Err(format!("{who}不在六房册内，无从出门"));
                }
                self.favor.remove(&who);
            }
            掌家(who) => {
                if !self.alive_on_stage(who) {
                    return Err(format!("{who}未出场或已故，不能掌家"));
                }
                if !self.wives.contains_key(&who) {
                    return Err(format!("{who}不在六房册内，不能执掌内宅账钥"));
                }
                self.steward = who;
            }
            宠爱(who, delta) => {
                if !self.alive_on_stage(who) {
                    return Err(format!("{who}未出场或已故，不能增减宠爱"));
                }
                if delta == 0 {
                    return Err("宠爱增减不能为 0".into());
                }
                let next = (self.favor_of(who) as i32 + delta as i32).clamp(0, 100);
                self.favor.insert(who, next as u8);
            }
            定签(who, label) => {
                if !JPM_PERSONS.contains(&who) {
                    return Err(format!("「金瓶梅」签簿只记潘金莲、李瓶儿、庞春梅三人，不记{who}"));
                }
                if label.trim().is_empty() {
                    return Err("命数签判词不能写空".into());
                }
                match who {
                    P::潘金莲 => self.jpm.jin = label,
                    P::李瓶儿 => self.jpm.ping = label,
                    P::庞春梅 => self.jpm.mei = label,
                    _ => unreachable!(),
                }
            }
            进银(reason, amount) => {
                if reason.trim().is_empty() {
                    return Err("进项须写明事由".into());
                }
                if amount <= 0 {
                    return Err(format!("进项银两须为正数，实报{amount}"));
                }
                self.silver += amount;
            }
            使银(reason, amount) => {
                if reason.trim().is_empty() {
                    return Err("支用须写明事由".into());
                }
                if amount <= 0 {
                    return Err(format!("支用银两须为正数，实报{amount}"));
                }
                if self.silver < amount {
                    return Err(format!(
                        "柜上现银仅{}两，支不起「{reason}」所需的{amount}两",
                        self.silver
                    ));
                }
                self.silver -= amount;
            }
            开铺(shop, keeper, cost) => {
                if keeper.trim().is_empty() {
                    return Err("开铺须指定掌柜".into());
                }
                if cost <= 0 {
                    return Err(format!("开铺本金须为正数，实报{cost}"));
                }
                if self.shops.contains_key(&shop) {
                    return Err(format!("{shop}已在营，不可重复开铺"));
                }
                if self.silver < cost {
                    return Err(format!(
                        "{shop}本金需{cost}两，柜上现银仅{}两",
                        self.silver
                    ));
                }
                self.silver -= cost;
                self.shops.insert(shop, keeper);
            }
            闭铺(shop, refund) => {
                if refund <= 0 {
                    return Err(format!("闭铺回款须为正数，实报{refund}"));
                }
                if self.shops.remove(&shop).is_none() {
                    return Err(format!("{shop}并未在营，无从闭铺"));
                }
                self.silver += refund;
            }
            靠山(p) => {
                if !self.alive_on_stage(P::西门庆) {
                    return Err(format!("西门庆未在世，不能新结交靠山「{p}」"));
                }
                if !self.patrons.insert(p) {
                    return Err(format!("靠山「{p}」已在靠山簿上，不可重复结交"));
                }
            }
            失靠山(p) => {
                if !self.patrons.remove(&p) {
                    return Err(format!("靠山「{p}」本就不在靠山簿上，无从失去"));
                }
            }
            授官(r) => {
                if !self.alive_on_stage(P::西门庆) {
                    return Err("西门庆未在世，不能再授官".into());
                }
                if self.patrons.is_empty() {
                    return Err(format!("朝中无靠山，授「{r}」无门"));
                }
                let ok = match self.rank {
                    None => r == Rank::副千户,
                    Some(cur) => cur.successor() == Some(r),
                };
                if !ok {
                    let cur = self
                        .rank
                        .map(|x| x.as_str())
                        .unwrap_or("白身");
                    return Err(format!("官阶须由白身授副千户、再升正千户，当前「{cur}」不能直接授「{r}」"));
                }
                self.rank = Some(r);
            }
            罢官 => {
                if self.rank.is_none() {
                    return Err("西门庆当前无官阶，无从罢官".into());
                }
                self.rank = None;
            }
            害命(killer, victim, death) => {
                if killer == victim {
                    return Err("不能自害自身充作命案".into());
                }
                if !death.is_death() || death == S::自缢 {
                    return Err(format!("害命死法须为病故/夭亡/毒死/暴亡/刑死/战死，不能是「{death}」"));
                }
                if !self.alive_on_stage(killer) {
                    return Err(format!("凶手{killer}未出场或已故，不能行凶"));
                }
                if !self.alive_on_stage(victim) {
                    return Err(format!("死者{victim}未出场或已故（当前「{}」），不能再遭害命", self.status(victim)));
                }
                self.mark_dead(victim, death);
                self.blood.entry(victim).or_default().insert(killer);
                self.karma += 3;
            }
            自裁(who, death) => {
                if !matches!(death, S::自缢 | S::暴亡) {
                    return Err(format!("自裁死法限「自缢」或「暴亡」，不能是「{death}」"));
                }
                if !self.alive_on_stage(who) {
                    return Err(format!("{who}未出场或已故，不能再自裁"));
                }
                self.mark_dead(who, death);
            }
            超度(label, amount) => {
                if label.trim().is_empty() {
                    return Err("法事超度须写明名目".into());
                }
                if amount == 0 {
                    return Err("超度消业数须为正数".into());
                }
                if amount > self.karma {
                    return Err(format!(
                        "当前孽业仅{}，不足以承受「{label}」消业{amount}",
                        self.karma
                    ));
                }
                self.karma -= amount;
            }
            索命(ghost, target, death) => {
                if !self.status(ghost).is_death() {
                    return Err(format!("{ghost}尚在人世，不能作为亡魂索命（当前「{}」）", self.status(ghost)));
                }
                if !matches!(death, S::暴亡 | S::病故 | S::毒死) {
                    return Err(format!("索命死法须为暴亡、病故或毒死，不能是「{death}」"));
                }
                if !self.alive_on_stage(target) {
                    return Err(format!("{target}未出场或已故，不能被索命"));
                }
                let owed = self
                    .blood
                    .get(&ghost)
                    .map(|set| set.contains(&target))
                    .unwrap_or(false);
                if !owed {
                    return Err(format!("{ghost}的索命簿上并无{target}之名"));
                }
                if let Some(set) = self.blood.get_mut(&ghost) {
                    set.remove(&target);
                    if set.is_empty() {
                        self.blood.remove(&ghost);
                    }
                }
                self.mark_dead(target, death);
                self.karma = self.karma.saturating_sub(2);
            }
            托梦(ghost, label) => {
                if !self.status(ghost).is_death() {
                    return Err(format!("{ghost}未死，不能托梦（当前「{}」）", self.status(ghost)));
                }
                if label.trim().is_empty() {
                    return Err("托梦须写明梦境题签".into());
                }
                if !self.dreams.insert(label) {
                    return Err(format!("梦境「{label}」已入册，不可重复托梦"));
                }
            }
            起因(name) => {
                if name.trim().is_empty() {
                    return Err("伏笔名目不能写空".into());
                }
                if !self.threads.insert(name) {
                    return Err(format!("伏笔「{name}」尚未了结，不能重复起因"));
                }
            }
            了结(name, how) => {
                if how.trim().is_empty() {
                    return Err("了结须写明结果".into());
                }
                if !self.threads.remove(name) {
                    return Err(format!("没有尚未了结的伏笔「{name}」"));
                }
            }
        }
        Ok(())
    }

    /// 合卷终审：检验全书收束后必须成立的大结局与因果清账。
    pub fn finish(&self) -> Result<(), String> {
        use Person as P;
        use Status as S;
        if !self.threads.is_empty() {
            let mut open: Vec<_> = self.threads.iter().copied().collect();
            open.sort_unstable();
            return Err(format!("合卷时仍有未了结的伏笔：{}", open.join("、")));
        }
        for (who, label) in [
            (P::武大, "武大须死于卷初"),
            (P::西门庆, "西门庆须因贪欲丧命"),
            (P::潘金莲, "潘金莲须横死收线"),
            (P::李瓶儿, "李瓶儿须病故收线"),
            (P::庞春梅, "庞春梅须色痨命终"),
            (P::官哥儿, "官哥儿须夭亡以绝嫡嗣"),
        ] {
            if !self.status(who).is_death() {
                return Err(format!("{label}（当前「{}」）", self.status(who)));
            }
        }
        if !self.alive_on_stage(P::吴月娘) {
            return Err(format!("吴月娘须留世善后至终（当前「{}」）", self.status(P::吴月娘)));
        }
        if !self.xiaoge_out || self.status(P::孝哥儿) != S::出家 {
            return Err("孝哥儿尚未被普静禅师度脱出家，未了「认徒」大愿".into());
        }
        if self.status(self.steward).is_death() || !self.wives.contains_key(&self.steward) {
            return Err(format!("合卷时内宅掌家人「{}」缺位或已故", self.steward));
        }
        Ok(())
    }

    /// 各字段与上章相比是否有变化，顺序与结构体字段一致。
    pub fn changed_fields(&self, prev: &Self) -> BTreeSet<&'static str> {
        let mut set = BTreeSet::new();
        if self.people != prev.people { set.insert("people"); }
        if self.wives != prev.wives { set.insert("wives"); }
        if self.favor != prev.favor { set.insert("favor"); }
        if self.silver != prev.silver { set.insert("silver"); }
        if self.shops != prev.shops { set.insert("shops"); }
        if self.rank != prev.rank { set.insert("rank"); }
        if self.patrons != prev.patrons { set.insert("patrons"); }
        if self.steward != prev.steward { set.insert("steward"); }
        if self.threads != prev.threads { set.insert("threads"); }
        if self.blood != prev.blood { set.insert("blood"); }
        if self.karma != prev.karma { set.insert("karma"); }
        if self.jpm != prev.jpm { set.insert("jpm"); }
        if self.dreams != prev.dreams { set.insert("dreams"); }
        if self.xiaoge_out != prev.xiaoge_out { set.insert("xiaoge_out"); }
        set
    }

    /// 试演台时间线用的短摘要。
    pub fn headline(&self) -> String {
        let rank = self.rank.map(|r| r.as_str()).unwrap_or("白身");
        format!(
            "现银{}两 · 官阶{} · 六房{}人 · 未了伏笔{} · 孽业{}",
            self.silver,
            rank,
            self.wives.len(),
            self.threads.len(),
            self.karma
        )
    }

    pub fn to_json(&self) -> String {
        fn map_json<V>(mut items: Vec<(String, V)>, mut render: impl FnMut(V) -> String) -> String {
            items.sort_by(|a, b| a.0.cmp(&b.0));
            let parts: Vec<String> = items
                .into_iter()
                .map(|(k, v)| format!("{}:{}", crate::json_str(&k), render(v)))
                .collect();
            format!("{{{}}}", parts.join(","))
        }
        fn set_json<'a, I: Iterator<Item = &'a str>>(it: I) -> String {
            let mut v: Vec<&str> = it.collect();
            v.sort_unstable();
            let parts: Vec<String> = v.into_iter().map(crate::json_str).collect();
            format!("[{}]", parts.join(","))
        }
        let people = map_json(
            self.people.iter().map(|(&p, &s)| (p.as_str().to_string(), s)).collect(),
            |s: Status| crate::json_str(s.as_str()),
        );
        let wives = map_json(
            self.wives.iter().map(|(&p, &n)| (p.as_str().to_string(), n)).collect(),
            |n: u8| n.to_string(),
        );
        let favor = map_json(
            self.favor.iter().map(|(&p, &n)| (p.as_str().to_string(), n)).collect(),
            |n: u8| n.to_string(),
        );
        let shops = map_json(
            self.shops.iter().map(|(&s, k)| (s.as_str().to_string(), *k)).collect(),
            |k: &str| crate::json_str(k),
        );
        let rank = match self.rank {
            Some(r) => crate::json_str(r.as_str()),
            None => "null".into(),
        };
        let mut patrons: Vec<&str> = self.patrons.iter().map(|p| p.as_str()).collect();
        patrons.sort_unstable();
        let patrons_json = format!(
            "[{}]",
            patrons.into_iter().map(crate::json_str).collect::<Vec<_>>().join(",")
        );
        let blood = map_json(
            self.blood
                .iter()
                .map(|(&g, set)| {
                    let mut ks: Vec<&str> = set.iter().map(|p| p.as_str()).collect();
                    ks.sort_unstable();
                    (
                        g.as_str().to_string(),
                        format!("[{}]", ks.into_iter().map(crate::json_str).collect::<Vec<_>>().join(",")),
                    )
                })
                .collect(),
            |inner: String| inner,
        );
        format!(
            concat!(
                "{{\"people\":{},\"wives\":{},\"favor\":{},\"silver\":{},\"shops\":{},",
                "\"rank\":{},\"patrons\":{},\"steward\":{},\"threads\":{},\"blood\":{},",
                "\"karma\":{},\"jpm\":{{\"jin\":{},\"ping\":{},\"mei\":{}}},\"dreams\":{},\"xiaoge_out\":{}}}"
            ),
            people,
            wives,
            favor,
            self.silver,
            shops,
            rank,
            patrons_json,
            crate::json_str(self.steward.as_str()),
            set_json(self.threads.iter().copied()),
            blood,
            self.karma,
            crate::json_str(self.jpm.jin),
            crate::json_str(self.jpm.ping),
            crate::json_str(self.jpm.mei),
            set_json(self.dreams.iter().copied()),
            self.xiaoge_out
        )
    }
}
